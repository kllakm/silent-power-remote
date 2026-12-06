//go:build linux

package main

import (
	"net/url"
	"reflect"
	"testing"
)

func TestLinuxPowerCommands(t *testing.T) {
	for _, tc := range []struct{ action, name, argument string }{
		{"shutdown", "systemctl", "poweroff"},
		{"restart", "systemctl", "reboot"},
		{"sleep", "systemctl", "suspend"},
		{"lock", "loginctl", "lock-sessions"},
	} {
		t.Run(tc.action, func(t *testing.T) {
			name, args, err := powerCommand(tc.action)
			if err != nil || name != tc.name || !reflect.DeepEqual(args, []string{tc.argument}) {
				t.Fatalf("unexpected command: %s %v %v", name, args, err)
			}
		})
	}
	if _, _, err := powerCommand("shell"); err == nil {
		t.Fatal("arbitrary commands must be rejected")
	}
}

func TestLinuxPairingOS(t *testing.T) {
	u, err := url.Parse(pairingURL(&Config{ID: "sp2_test", Token: "secret", CommandKey: testCommandKey, IP: "192.168.1.5", Port: 8765}))
	if err != nil {
		t.Fatal(err)
	}
	if u.Query().Get("os") != "linux" || u.Query().Get("port") != "8765" {
		t.Fatal("Linux pairing must carry its OS and the agent port")
	}
	fragment, err := url.ParseQuery(u.Fragment)
	if err != nil || fragment.Get("commandKey") != testCommandKey || u.Query().Has("commandKey") {
		t.Fatal("the command key must be available to the QR scanner only in the URL fragment")
	}
}
