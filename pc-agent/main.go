//go:build windows

// SilentPowerAgent: a CGO-free Windows Service with no UI or tray icon.
// It exposes a tiny HTTP API on the local network so the SilentPower Remote app
// can shut down, restart, sleep or lock this PC.
//
//	SilentPowerAgent.exe --install    install and start the service
//	SilentPowerAgent.exe --uninstall  stop and remove the service
//	SilentPowerAgent.exe --pair       show the pairing QR code in the browser
//	SilentPowerAgent.exe --reset-pairing  unpair all devices and show a new QR code
package main

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"html"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"
	"unsafe"

	"github.com/gorilla/websocket"
	qrcode "github.com/skip2/go-qrcode"
	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/svc"
	"golang.org/x/sys/windows/svc/eventlog"
	"golang.org/x/sys/windows/svc/mgr"
)

const (
	serviceName  = "SilentPowerAgent"
	displayName  = "SilentPower Agent"
	defaultPort  = 8765
	configDir    = `C:\ProgramData\SilentPowerAgent`
	configFile   = configDir + `\config.json`
	pairHTMLFile = configDir + `\pair.html`
)

// relayOverride is set from --relay-url and saved into config.json.
var relayOverride string

// webAppURL is the published web remote. Override at build time:
// go build -ldflags "-X main.webAppURL=https://your-app.example"
var webAppURL = "https://silent-power.kllakm.workers.dev/app"

// defaultRelay is the Cloudflare relay. Override at build time with -X main.defaultRelay=...
var defaultRelay = "https://relay.kllakm.workers.dev"

type Config struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Token    string `json:"token"`
	Port     int    `json:"port"`
	MAC      string `json:"mac"`
	IP       string `json:"ip"`
	RelayURL string `json:"relay_url"`
}

var elog interface {
	Info(uint32, string) error
	Error(uint32, string) error
}

type stdLogger struct{}

func (stdLogger) Info(_ uint32, s string) error  { log.Println(s); return nil }
func (stdLogger) Error(_ uint32, s string) error { log.Println("ERROR:", s); return nil }

func main() {
	install := flag.Bool("install", false, "install and start the service")
	uninstall := flag.Bool("uninstall", false, "stop and remove the service")
	pair := flag.Bool("pair", false, "show the pairing QR code")
	resetPair := flag.Bool("reset-pairing", false, "unpair every phone and browser, then show a new QR code")
	flag.StringVar(&relayOverride, "relay-url", "", "Cloudflare relay URL (saved to config)")
	flag.Parse()

	switch {
	case *install:
		exitOn(installService())
	case *uninstall:
		exitOn(removeService())
	case *pair:
		exitOn(showPairing())
	case *resetPair:
		exitOn(resetPairing())
	default:
		isService, err := svc.IsWindowsService()
		exitOn(err)
		if isService {
			if el, err := eventlog.Open(serviceName); err == nil {
				elog = el
				defer el.Close()
			} else {
				elog = stdLogger{}
			}
			exitOn(svc.Run(serviceName, &agent{}))
			return
		}
		// Debug mode when run from a console.
		elog = stdLogger{}
		cfg, err := loadOrCreateConfig()
		exitOn(err)
		go runRelay(cfg, nil)
		exitOn(serve(cfg, nil))
	}
}

func exitOn(err error) {
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

// ---------- service ----------

type agent struct{}

func (a *agent) Execute(_ []string, r <-chan svc.ChangeRequest, s chan<- svc.Status) (bool, uint32) {
	s <- svc.Status{State: svc.StartPending}
	cfg, err := loadOrCreateConfig()
	if err != nil {
		elog.Error(1, "config: "+err.Error())
		return true, 1
	}
	stop := make(chan struct{})
	go runRelay(cfg, stop)
	go func() {
		if err := serve(cfg, stop); err != nil {
			elog.Error(1, "http: "+err.Error())
		}
	}()
	s <- svc.Status{State: svc.Running, Accepts: svc.AcceptStop | svc.AcceptShutdown}
	for c := range r {
		switch c.Cmd {
		case svc.Interrogate:
			s <- c.CurrentStatus
		case svc.Stop, svc.Shutdown:
			close(stop)
			s <- svc.Status{State: svc.StopPending}
			return false, 0
		}
	}
	return false, 0
}

func installService() error {
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	if _, err := loadOrCreateConfig(); err != nil {
		return err
	}
	m, err := mgr.Connect()
	if err != nil {
		return err
	}
	defer m.Disconnect()
	if s, err := m.OpenService(serviceName); err == nil {
		s.Close()
		return startService(m)
	}
	s, err := m.CreateService(serviceName, exe, mgr.Config{
		DisplayName: displayName,
		Description: "Lets SilentPower Remote control this PC's power over the local network.",
		StartType:   mgr.StartAutomatic,
	})
	if err != nil {
		return err
	}
	_ = s.SetRecoveryActions([]mgr.RecoveryAction{{Type: mgr.ServiceRestart, Delay: 5 * time.Second}}, 86400)
	s.Close()
	_ = eventlog.InstallAsEventCreate(serviceName, eventlog.Error|eventlog.Warning|eventlog.Info)
	return startService(m)
}

func startService(m *mgr.Mgr) error {
	s, err := m.OpenService(serviceName)
	if err != nil {
		return err
	}
	defer s.Close()
	if err := s.Start(); err != nil && !strings.Contains(err.Error(), "already running") {
		return err
	}
	return nil
}

func removeService() error {
	m, err := mgr.Connect()
	if err != nil {
		return err
	}
	defer m.Disconnect()
	s, err := m.OpenService(serviceName)
	if err != nil {
		return nil // not installed
	}
	defer s.Close()
	_, _ = s.Control(svc.Stop)
	_ = eventlog.Remove(serviceName)
	return s.Delete()
}

// ---------- config ----------

func loadOrCreateConfig() (*Config, error) {
	cfg := &Config{}
	if b, err := os.ReadFile(configFile); err == nil {
		_ = json.Unmarshal(b, cfg)
	}
	changed := false
	if cfg.ID == "" {
		cfg.ID = randomHex(8)
		changed = true
	}
	if cfg.Token == "" {
		cfg.Token = randomHex(32)
		changed = true
	}
	if cfg.Port == 0 {
		cfg.Port = defaultPort
		changed = true
	}
	if cfg.Name == "" {
		cfg.Name, _ = os.Hostname()
		changed = true
	}
	if relayOverride != "" && relayOverride != cfg.RelayURL {
		cfg.RelayURL = relayOverride
		changed = true
	}
	if cfg.RelayURL == "" {
		cfg.RelayURL = defaultRelay
		changed = true
	}
	ip, mac := primaryInterface()
	if ip != "" && ip != cfg.IP {
		cfg.IP = ip
		changed = true
	}
	if mac != "" && mac != cfg.MAC {
		cfg.MAC = mac
		changed = true
	}
	if changed {
		if err := os.MkdirAll(configDir, 0o700); err != nil {
			return nil, err
		}
		b, _ := json.MarshalIndent(cfg, "", "  ")
		if err := os.WriteFile(configFile, b, 0o600); err != nil {
			return nil, err
		}
	}
	return cfg, nil
}

func randomHex(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// primaryInterface returns the private IPv4 address and MAC of the first active adapter.
func primaryInterface() (string, string) {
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

func serve(cfg *Config, stop <-chan struct{}) error {
	mux := http.NewServeMux()
	mux.HandleFunc("/ping", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, map[string]any{"ok": true, "id": cfg.ID, "name": cfg.Name, "mac": cfg.MAC})
	})
	mux.HandleFunc("/power", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		auth := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
		if subtle.ConstantTimeCompare([]byte(auth), []byte(cfg.Token)) != 1 {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		action := r.URL.Query().Get("action")
		if !validAction(action) {
			http.Error(w, "unknown action", http.StatusBadRequest)
			return
		}
		if err := executeAction(action); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "action": action})
	})

	srv := &http.Server{Addr: fmt.Sprintf(":%d", cfg.Port), Handler: cors(mux), ReadHeaderTimeout: 5 * time.Second}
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
	if action == "lock" {
		return lockSession()
	}
	go func() {
		time.Sleep(500 * time.Millisecond)
		if err := doPower(action); err != nil {
			elog.Error(2, action+": "+err.Error())
		}
	}()
	return nil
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
	u.RawQuery = q.Encode()
	return u.String(), nil
}

// runRelay keeps an outbound WebSocket to the relay open, reconnecting with
// exponential backoff (2s → 30s). Commands arriving on it use executeAction.
func runRelay(cfg *Config, stop <-chan struct{}) {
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
		connected := relaySession(wsURL, stop)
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
func relaySession(wsURL string, stop <-chan struct{}) bool {
	dialer := websocket.Dialer{HandshakeTimeout: 10 * time.Second}
	conn, _, err := dialer.Dial(wsURL, nil)
	if err != nil {
		elog.Error(3, "relay connect: "+err.Error())
		return false
	}
	defer conn.Close()
	elog.Info(3, "relay connected")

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
			var msg struct {
				Action string `json:"action"`
			}
			if json.Unmarshal(data, &msg) != nil || !validAction(msg.Action) {
				continue
			}
			if err := executeAction(msg.Action); err != nil {
				elog.Error(3, "relay "+msg.Action+": "+err.Error())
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
			_ = conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if err := conn.WriteMessage(websocket.TextMessage, []byte("ping")); err != nil {
				return true
			}
		}
	}
}

// ---------- power ----------

var (
	powrprof        = windows.NewLazySystemDLL("powrprof.dll")
	setSuspendState = powrprof.NewProc("SetSuspendState")
)

func enableShutdownPrivilege() error {
	var tok windows.Token
	if err := windows.OpenProcessToken(windows.CurrentProcess(), windows.TOKEN_ADJUST_PRIVILEGES|windows.TOKEN_QUERY, &tok); err != nil {
		return err
	}
	defer tok.Close()
	var luid windows.LUID
	name, _ := windows.UTF16PtrFromString("SeShutdownPrivilege")
	if err := windows.LookupPrivilegeValue(nil, name, &luid); err != nil {
		return err
	}
	tp := windows.Tokenprivileges{PrivilegeCount: 1}
	tp.Privileges[0] = windows.LUIDAndAttributes{Luid: luid, Attributes: windows.SE_PRIVILEGE_ENABLED}
	return windows.AdjustTokenPrivileges(tok, false, &tp, 0, nil, nil)
}

func doPower(action string) error {
	if err := enableShutdownPrivilege(); err != nil {
		return err
	}
	switch action {
	case "shutdown", "restart":
		msg, _ := windows.UTF16PtrFromString("SilentPower Remote")
		const reason = 0x80000000 | 0x00040000 // SHTDN_REASON_FLAG_PLANNED | MINOR_OTHER
		return windows.InitiateSystemShutdownEx(nil, msg, 0, true, action == "restart", reason)
	case "sleep":
		// SetSuspendState(hibernate=false, force=false, disableWakeEvent=false)
		r, _, err := setSuspendState.Call(0, 0, 0)
		if r == 0 {
			return err
		}
	}
	return nil
}

// lockSession runs LockWorkStation inside the active desktop session.
// A service runs in session 0 and cannot lock the user's desktop directly,
// so it borrows the logged-on user's token and starts rundll32 as that user.
func lockSession() error {
	sessionID := windows.WTSGetActiveConsoleSessionId()
	if sessionID == 0xFFFFFFFF {
		return errors.New("no active user session")
	}
	var userToken windows.Token
	if err := windows.WTSQueryUserToken(sessionID, &userToken); err != nil {
		return fmt.Errorf("WTSQueryUserToken: %w", err)
	}
	defer userToken.Close()

	cmd, _ := windows.UTF16PtrFromString(`C:\Windows\System32\rundll32.exe user32.dll,LockWorkStation`)
	desktop, _ := windows.UTF16PtrFromString(`winsta0\default`)
	si := windows.StartupInfo{Cb: uint32(unsafe.Sizeof(windows.StartupInfo{})), Desktop: desktop}
	var pi windows.ProcessInformation
	if err := windows.CreateProcessAsUser(userToken, nil, cmd, nil, nil, false,
		windows.CREATE_NO_WINDOW, nil, nil, &si, &pi); err != nil {
		return fmt.Errorf("CreateProcessAsUser: %w", err)
	}
	windows.CloseHandle(pi.Thread)
	windows.CloseHandle(pi.Process)
	return nil
}

// ---------- pairing ----------

// resetPairing issues a new ID and token so every previously paired device
// loses access. A new ID is required because the relay room binds to the
// first token it sees and would reject a new one under the old ID.
func resetPairing() error {
	if !windows.GetCurrentProcessToken().IsElevated() {
		exe, err := os.Executable()
		if err != nil {
			return err
		}
		verb, _ := windows.UTF16PtrFromString("runas")
		file, _ := windows.UTF16PtrFromString(exe)
		args, _ := windows.UTF16PtrFromString("--reset-pairing")
		return windows.ShellExecute(0, verb, file, args, nil, windows.SW_HIDE)
	}
	if b, err := os.ReadFile(configFile); err == nil {
		cfg := &Config{}
		_ = json.Unmarshal(b, cfg)
		cfg.ID, cfg.Token = "", ""
		nb, _ := json.MarshalIndent(cfg, "", "  ")
		if err := os.WriteFile(configFile, nb, 0o600); err != nil {
			return err
		}
	}
	if _, err := loadOrCreateConfig(); err != nil {
		return err
	}
	if err := restartService(); err != nil {
		return err
	}
	return showPairing()
}

func restartService() error {
	m, err := mgr.Connect()
	if err != nil {
		return err
	}
	defer m.Disconnect()
	s, err := m.OpenService(serviceName)
	if err != nil {
		return err
	}
	defer s.Close()
	if st, err := s.Query(); err == nil && st.State != svc.Stopped {
		if _, err := s.Control(svc.Stop); err == nil {
			for i := 0; i < 40; i++ {
				time.Sleep(250 * time.Millisecond)
				if st, err := s.Query(); err == nil && st.State == svc.Stopped {
					break
				}
			}
		}
	}
	return s.Start()
}

func pairingURL(cfg *Config) string {
	q := url.Values{}
	q.Set("id", cfg.ID)
	q.Set("token", cfg.Token)
	q.Set("ip", cfg.IP)
	q.Set("port", fmt.Sprint(cfg.Port))
	q.Set("mac", cfg.MAC)
	q.Set("name", cfg.Name)
	return strings.TrimRight(webAppURL, "/") + "/?" + q.Encode()
}

func showPairing() error {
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
	if err := os.WriteFile(pairHTMLFile, []byte(page), 0o600); err != nil {
		return err
	}
	c := exec.Command("cmd", "/c", "start", "", filepath.Clean(pairHTMLFile))
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	return c.Start()
}
