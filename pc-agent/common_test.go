package main

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

const testCommandKey = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"

func testConfig() *Config {
	return &Config{ID: "sp2_test", Token: "test-secret", CommandKey: testCommandKey, Name: "Linux desktop", MAC: "01:02:03:04:05:06"}
}

func testNonce(fill byte) string {
	return base64.RawURLEncoding.EncodeToString(bytes.Repeat([]byte{fill}, 16))
}

func testVerifier(t *testing.T, cfg *Config, replayPath string, execute func(string) error) *commandVerifier {
	t.Helper()
	verifier, err := newCommandVerifier(cfg, execute, replayPath)
	if err != nil {
		t.Fatal(err)
	}
	verifier.now = func() time.Time { return time.Unix(1770000000, 0) }
	return verifier
}

func postCommand(t *testing.T, handler http.Handler, command SignedCommand) *httptest.ResponseRecorder {
	t.Helper()
	body, err := json.Marshal(command)
	if err != nil {
		t.Fatal(err)
	}
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, httptest.NewRequest("POST", "/v2/power", bytes.NewReader(body)))
	return w
}

func TestRelayDisabledSkipsConnection(t *testing.T) {
	elog = stdLogger{}
	cfg := testConfig()
	cfg.RelayDisabled = true
	cfg.RelayURL = "https://relay.invalid"
	done := make(chan struct{})
	go func() {
		runRelay(cfg, nil, nil)
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("disabled relay attempted to stay connected")
	}
}

func TestCommandSignatureVector(t *testing.T) {
	command, err := signCommand(testConfig(), "lock", 1770000000, "AAECAwQFBgcICQoLDA0ODw")
	if err != nil {
		t.Fatal(err)
	}
	if command.Sig != "zKHxT9Ubzeyotjn7FDudsK_StijSxPgQxxXuSe23530" {
		t.Fatalf("signature = %q", command.Sig)
	}
}

func TestAgentAPIRequiresSignedCommands(t *testing.T) {
	calls := 0
	verifier := testVerifier(t, testConfig(), "", func(action string) error { calls++; return nil })
	handler := apiHandler(verifier)

	for _, tc := range []struct {
		method, path, token string
		status              int
	}{
		{"POST", "/power?action=shutdown", "", http.StatusGone},
		{"POST", "/power?action=shutdown", "wrong", http.StatusGone},
		{"POST", "/power?action=shutdown", "test-secret", http.StatusGone},
		{"GET", "/v2/power", "", http.StatusMethodNotAllowed},
	} {
		r := httptest.NewRequest(tc.method, tc.path, nil)
		r.Header.Set("Authorization", "Bearer "+tc.token)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != tc.status {
			t.Fatalf("%s: got %d, want %d", tc.path, w.Code, tc.status)
		}
	}
	if calls != 0 {
		t.Fatal("legacy or rejected requests must never execute")
	}

	for i, action := range []string{"shutdown", "restart", "sleep", "lock"} {
		command, err := signCommand(testConfig(), action, 1770000000, testNonce(byte(i+1)))
		if err != nil {
			t.Fatal(err)
		}
		if w := postCommand(t, handler, command); w.Code != http.StatusOK {
			t.Fatalf("%s failed: %d: %s", action, w.Code, w.Body.String())
		}
	}
	if calls != 4 {
		t.Fatalf("expected four commands, got %d", calls)
	}

	w := httptest.NewRecorder()
	handler.ServeHTTP(w, httptest.NewRequest("GET", "/ping", nil))
	var ping map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &ping); err != nil {
		t.Fatal(err)
	}
	if w.Code != 200 || ping["id"] != "sp2_test" || ping["ok"] != true || ping["protocol"] != float64(2) {
		t.Fatal("ping protocol changed")
	}
	w = httptest.NewRecorder()
	handler.ServeHTTP(w, httptest.NewRequest("OPTIONS", "/v2/power", nil))
	if w.Code != http.StatusNoContent || w.Header().Get("Access-Control-Allow-Private-Network") != "true" {
		t.Fatal("LAN preflight must remain supported")
	}
}

func TestSignedCommandRejectsTamperingAndReplay(t *testing.T) {
	calls := 0
	cfg := testConfig()
	verifier := testVerifier(t, cfg, "", func(action string) error { calls++; return nil })
	handler := apiHandler(verifier)
	command, err := signCommand(cfg, "lock", 1770000000, testNonce(42))
	if err != nil {
		t.Fatal(err)
	}
	if w := postCommand(t, handler, command); w.Code != http.StatusOK {
		t.Fatal(w.Body.String())
	}
	if w := postCommand(t, handler, command); w.Code != http.StatusOK || calls != 1 {
		t.Fatalf("exact retry must be acknowledged without executing again: %d, calls %d", w.Code, calls)
	}

	tampered := command
	tampered.Action = "shutdown"
	if w := postCommand(t, handler, tampered); w.Code != http.StatusUnauthorized || calls != 1 {
		t.Fatalf("tampering was accepted: %d", w.Code)
	}

	expired, _ := signCommand(cfg, "lock", 1769999000, testNonce(43))
	if w := postCommand(t, handler, expired); w.Code != http.StatusUnauthorized || calls != 1 {
		t.Fatalf("expired command was accepted: %d", w.Code)
	}

	otherAction, _ := signCommand(cfg, "sleep", 1770000000, testNonce(42))
	if w := postCommand(t, handler, otherAction); w.Code != http.StatusConflict || calls != 1 {
		t.Fatalf("nonce reuse was accepted: %d", w.Code)
	}
}

func TestReplayClaimSurvivesVerifierRestart(t *testing.T) {
	cfg := testConfig()
	path := filepath.Join(t.TempDir(), "replay.json")
	command, _ := signCommand(cfg, "lock", time.Now().Unix(), testNonce(99))
	calls := 0
	first, err := newCommandVerifier(cfg, func(action string) error { calls++; return nil }, path)
	if err != nil {
		t.Fatal(err)
	}
	if duplicate, err := first.verifyAndExecute(mustJSON(t, command)); err != nil || duplicate {
		t.Fatalf("first delivery: duplicate=%v err=%v", duplicate, err)
	}
	second, err := newCommandVerifier(cfg, func(action string) error { calls++; return nil }, path)
	if err != nil {
		t.Fatal(err)
	}
	if duplicate, err := second.verifyAndExecute(mustJSON(t, command)); err != nil || !duplicate {
		t.Fatalf("restart retry: duplicate=%v err=%v", duplicate, err)
	}
	if calls != 1 {
		t.Fatalf("command executed %d times", calls)
	}
}

func TestCommandRateLimitIsPerSource(t *testing.T) {
	cfg := testConfig()
	calls := 0
	verifier := testVerifier(t, cfg, "", func(action string) error { calls++; return nil })
	for i := 0; i < lanCommandLimit; i++ {
		command, _ := signCommand(cfg, "lock", 1770000000, testNonce(byte(i+100)))
		if _, err := verifier.verifyAndExecuteFrom(mustJSON(t, command), "lan:192.168.1.20"); err != nil {
			t.Fatalf("normal command %d rejected: %v", i+1, err)
		}
	}
	extra, _ := signCommand(cfg, "lock", 1770000000, testNonce(150))
	if _, err := verifier.verifyAndExecuteFrom(mustJSON(t, extra), "lan:192.168.1.20"); err != errRateLimited {
		t.Fatalf("flood was not limited: %v", err)
	}
	other, _ := signCommand(cfg, "lock", 1770000000, testNonce(151))
	if _, err := verifier.verifyAndExecuteFrom(mustJSON(t, other), "lan:192.168.1.21"); err != nil {
		t.Fatalf("another local device was penalised: %v", err)
	}
	if calls != lanCommandLimit+1 {
		t.Fatalf("executed %d commands", calls)
	}
}

func TestRelayRateLimitIsIsolatedFromLANSourceExhaustion(t *testing.T) {
	limiter := newCommandLimiter()
	now := time.Unix(1770000000, 0)
	for i := 0; i < maxCommandSources; i++ {
		if !limiter.allow(fmt.Sprintf("lan:192.0.2.%d", i), now, lanCommandLimit) {
			t.Fatalf("source %d was rejected before capacity", i)
		}
	}
	if limiter.allow("lan:198.51.100.1", now, lanCommandLimit) {
		t.Fatal("new LAN source exceeded the bounded map")
	}
	if !limiter.allow("relay", now, relayCommandLimit) {
		t.Fatal("LAN source exhaustion blocked relay commands")
	}
}

func TestReplayPersistenceFailurePreventsExecution(t *testing.T) {
	cfg := testConfig()
	calls := 0
	parent := filepath.Join(t.TempDir(), "blocked")
	verifier := testVerifier(t, cfg, filepath.Join(parent, "replay.json"), func(action string) error { calls++; return nil })
	// A file cannot be a directory on either platform, even for privileged CI.
	// Create it after opening the store so the failure occurs during persistence.
	if err := os.WriteFile(parent, []byte("not a directory"), 0o600); err != nil {
		t.Fatal(err)
	}
	command, _ := signCommand(cfg, "lock", 1770000000, testNonce(160))
	if _, err := verifier.verifyAndExecute(mustJSON(t, command)); err == nil || !strings.Contains(err.Error(), "record command") {
		t.Fatalf("persistence failure was ignored: %v", err)
	}
	if calls != 0 {
		t.Fatal("command executed without a durable replay claim")
	}
}

func mustJSON(t *testing.T, value any) []byte {
	t.Helper()
	data, err := json.Marshal(value)
	if err != nil {
		t.Fatal(err)
	}
	return data
}

func TestVolatileConfigRefreshSurvivesReadOnlyConfigFile(t *testing.T) {
	dir := t.TempDir()
	originalDir, originalFile, originalSave, originalInterface := configDir, configFile, saveConfig, primaryInterface
	t.Cleanup(func() {
		configDir, configFile, saveConfig, primaryInterface = originalDir, originalFile, originalSave, originalInterface
	})
	configDir, configFile = dir, filepath.Join(dir, "config.json")
	primaryInterface = func() (string, string) { return "192.0.2.10", "02:00:00:00:00:01" }

	cfg := testConfig()
	cfg.IP = "240.0.0.1"
	cfg.Port = defaultPort
	cfg.RelayURL = "https://relay.example"
	data, err := json.Marshal(cfg)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(configFile, data, 0o600); err != nil {
		t.Fatal(err)
	}
	attempts := 0
	saveConfig = func(*Config) error {
		attempts++
		return fmt.Errorf("config directory is read-only")
	}

	if _, err := loadOrCreateConfig(); err != nil {
		t.Fatalf("a blocked address refresh stopped a status read: %v", err)
	}
	if attempts == 0 {
		t.Fatal("the address refresh never reached the config file, so nothing was tested")
	}
}

func TestIdentityPersistenceFailureStillReportsError(t *testing.T) {
	dir := t.TempDir()
	originalDir, originalFile, originalSave := configDir, configFile, saveConfig
	t.Cleanup(func() { configDir, configFile, saveConfig = originalDir, originalFile, originalSave })
	configDir, configFile = dir, filepath.Join(dir, "config.json")

	if err := os.WriteFile(configFile, []byte("{}"), 0o600); err != nil {
		t.Fatal(err)
	}
	saveConfig = func(*Config) error { return fmt.Errorf("config directory is read-only") }

	if _, err := loadOrCreateConfig(); err == nil {
		t.Fatal("a new pairing identity was accepted without being saved")
	}
}
