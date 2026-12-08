//go:build linux

package main

import (
	"embed"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"syscall"

	qrcode "github.com/skip2/go-qrcode"
)

const (
	agentOS         = "linux"
	defaultPort     = 8765
	installedBinary = "/usr/local/lib/silentpower/SilentPowerAgent"
	unitFile        = "/etc/systemd/system/silentpower.service"
)

// Settings paths stay variables so tests can point them at a temporary directory.
var (
	configDir  = "/var/lib/silentpower"
	configFile = configDir + "/config.json"
	replayFile = configDir + "/replay.json"
)

//go:embed linux/silentpower.service
var serviceFiles embed.FS

func main() {
	install := flag.Bool("install", false, "install and start the systemd service (sudo required)")
	noFirewall := flag.Bool("no-firewall", false, "do not manage UFW/firewalld rules (saved for future upgrades)")
	enableFirewall := flag.Bool("firewall", false, "re-enable automatic firewall management after --no-firewall")
	uninstall := flag.Bool("uninstall", false, "remove the service, retaining pairing (sudo required)")
	pair := flag.Bool("pair", false, "print a pairing QR code (sudo required)")
	reset := flag.Bool("reset-pairing", false, "rotate pairing and restart the service (sudo required)")
	history := flag.Bool("history", false, "return recent local event history as management JSON")
	clear := flag.Bool("clear-history", false, "clear local event history (administrator required)")
	status := flag.Bool("status", false, "return service and relay status as JSON")
	setRelay := flag.String("set-relay", "", "turn relay access on or off and restart the service")
	flag.StringVar(&managementOutput, "management-output", "", "write management JSON to this file")
	flag.StringVar(&relayOverride, "relay-url", "", "Cloudflare relay URL (saved to config)")
	flag.Parse()
	elog = stdLogger{}
	if os.Geteuid() != 0 {
		exitOn(errors.New("run with sudo; pairing credentials are readable only by root"))
	}
	switch {
	case *install:
		exitOn(installService(*noFirewall, *enableFirewall))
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
	case *reset:
		exitOn(resetPairing())
	default:
		cfg, err := loadOrCreateConfig()
		exitOn(err)
		verifier, err := newPowerVerifier(cfg, replayFile)
		exitOn(err)
		stop := make(chan struct{})
		signals := make(chan os.Signal, 1)
		signal.Notify(signals, syscall.SIGTERM, syscall.SIGINT)
		defer signal.Stop(signals)
		go func() { <-signals; close(stop) }()
		go runRelay(cfg, stop, verifier)
		exitOn(serve(cfg, stop, verifier))
	}
}

func serviceRunning() bool {
	return exec.Command("systemctl", "is-active", "--quiet", "silentpower.service").Run() == nil
}

func restartAgentService() error {
	return systemctl("restart", "silentpower.service")
}

func systemctl(args ...string) error {
	out, err := exec.Command("systemctl", args...).CombinedOutput()
	if err != nil {
		return fmt.Errorf("systemctl %v: %w: %s", args, err, out)
	}
	return nil
}

func installService(noFirewall, enableFirewall bool) error {
	if _, err := os.Stat("/run/systemd/system"); err != nil {
		return errors.New("SilentPower requires a running systemd system")
	}
	for _, command := range []string{"systemctl", "loginctl"} {
		if _, err := exec.LookPath(command); err != nil {
			return err
		}
	}
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	binary, err := os.ReadFile(exe)
	if err != nil {
		return err
	}
	unit, err := serviceFiles.ReadFile("linux/silentpower.service")
	if err != nil {
		return err
	}
	cfg, err := loadOrCreateConfig()
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(installedBinary), 0o755); err != nil {
		return err
	}
	// Atomic replacement permits upgrading the currently running executable.
	if err := os.WriteFile(installedBinary+".new", binary, 0o755); err != nil {
		return err
	}
	if err := os.Rename(installedBinary+".new", installedBinary); err != nil {
		return err
	}
	if err := os.WriteFile(unitFile, unit, 0o644); err != nil {
		return err
	}
	if err := systemctl("daemon-reload"); err != nil {
		return err
	}
	if err := systemctl("enable", "silentpower.service"); err != nil {
		return err
	}
	if err := systemctl("restart", "silentpower.service"); err != nil {
		return err
	}
	firewallMessage, err := configureFirewall(cfg.Port, noFirewall, enableFirewall)
	if err != nil {
		return err
	}
	fmt.Println("SilentPower installed. Pair with: sudo " + installedBinary + " --pair")
	fmt.Println(firewallMessage + " The relay needs outbound HTTPS only.")
	return nil
}

func removeService() error {
	var failures []error
	if err := systemctl("disable", "--now", "silentpower.service"); err != nil {
		failures = append(failures, err)
	}
	if err := os.Remove(unitFile); err != nil && !os.IsNotExist(err) {
		failures = append(failures, err)
	}
	if err := systemctl("daemon-reload"); err != nil {
		failures = append(failures, err)
	}
	if err := os.Remove(installedBinary); err != nil && !os.IsNotExist(err) {
		failures = append(failures, err)
	}
	if err := removeOwnedFirewallRules(); err != nil {
		failures = append(failures, err)
	}
	fmt.Println("Service removed. Pairing kept in " + configDir + "; delete that directory to erase it.")
	return errors.Join(failures...)
}

func resetPairing() error {
	b, err := os.ReadFile(configFile)
	if err != nil {
		return err
	}
	var cfg Config
	if err := json.Unmarshal(b, &cfg); err != nil {
		return err
	}
	cfg.ID, cfg.Token, cfg.CommandKey = "", "", ""
	b, err = json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return err
	}
	if err := os.WriteFile(configFile, b, 0o600); err != nil {
		return err
	}
	if _, err := loadOrCreateConfig(); err != nil {
		return err
	}
	if err := os.Remove(replayFile); err != nil && !os.IsNotExist(err) {
		return err
	}
	if err := systemctl("restart", "silentpower.service"); err != nil {
		return err
	}
	recordLocalEvent("pairing_reset", "Pairing reset locally. Previous pairings no longer authorise commands.")
	return showPairing()
}

func presentPairing(_ string, link string) error {
	qr, err := qrcode.New(link, qrcode.Medium)
	if err != nil {
		return err
	}
	fmt.Println("SilentPower — scan this QR code with your phone. Keep it private.")
	fmt.Print(qr.ToSmallString(false))
	fmt.Println("Pairing link (contains your secret token):\n" + link)
	return nil
}

func powerCommand(action string) (string, []string, error) {
	switch action {
	case "shutdown":
		return "systemctl", []string{"poweroff"}, nil
	case "restart":
		return "systemctl", []string{"reboot"}, nil
	case "sleep":
		return "systemctl", []string{"suspend"}, nil
	case "lock":
		return "loginctl", []string{"lock-sessions"}, nil
	default:
		return "", nil, errors.New("unknown action")
	}
}

func doPower(action string) error {
	name, args, err := powerCommand(action)
	if err != nil {
		return err
	}
	out, err := exec.Command(name, args...).CombinedOutput()
	if err != nil {
		return fmt.Errorf("%s: %w: %s", action, err, out)
	}
	return nil
}

// logind asks graphical sessions to lock; the desktop must support its lock signal.
func lockSession() error { return doPower("lock") }
