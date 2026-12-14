// Shared LAN API, relay transport, configuration and QR pairing for Windows and Linux.
package main

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/gorilla/websocket"
	qrcode "github.com/skip2/go-qrcode"
	"html"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
)

// relayOverride is set from --relay-url and saved into config.json.
var relayOverride string

// managementOutput receives JSON for the offline Electron settings app.
var managementOutput string

// webAppURL is the published web remote. Override at build time:
// go build -ldflags "-X main.webAppURL=https://your-app.example"
var webAppURL = "https://silentpower.kumalabs.cc/app"

// defaultRelay is the Cloudflare relay. Override at build time with -X main.defaultRelay=...
var defaultRelay = "https://relay.kllakm.workers.dev"

type Config struct {
	ID            string `json:"id"`
	Name          string `json:"name"`
	Token         string `json:"token"`
	CommandKey    string `json:"command_key"`
	Port          int    `json:"port"`
	MAC           string `json:"mac"`
	IP            string `json:"ip"`
	RelayURL      string `json:"relay_url"`
	RelayDisabled bool   `json:"relay_disabled,omitempty"`
}

var elog interface {
	Info(uint32, string) error
	Error(uint32, string) error
}

type stdLogger struct{}

func (stdLogger) Info(_ uint32, s string) error  { log.Println(s); return nil }
func (stdLogger) Error(_ uint32, s string) error { log.Println("ERROR:", s); return nil }

func exitOn(err error) {
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

// ---------- config ----------

func loadOrCreateConfig() (*Config, error) {
	cfg := &Config{}
	if b, err := os.ReadFile(configFile); err == nil {
		_ = json.Unmarshal(b, cfg)
	}
	// mustPersist marks changes that must reach disk for pairing to stay valid.
	// volatile marks the address refresh, which every read recomputes anyway.
	mustPersist := false
	volatile := false
	if cfg.ID == "" || cfg.Token == "" {
		id, token, err := preparePairingIdentity(cfg.ID, cfg.Token)
		if err != nil {
			return nil, fmt.Errorf("generate pairing identity: %w", err)
		}
		cfg.ID, cfg.Token = id, token
		mustPersist = true
	}
	if cfg.CommandKey == "" {
		key, err := newCommandKey()
		if err != nil {
			return nil, fmt.Errorf("generate command key: %w", err)
		}
		cfg.CommandKey = key
		mustPersist = true
	} else if !validCommandKey(cfg.CommandKey) {
		return nil, errors.New("invalid command_key in config; restore the config or use --reset-pairing")
	}
	if cfg.Port == 0 {
		cfg.Port = defaultPort
		mustPersist = true
	}
	if cfg.Name == "" {
		cfg.Name, _ = os.Hostname()
		mustPersist = true
	}
	if relayOverride != "" && relayOverride != cfg.RelayURL {
		cfg.RelayURL = relayOverride
		mustPersist = true
	}
	if cfg.RelayURL == "" {
		cfg.RelayURL = defaultRelay
		mustPersist = true
	}
	ip, mac := primaryInterface()
	if ip != "" && ip != cfg.IP {
		cfg.IP = ip
		volatile = true
	}
	if mac != "" && mac != cfg.MAC {
		cfg.MAC = mac
		volatile = true
	}
	if mustPersist {
		if err := saveConfig(cfg); err != nil {
			return nil, err
		}
	} else if volatile {
		// The desktop settings app reads status and pairing as the signed-in user,
		// who can read the service-owned config but not write it. The address is
		// recomputed on every read, so a failed refresh must not block the view.
		_ = saveConfig(cfg)
	}
	return cfg, nil
}

// saveConfig is a variable so tests can inject a failing write without relying
// on permission bits, which root ignores and Windows treats differently.
var saveConfig = func(cfg *Config) error {
	if err := os.MkdirAll(configDir, 0o700); err != nil {
		return err
	}
	data, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(configFile, data, 0o600)
}

// primaryInterface returns the private IPv4 address and MAC of the first active adapter.
// It is a variable so tests can supply a deterministic adapter.
var primaryInterface = func() (string, string) {
	ifaces, _ := net.Interfaces()
	for _, ifc := range ifaces {
		if ifc.Flags&net.FlagUp == 0 || ifc.Flags&net.FlagLoopback != 0 || len(ifc.HardwareAddr) != 6 {
			continue
		}
		addrs, _ := ifc.Addrs()
		for _, a := range addrs {
			if ipn, ok := a.(*net.IPNet); ok {
				if v4 := ipn.IP.To4(); v4 != nil && v4.IsPrivate() {
					return v4.String(), strings.ToUpper(ifc.HardwareAddr.String())
				}
			}
		}
	}
	return "", ""
}

// ---------- HTTP API ----------

func apiHandler(verifier *commandVerifier) http.Handler {
	return verifier.httpHandler()
}

func serve(cfg *Config, stop <-chan struct{}, verifier *commandVerifier) error {
	go func() {
		if err := serveDiscovery(cfg, stop); err != nil {
			elog.Error(1, "local discovery: "+err.Error())
		}
	}()
	srv := &http.Server{
		Addr:              fmt.Sprintf(":%d", cfg.Port),
		Handler:           apiHandler(verifier),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      10 * time.Second,
		IdleTimeout:       30 * time.Second,
		MaxHeaderBytes:    16 << 10,
	}
	if stop != nil {
		go func() { <-stop; _ = srv.Close() }()
	}
	elog.Info(1, fmt.Sprintf("listening on :%d", cfg.Port))
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}

func cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Access-Control-Allow-Origin", "*")
		h.Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		h.Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
		h.Set("Access-Control-Allow-Private-Network", "true")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(v)
}

// ---------- actions (shared by HTTP and relay) ----------

func validAction(a string) bool {
	switch a {
	case "shutdown", "restart", "sleep", "lock":
		return true
	}
	return false
}

// executeAction runs a power action. Shutdown/restart/sleep are delayed briefly
// so the caller gets its response before the machine goes down.
func executeAction(action string) error {
	return executeActionFrom(action, "lan")
}

// ---------- cloud relay ----------

func relayWSURL(cfg *Config) (string, error) {
	u, err := url.Parse(strings.TrimRight(cfg.RelayURL, "/"))
	if err != nil {
		return "", err
	}
	switch u.Scheme {
	case "https":
		u.Scheme = "wss"
	case "http":
		u.Scheme = "ws"
	}
	u.Path += "/ws"
	q := url.Values{}
	q.Set("id", cfg.ID)
	q.Set("token", cfg.Token)
	q.Set("protocol", fmt.Sprint(commandProtocol))
	u.RawQuery = q.Encode()
	return u.String(), nil
}

// runRelay keeps an outbound WebSocket to the relay open, reconnecting with
// exponential backoff (2s → 30s). Commands arriving on it use executeAction.
func runRelay(cfg *Config, stop <-chan struct{}, verifier *commandVerifier) {
	if cfg.RelayDisabled {
		elog.Info(3, "relay disabled by the PC setting")
		return
	}
	if cfg.RelayURL == "" || strings.Contains(cfg.RelayURL, "YOUR-SUBDOMAIN") {
		elog.Info(3, "relay disabled: set relay_url in config.json")
		return
	}
	wsURL, err := relayWSURL(cfg)
	if err != nil {
		elog.Error(3, "relay url: "+err.Error())
		return
	}
	backoff := 2 * time.Second
	for {
		connected := relaySession(wsURL, stop, verifier, cfg)
		if connected {
			backoff = 2 * time.Second
		}
		select {
		case <-stop:
			return
		case <-time.After(backoff):
		}
		if !connected {
			backoff *= 2
			if backoff > 30*time.Second {
				backoff = 30 * time.Second
			}
		}
	}
}

// relaySession runs one connection; returns true if it connected at all.
func relaySession(wsURL string, stop <-chan struct{}, verifier *commandVerifier, cfg *Config) bool {
	dialer := websocket.Dialer{HandshakeTimeout: 10 * time.Second}
	conn, _, err := dialer.Dial(wsURL, nil)
	if err != nil {
		elog.Error(3, "relay connect: "+err.Error())
		return false
	}
	defer conn.Close()
	conn.SetReadLimit(maxCommandMessageLen)
	elog.Info(3, "relay connected")
	sendAddress := func() error {
		msg := addressMessage(cfg, time.Now().Unix())
		if msg == nil {
			return nil
		}
		_ = conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
		return conn.WriteMessage(websocket.TextMessage, msg)
	}
	if sendAddress() != nil {
		return true
	}

	done := make(chan struct{})
	go func() {
		defer close(done)
		for {
			_, data, err := conn.ReadMessage()
			if err != nil {
				return
			}
			if string(data) == "pong" {
				continue
			}
			if _, err := verifier.verifyAndExecuteFrom(data, "relay"); err != nil {
				elog.Error(3, "rejected relay command: "+err.Error())
			}
		}
	}()

	ticker := time.NewTicker(25 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-stop:
			_ = conn.WriteMessage(websocket.CloseMessage, websocket.FormatCloseMessage(websocket.CloseNormalClosure, ""))
			return true
		case <-done:
			return true
		case <-ticker.C:
			if sendAddress() != nil {
				return true
			}
			_ = conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if err := conn.WriteMessage(websocket.TextMessage, []byte("ping")); err != nil {
				return true
			}
		}
	}
}

func pairingURL(cfg *Config) string {
	q := url.Values{}
	q.Set("id", cfg.ID)
	q.Set("token", cfg.Token)
	q.Set("ip", cfg.IP)
	q.Set("port", fmt.Sprint(cfg.Port))
	q.Set("mac", cfg.MAC)
	q.Set("name", cfg.Name)
	q.Set("os", agentOS)
	// The command key stays in the URL fragment, so it is not sent to the web
	// host in the initial pairing-page request. The QR scanner still receives it.
	fragment := url.Values{}
	fragment.Set("commandKey", cfg.CommandKey)
	return strings.TrimRight(webAppURL, "/") + "/?" + q.Encode() + "#" + fragment.Encode()
}

type managementStatus struct {
	Events             []historyEvent `json:"events"`
	HistoryUnavailable bool           `json:"historyUnavailable,omitempty"`
	Name               string         `json:"name"`
	ID                 string         `json:"id"`
	OS                 string         `json:"os"`
	IP                 string         `json:"ip"`
	Port               int            `json:"port"`
	ServiceRunning     bool           `json:"serviceRunning"`
	RelayEnabled       bool           `json:"relayEnabled"`
	PairingURL         string         `json:"pairingUrl,omitempty"`
	QRPNG              string         `json:"qrPng,omitempty"`
}

func writeManagementOutput(includePairing bool) error {
	cfg, err := loadOrCreateConfig()
	if err != nil {
		return err
	}
	status := managementStatus{Name: cfg.Name, ID: cfg.ID, OS: agentOS, IP: cfg.IP, Port: cfg.Port, ServiceRunning: serviceRunning(), RelayEnabled: !cfg.RelayDisabled}
	status.Events, err = readHistory(configDir)
	status.HistoryUnavailable = err != nil
	if includePairing {
		link := pairingURL(cfg)
		png, err := qrcode.Encode(link, qrcode.Medium, 320)
		if err != nil {
			return err
		}
		status.PairingURL = link
		status.QRPNG = base64.StdEncoding.EncodeToString(png)
	}
	data, err := json.Marshal(status)
	if err != nil {
		return err
	}
	if managementOutput == "" {
		_, err = fmt.Println(string(data))
		return err
	}
	// Electron creates a private temporary directory; 0644 lets the desktop
	// user read a root-written result while other users cannot traverse it.
	return os.WriteFile(managementOutput, data, 0o644)
}

func setRelayEnabled(enabled bool) error {
	cfg, err := loadOrCreateConfig()
	if err != nil {
		return err
	}
	changed := cfg.RelayDisabled == enabled
	cfg.RelayDisabled = !enabled
	if err := saveConfig(cfg); err != nil {
		return err
	}
	if err := restartAgentService(); err != nil {
		return err
	}
	if changed {
		if enabled {
			recordLocalEvent("relay_changed", "Relay remote access enabled locally.")
		} else {
			recordLocalEvent("relay_changed", "Relay remote access disabled locally.")
		}
	}
	return writeManagementOutput(false)
}

func showPairing() error {
	if managementOutput != "" {
		return writeManagementOutput(true)
	}
	cfg, err := loadOrCreateConfig()
	if err != nil {
		return err
	}
	link := pairingURL(cfg)
	png, err := qrcode.Encode(link, qrcode.Medium, 320)
	if err != nil {
		return err
	}
	page := fmt.Sprintf(`<!doctype html><html><head><meta charset="utf-8"><title>Pair SilentPower</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#111;color:#f5f5f5;font-family:"Segoe UI Variable","Segoe UI",system-ui,sans-serif;text-align:center;-webkit-font-smoothing:antialiased}
h1{font-weight:600;letter-spacing:-.02em;font-size:28px;margin:0 0 28px}img{background:#fff;padding:20px;border-radius:24px;display:block;margin:0 auto}
p{color:#9a9a9a;font-size:14px;margin:20px 0 0}code{color:#f5f5f5;font-family:ui-monospace,Consolas,monospace}</style></head>
<body><div><h1>Scan to pair %s</h1><img src="data:image/png;base64,%s" alt="Pairing QR code">
<p>Open your phone camera or the SilentPower app and scan this code.</p>
<p>%s : <code>%d</code></p></div></body></html>`,
		html.EscapeString(cfg.Name), base64.StdEncoding.EncodeToString(png), html.EscapeString(cfg.IP), cfg.Port)
	return presentPairing(page, link)
}
