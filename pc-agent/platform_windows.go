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
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/svc"
	"golang.org/x/sys/windows/svc/eventlog"
	"golang.org/x/sys/windows/svc/mgr"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

const (
	agentOS     = "windows"
	serviceName = "SilentPowerAgent"
	displayName = "SilentPower Agent"
	defaultPort = 8765
)

// Settings paths stay variables so tests can point them at a temporary directory.
var (
	configDir    = `C:\ProgramData\SilentPowerAgent`
	configFile   = configDir + `\config.json`
	replayFile   = configDir + `\replay.json`
	pairHTMLFile = configDir + `\pair.html`
)

func main() {
	install := flag.Bool("install", false, "install and start the service")
	uninstall := flag.Bool("uninstall", false, "stop and remove the service")
	pair := flag.Bool("pair", false, "show the pairing QR code")
	resetPair := flag.Bool("reset-pairing", false, "unpair every phone and browser, then show a new QR code")
	history := flag.Bool("history", false, "return recent local event history as management JSON")
	clear := flag.Bool("clear-history", false, "clear local event history (administrator required)")
	status := flag.Bool("status", false, "return service and relay status as JSON")
	setRelay := flag.String("set-relay", "", "turn relay access on or off and restart the service")
	flag.StringVar(&managementOutput, "management-output", "", "write management JSON to this file")
	flag.StringVar(&relayOverride, "relay-url", "", "Cloudflare relay URL (saved to config)")
	flag.Parse()

	switch {
	case *install:
		exitOn(installService())
	case *uninstall:
		exitOn(removeService())
	case *clear:
		exitOn(clearHistory())
	case *history:
		exitOn(writeManagementOutput(false))
	case *status:
		exitOn(writeManagementOutput(false))
	case *setRelay != "":
		if *setRelay != "on" && *setRelay != "off" {
			exitOn(errors.New("--set-relay must be on or off"))
		}
		exitOn(setRelayEnabled(*setRelay == "on"))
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
		verifier, err := newPowerVerifier(cfg, replayFile)
		exitOn(err)
		go runRelay(cfg, nil, verifier)
		exitOn(serve(cfg, nil, verifier))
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
	verifier, err := newPowerVerifier(cfg, replayFile)
	if err != nil {
		elog.Error(1, "command authentication: "+err.Error())
		return true, 1
	}
	stop := make(chan struct{})
	go runRelay(cfg, stop, verifier)
	go func() {
		if err := serve(cfg, stop, verifier); err != nil {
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
		cfg.ID, cfg.Token, cfg.CommandKey = "", "", ""
		nb, _ := json.MarshalIndent(cfg, "", "  ")
		if err := os.WriteFile(configFile, nb, 0o600); err != nil {
			return err
		}
	}
	if _, err := loadOrCreateConfig(); err != nil {
		return err
	}
	if err := os.Remove(replayFile); err != nil && !os.IsNotExist(err) {
		return err
	}
	if err := restartService(); err != nil {
		return err
	}
	recordLocalEvent("pairing_reset", "Pairing reset locally. Previous pairings no longer authorise commands.")
	return showPairing()
}

// Status runs as the signed-in user (no UAC), so ask only for read access:
// mgr.Connect/OpenService request full control, which Windows denies to
// non-administrators and which made a healthy service look stopped.
const (
	statusManagerAccess = windows.SC_MANAGER_CONNECT
	statusServiceAccess = windows.SERVICE_QUERY_STATUS
)

func serviceRunning() bool {
	m, err := windows.OpenSCManager(nil, nil, statusManagerAccess)
	if err != nil {
		return false
	}
	defer windows.CloseServiceHandle(m)
	name, err := windows.UTF16PtrFromString(serviceName)
	if err != nil {
		return false
	}
	s, err := windows.OpenService(m, name, statusServiceAccess)
	if err != nil {
		return false
	}
	defer windows.CloseServiceHandle(s)
	var status windows.SERVICE_STATUS
	if err := windows.QueryServiceStatus(s, &status); err != nil {
		return false
	}
	return status.CurrentState == windows.SERVICE_RUNNING
}

func restartAgentService() error { return restartService() }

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

func presentPairing(page, _ string) error {
	if err := os.WriteFile(pairHTMLFile, []byte(page), 0o600); err != nil {
		return err
	}
	c := exec.Command("cmd", "/c", "start", "", filepath.Clean(pairHTMLFile))
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	return c.Start()
}
