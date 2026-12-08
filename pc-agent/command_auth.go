package main

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const (
	commandProtocol      = 2
	commandClockSkew     = 60 * time.Second
	replayRetention      = 5 * time.Second
	maxCommandMessageLen = 4096
)

var errReplayConflict = errors.New("command nonce was already used for a different request")

// SignedCommand is identical for LAN HTTP and relay WebSocket delivery. The
// relay routing token is deliberately outside this envelope.
type SignedCommand struct {
	Version  int    `json:"v"`
	DeviceID string `json:"deviceId"`
	Action   string `json:"action"`
	Unix     int64  `json:"ts"`
	Nonce    string `json:"nonce"`
	Sig      string `json:"sig"`
}

func commandSigningBytes(command SignedCommand) []byte {
	return []byte(fmt.Sprintf("SilentPower-command-v2\n%s\n%s\n%d\n%s", command.DeviceID, command.Action, command.Unix, command.Nonce))
}

func newCommandKey() (string, error) {
	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		return "", err
	}
	return hex.EncodeToString(key), nil
}

func validCommandKey(key string) bool {
	decoded, err := hex.DecodeString(key)
	return err == nil && len(decoded) == 32
}

// signCommand is used by protocol tests; clients implement the same construction.
func signCommand(cfg *Config, action string, unix int64, nonce string) (SignedCommand, error) {
	if !validCommandKey(cfg.CommandKey) {
		return SignedCommand{}, errors.New("invalid command key")
	}
	command := SignedCommand{Version: commandProtocol, DeviceID: cfg.ID, Action: action, Unix: unix, Nonce: nonce}
	key, _ := hex.DecodeString(cfg.CommandKey)
	mac := hmac.New(sha256.New, key)
	_, _ = mac.Write(commandSigningBytes(command))
	command.Sig = base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return command, nil
}

type replayEntry struct {
	Signature string `json:"signature"`
	Expires   int64  `json:"expires"`
}

type replayStore struct {
	mu      sync.Mutex
	path    string
	entries map[string]replayEntry
}

func openReplayStore(path string, now time.Time) (*replayStore, error) {
	store := &replayStore{path: path, entries: make(map[string]replayEntry)}
	if path == "" {
		return store, nil
	}
	data, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return store, nil
	}
	if err != nil {
		return nil, fmt.Errorf("read replay state: %w", err)
	}
	if err := json.Unmarshal(data, &store.entries); err != nil {
		return nil, fmt.Errorf("parse replay state: %w", err)
	}
	if store.entries == nil {
		store.entries = make(map[string]replayEntry)
	}
	store.pruneLocked(now)
	return store, nil
}

func (s *replayStore) pruneLocked(now time.Time) {
	for nonce, entry := range s.entries {
		if entry.Expires <= now.Unix() {
			delete(s.entries, nonce)
		}
	}
}

func (s *replayStore) persistLocked() error {
	if s.path == "" {
		return nil
	}
	if err := os.MkdirAll(filepath.Dir(s.path), 0o700); err != nil {
		return err
	}
	data, err := json.Marshal(s.entries)
	if err != nil {
		return err
	}
	file, err := os.CreateTemp(filepath.Dir(s.path), ".replay-*")
	if err != nil {
		return err
	}
	name := file.Name()
	defer os.Remove(name)
	if err := file.Chmod(0o600); err != nil {
		_ = file.Close()
		return err
	}
	if _, err := file.Write(data); err != nil {
		_ = file.Close()
		return err
	}
	if err := file.Sync(); err != nil {
		_ = file.Close()
		return err
	}
	if err := file.Close(); err != nil {
		return err
	}
	return os.Rename(name, s.path)
}

// claim atomically records an authenticated command before execution. An exact
// retry is acknowledged without executing again; nonce reuse is rejected.
func (s *replayStore) claim(command SignedCommand, now time.Time) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.pruneLocked(now)
	if previous, exists := s.entries[command.Nonce]; exists {
		if subtle.ConstantTimeCompare([]byte(previous.Signature), []byte(command.Sig)) == 1 {
			return true, nil
		}
		return false, errReplayConflict
	}
	s.entries[command.Nonce] = replayEntry{
		Signature: command.Sig,
		Expires:   command.Unix + int64(commandClockSkew/time.Second+replayRetention/time.Second),
	}
	if err := s.persistLocked(); err != nil {
		delete(s.entries, command.Nonce)
		return false, fmt.Errorf("record command: %w", err)
	}
	return false, nil
}

type commandVerifier struct {
	executeFrom func(string, string) error
	cfg         *Config
	execute     func(string) error
	replay      *replayStore
	limiter     *commandLimiter
	now         func() time.Time
}

func newCommandVerifier(cfg *Config, execute func(string) error, replayPath string) (*commandVerifier, error) {
	if !validCommandKey(cfg.CommandKey) {
		return nil, errors.New("missing or invalid command signing key")
	}
	now := time.Now()
	store, err := openReplayStore(replayPath, now)
	if err != nil {
		return nil, err
	}
	return &commandVerifier{cfg: cfg, execute: execute, replay: store, limiter: newCommandLimiter(), now: time.Now}, nil
}

func decodeCommand(data []byte) (SignedCommand, error) {
	var command SignedCommand
	decoder := json.NewDecoder(strings.NewReader(string(data)))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&command); err != nil {
		return command, err
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return command, errors.New("command must contain one JSON object")
	}
	return command, nil
}

func (v *commandVerifier) verify(command SignedCommand) (bool, error) {
	if command.Version != commandProtocol || command.DeviceID != v.cfg.ID || !validAction(command.Action) {
		return false, errors.New("invalid signed command")
	}
	now := v.now()
	skew := int64(commandClockSkew / time.Second)
	if command.Unix < now.Unix()-skew || command.Unix > now.Unix()+skew {
		return false, errors.New("signed command expired")
	}
	nonce, err := base64.RawURLEncoding.DecodeString(command.Nonce)
	if err != nil || len(nonce) != 16 || base64.RawURLEncoding.EncodeToString(nonce) != command.Nonce {
		return false, errors.New("invalid command nonce")
	}
	signature, err := base64.RawURLEncoding.DecodeString(command.Sig)
	if err != nil || len(signature) != sha256.Size || base64.RawURLEncoding.EncodeToString(signature) != command.Sig {
		return false, errors.New("invalid command signature")
	}
	key, _ := hex.DecodeString(v.cfg.CommandKey)
	mac := hmac.New(sha256.New, key)
	_, _ = mac.Write(commandSigningBytes(command))
	if !hmac.Equal(signature, mac.Sum(nil)) {
		return false, errors.New("invalid command signature")
	}
	return v.replay.claim(command, now)
}

// verifyAndExecuteFrom applies a bounded fixed-window limit before doing any
// cryptographic or disk work. LAN limits are per source IP; relay is per PC.
func (v *commandVerifier) verifyAndExecuteFrom(data []byte, source string) (duplicate bool, err error) {
	limit := lanCommandLimit
	if source == "relay" {
		limit = relayCommandLimit
	}
	if !v.limiter.allow(source, v.now(), limit) {
		return false, errRateLimited
	}
	return v.verifyAndExecuteSource(data, source)
}

// verifyAndExecute returns duplicate=true when an earlier LAN/relay delivery
// already accepted the exact command. The durable claim precedes execution.
func (v *commandVerifier) verifyAndExecute(data []byte) (duplicate bool, err error) {
	return v.verifyAndExecuteSource(data, "lan")
}

func (v *commandVerifier) verifyAndExecuteSource(data []byte, source string) (duplicate bool, err error) {
	if len(data) > maxCommandMessageLen {
		return false, errors.New("signed command too large")
	}
	command, err := decodeCommand(data)
	if err != nil {
		return false, err
	}
	duplicate, err = v.verify(command)
	if err != nil || duplicate {
		return duplicate, err
	}
	if v.executeFrom != nil {
		return false, v.executeFrom(command.Action, source)
	}
	return false, v.execute(command.Action)
}

func (v *commandVerifier) httpHandler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/ping", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, map[string]any{"ok": true, "id": v.cfg.ID, "name": v.cfg.Name, "mac": v.cfg.MAC, "protocol": commandProtocol})
	})
	mux.HandleFunc("/power", func(w http.ResponseWriter, r *http.Request) {
		writeJSONStatus(w, http.StatusGone, map[string]any{"error": "agent_update_required"})
	})
	mux.HandleFunc("/v2/power", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, maxCommandMessageLen)
		data, err := io.ReadAll(r.Body)
		if err != nil {
			http.Error(w, "invalid command body", http.StatusBadRequest)
			return
		}
		source := r.RemoteAddr
		if host, _, splitErr := net.SplitHostPort(r.RemoteAddr); splitErr == nil {
			source = host
		}
		duplicate, err := v.verifyAndExecuteFrom(data, "lan:"+source)
		if err != nil {
			status := http.StatusUnauthorized
			if errors.Is(err, errReplayConflict) {
				status = http.StatusConflict
			} else if errors.Is(err, errRateLimited) {
				status = http.StatusTooManyRequests
			} else if strings.Contains(err.Error(), "record command") {
				status = http.StatusInternalServerError
			}
			writeJSONStatus(w, status, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, map[string]any{"ok": true, "duplicate": duplicate})
	})
	return cors(mux)
}

func writeJSONStatus(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
