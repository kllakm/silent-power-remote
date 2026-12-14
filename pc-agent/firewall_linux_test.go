//go:build linux

package main

import (
	"errors"
	"path/filepath"
	"strings"
	"testing"
)

type firewallCall struct {
	name string
	args []string
}

func fakeFirewall(t *testing.T, active string, output string) *[]firewallCall {
	t.Helper()
	oldState, oldLookPath, oldCommand, oldPrefixes := firewallState, firewallLookPath, firewallCommand, connectedPrefixes
	firewallState = filepath.Join(t.TempDir(), "firewall.json")
	calls := &[]firewallCall{}
	firewallLookPath = func(name string) (string, error) {
		if active == "both" || name == active || (name == "ufw" && active == "ufw") || (name == "firewall-cmd" && active == "firewalld") {
			return "/sbin/" + name, nil
		}
		return "", errors.New("not installed")
	}
	firewallCommand = func(name string, args ...string) (string, error) {
		copied := append([]string(nil), args...)
		*calls = append(*calls, firewallCall{name: name, args: copied})
		joined := strings.Join(copied, " ")
		switch joined {
		case "status":
			return "Status: active", nil
		case "--state":
			return "running", nil
		case "--get-default-zone":
			return "public", nil
		}
		if strings.HasPrefix(joined, "--get-zone-of-interface=") {
			return "home", nil
		}
		return output, nil
	}
	connectedPrefixes = func() ([]connectedPrefix, error) {
		return []connectedPrefix{{Prefix: "192.168.1.0/24", Interface: "eth0"}, {Prefix: "10.0.0.0/24", Interface: "tailscale0"}}, nil
	}
	t.Cleanup(func() {
		firewallState, firewallLookPath, firewallCommand, connectedPrefixes = oldState, oldLookPath, oldCommand, oldPrefixes
	})
	return calls
}

func TestUFWFirewallLifecycle(t *testing.T) {
	calls := fakeFirewall(t, "ufw", "Rule added")
	message, err := configureFirewall(8765, false, false)
	if err != nil || !strings.Contains(message, "using ufw") {
		t.Fatalf("configure: %q, %v", message, err)
	}
	manifest, err := readFirewallManifest()
	if err != nil || len(manifest.Rules) != 4 {
		t.Fatalf("manifest: %+v, %v", manifest, err)
	}
	protocols := map[string]bool{}
	for _, rule := range manifest.Rules {
		if rule.Backend != "ufw" || rule.Port != 8765 || !rule.Runtime {
			t.Fatalf("unexpected rule: %+v", rule)
		}
		protocols[rule.Protocol] = true
	}
	if !protocols["tcp"] || !protocols["udp"] {
		t.Fatalf("missing command or discovery protocol: %+v", protocols)
	}
	if _, err := configureFirewall(8765, false, false); err != nil {
		t.Fatal(err)
	}
	manifest, _ = readFirewallManifest()
	if len(manifest.Rules) != 4 {
		t.Fatal("repeat install duplicated owned rules")
	}
	if err := removeOwnedFirewallRules(); err != nil {
		t.Fatal(err)
	}
	manifest, _ = readFirewallManifest()
	if len(manifest.Rules) != 0 {
		t.Fatal("uninstall rules were not cleared")
	}
	foundDelete := false
	for _, call := range *calls {
		if call.name == "ufw" && len(call.args) > 0 && call.args[0] == "delete" {
			foundDelete = true
		}
	}
	if !foundDelete {
		t.Fatal("owned UFW rules were never removed")
	}
}

func TestFirewallManifestCreatesConfiguredParent(t *testing.T) {
	fakeFirewall(t, "ufw", "Rule added")
	firewallState = filepath.Join(t.TempDir(), "nested", "state", "firewall.json")
	want := firewallManifest{Disabled: true}
	if err := writeFirewallManifest(want); err != nil {
		t.Fatal(err)
	}
	got, err := readFirewallManifest()
	if err != nil || !got.Disabled || len(got.Rules) != 0 {
		t.Fatalf("configured state was not persisted: %+v, %v", got, err)
	}
}

func TestFirewallOptOutPersistsAndCanBeReenabled(t *testing.T) {
	calls := fakeFirewall(t, "ufw", "Rule added")
	if _, err := configureFirewall(8765, true, false); err != nil {
		t.Fatal(err)
	}
	afterOptOut, _ := readFirewallManifest()
	if len(afterOptOut.Rules) != 0 || !afterOptOut.Disabled {
		t.Fatalf("opt-out retained stale ownership: %+v", afterOptOut)
	}
	*calls = nil
	message, err := configureFirewall(8765, false, false)
	if err != nil || !strings.Contains(message, "remains disabled") || len(*calls) != 0 {
		t.Fatalf("opt-out was not preserved: %q, %v, %v", message, err, *calls)
	}
	if _, err := configureFirewall(8765, false, true); err != nil {
		t.Fatal(err)
	}
	manifest, _ := readFirewallManifest()
	if manifest.Disabled || len(manifest.Rules) != 4 {
		t.Fatalf("explicit re-enable failed: %+v", manifest)
	}
}

func TestFirewallDoesNotClaimPreexistingRules(t *testing.T) {
	fakeFirewall(t, "ufw", "Skipping adding existing rule")
	if _, err := configureFirewall(8765, false, false); err != nil {
		t.Fatal(err)
	}
	manifest, _ := readFirewallManifest()
	if len(manifest.Rules) != 0 {
		t.Fatal("pre-existing administrator rule was claimed")
	}
}

func TestFirewalldUsesRuntimeAndPermanentZoneRules(t *testing.T) {
	calls := fakeFirewall(t, "firewalld", "success")
	if _, err := configureFirewall(9876, false, false); err != nil {
		t.Fatal(err)
	}
	manifest, _ := readFirewallManifest()
	if len(manifest.Rules) != 4 {
		t.Fatalf("rules: %+v", manifest.Rules)
	}
	for _, rule := range manifest.Rules {
		if rule.Zone != "home" || !rule.Runtime || !rule.Permanent || rule.Port != 9876 {
			t.Fatalf("unexpected firewalld rule: %+v", rule)
		}
		if got := firewalldRichRule(rule); got != `rule family="ipv4" source address="`+rule.Prefix+`" port port="9876" protocol="`+rule.Protocol+`" accept` {
			t.Fatalf("invalid rich rule quoting: %s", got)
		}
	}
	foundPermanent := false
	for _, call := range *calls {
		if call.name == "firewall-cmd" && strings.Contains(strings.Join(call.args, " "), "--permanent --zone=home --add-rich-rule=") {
			foundPermanent = true
		}
	}
	if !foundPermanent {
		t.Fatal("firewalld rule was not persisted independently")
	}
}

func TestFailedFirewallCleanupKeepsOwnership(t *testing.T) {
	fakeFirewall(t, "ufw", "Rule added")
	if _, err := configureFirewall(8765, false, false); err != nil {
		t.Fatal(err)
	}
	original := firewallCommand
	firewallCommand = func(name string, args ...string) (string, error) {
		if len(args) > 0 && args[0] == "delete" {
			return "", errors.New("simulated deletion failure")
		}
		return original(name, args...)
	}
	if err := removeOwnedFirewallRules(); err == nil {
		t.Fatal("deletion failure was ignored")
	}
	manifest, _ := readFirewallManifest()
	if len(manifest.Rules) != 4 {
		t.Fatalf("surviving rules were forgotten: %+v", manifest.Rules)
	}
}

func TestPartialFirewalldFailureKeepsRuntimeOwnership(t *testing.T) {
	fakeFirewall(t, "firewalld", "success")
	original := firewallCommand
	firewallCommand = func(name string, args ...string) (string, error) {
		joined := strings.Join(args, " ")
		if strings.HasPrefix(joined, "--permanent") && strings.Contains(joined, "--add-rich-rule") {
			return "", errors.New("simulated permanent failure")
		}
		return original(name, args...)
	}
	if _, err := configureFirewall(8765, false, false); err == nil {
		t.Fatal("permanent rule failure was ignored")
	}
	manifest, _ := readFirewallManifest()
	if len(manifest.Rules) != 1 {
		t.Fatalf("the partially added runtime rule was forgotten: %+v", manifest.Rules)
	}
	for _, rule := range manifest.Rules {
		if !rule.Runtime || rule.Permanent {
			t.Fatalf("incorrect partial ownership: %+v", rule)
		}
	}
}

func TestBothActiveFirewallsFailClosed(t *testing.T) {
	calls := fakeFirewall(t, "both", "success")
	if _, err := configureFirewall(8765, false, false); err == nil {
		t.Fatal("ambiguous active firewalls were accepted")
	}
	for _, call := range *calls {
		if strings.Contains(strings.Join(call.args, " "), "--add-rich-rule") || strings.Contains(strings.Join(call.args, " "), " allow ") {
			t.Fatalf("firewall changed despite ambiguity: %v", call)
		}
	}
}
