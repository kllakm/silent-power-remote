//go:build linux

package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strings"
)

const firewallComment = "SilentPower managed"

var (
	firewallState     = configDir + "/firewall.json"
	firewallLookPath  = exec.LookPath
	connectedPrefixes = connectedIPv4Prefixes
)

type firewallRule struct {
	Backend   string `json:"backend"`
	Zone      string `json:"zone,omitempty"`
	Prefix    string `json:"prefix"`
	Port      int    `json:"port"`
	Protocol  string `json:"protocol,omitempty"`
	Runtime   bool   `json:"runtime,omitempty"`
	Permanent bool   `json:"permanent,omitempty"`
}

type firewallManifest struct {
	Disabled bool           `json:"disabled,omitempty"`
	Rules    []firewallRule `json:"rules,omitempty"`
}

type connectedPrefix struct {
	Prefix    string
	Interface string
}

var firewallCommand = func(name string, args ...string) (string, error) {
	output, err := exec.Command(name, args...).CombinedOutput()
	return strings.TrimSpace(string(output)), err
}

func connectedIPv4Prefixes() ([]connectedPrefix, error) {
	interfaces, err := net.Interfaces()
	if err != nil {
		return nil, err
	}
	seen := make(map[string]bool)
	var prefixes []connectedPrefix
	for _, iface := range interfaces {
		if iface.Flags&net.FlagUp == 0 || iface.Flags&net.FlagLoopback != 0 {
			continue
		}
		addresses, err := iface.Addrs()
		if err != nil {
			continue
		}
		for _, address := range addresses {
			network, ok := address.(*net.IPNet)
			if !ok || network.IP.To4() == nil {
				continue
			}
			ip := network.IP.To4()
			ones, bits := network.Mask.Size()
			if bits != 32 || ones <= 0 || ip.IsUnspecified() || ip.IsMulticast() {
				continue
			}
			masked := ip.Mask(network.Mask)
			prefix := fmt.Sprintf("%s/%d", masked.String(), ones)
			if seen[prefix] {
				continue
			}
			seen[prefix] = true
			prefixes = append(prefixes, connectedPrefix{Prefix: prefix, Interface: iface.Name})
		}
	}
	sort.Slice(prefixes, func(i, j int) bool { return prefixes[i].Prefix < prefixes[j].Prefix })
	return prefixes, nil
}

func readFirewallManifest() (firewallManifest, error) {
	var manifest firewallManifest
	data, err := os.ReadFile(firewallState)
	if errors.Is(err, os.ErrNotExist) {
		return manifest, nil
	}
	if err != nil {
		return manifest, err
	}
	if err := json.Unmarshal(data, &manifest); err != nil {
		return manifest, fmt.Errorf("parse firewall state: %w", err)
	}
	return manifest, nil
}

func writeFirewallManifest(manifest firewallManifest) error {
	if err := os.MkdirAll(filepath.Dir(firewallState), 0o700); err != nil {
		return err
	}
	data, err := json.MarshalIndent(manifest, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(firewallState, data, 0o600)
}

func firewallProtocol(rule firewallRule) string {
	if rule.Protocol == "udp" {
		return "udp"
	}
	return "tcp"
}

func ufwArgs(rule firewallRule, remove bool) []string {
	args := []string{}
	if remove {
		args = append(args, "delete")
	}
	return append(args, "allow", "proto", firewallProtocol(rule), "from", rule.Prefix, "to", "any", "port", fmt.Sprint(rule.Port), "comment", firewallComment)
}

func firewalldRichRule(rule firewallRule) string {
	return fmt.Sprintf(`rule family="ipv4" source address="%s" port port="%d" protocol="%s" accept`, rule.Prefix, rule.Port, firewallProtocol(rule))
}

func firewalldArgs(rule firewallRule, remove, permanent bool) []string {
	args := []string{}
	if permanent {
		args = append(args, "--permanent")
	}
	operation := "--add-rich-rule"
	if remove {
		operation = "--remove-rich-rule"
	}
	return append(args, "--zone="+rule.Zone, operation+"="+firewalldRichRule(rule))
}

func runFirewallRule(rule firewallRule, remove, permanent bool) (string, error) {
	if rule.Backend == "ufw" {
		return firewallCommand("ufw", ufwArgs(rule, remove)...)
	}
	return firewallCommand("firewall-cmd", firewalldArgs(rule, remove, permanent)...)
}

func alreadyPresent(output string) bool {
	return strings.Contains(strings.ToLower(output), "already_enabled") || strings.Contains(strings.ToLower(output), "skipping adding existing rule")
}

func removeOwnedFirewallRules() error {
	manifest, err := readFirewallManifest()
	if err != nil {
		return err
	}
	var failures []error
	remaining := make([]firewallRule, 0, len(manifest.Rules))
	for i := len(manifest.Rules) - 1; i >= 0; i-- {
		rule := manifest.Rules[i]
		if rule.Runtime {
			if _, err := runFirewallRule(rule, true, false); err != nil {
				failures = append(failures, err)
			} else {
				rule.Runtime = false
			}
		}
		if rule.Permanent {
			if _, err := runFirewallRule(rule, true, true); err != nil {
				failures = append(failures, err)
			} else {
				rule.Permanent = false
			}
		}
		if rule.Runtime || rule.Permanent {
			remaining = append([]firewallRule{rule}, remaining...)
		}
	}
	manifest.Rules = remaining
	if saveErr := writeFirewallManifest(manifest); saveErr != nil {
		failures = append(failures, saveErr)
	}
	return errors.Join(failures...)
}

func activeFirewallBackend() (string, error) {
	ufwActive := false
	if _, err := firewallLookPath("ufw"); err == nil {
		output, err := firewallCommand("ufw", "status")
		if err == nil && strings.Contains(strings.ToLower(output), "status: active") {
			ufwActive = true
		}
	}
	firewalldActive := false
	if _, err := firewallLookPath("firewall-cmd"); err == nil {
		output, err := firewallCommand("firewall-cmd", "--state")
		if err == nil && output == "running" {
			firewalldActive = true
		}
	}
	if ufwActive && firewalldActive {
		return "", errors.New("both UFW and firewalld are active; leaving firewall rules unchanged")
	}
	if ufwActive {
		return "ufw", nil
	}
	if firewalldActive {
		return "firewalld", nil
	}
	return "", nil
}

func configureFirewall(port int, noFirewall, enableFirewall bool) (string, error) {
	manifest, err := readFirewallManifest()
	if err != nil {
		return "", err
	}
	if noFirewall {
		if err := removeOwnedFirewallRules(); err != nil {
			return "", err
		}
		manifest, err = readFirewallManifest()
		if err != nil {
			return "", err
		}
		manifest.Disabled = true
		return "Automatic firewall management disabled.", writeFirewallManifest(manifest)
	}
	if manifest.Disabled && !enableFirewall {
		return "Automatic firewall management remains disabled by the saved installer option.", nil
	}
	manifest.Disabled = false
	backend, err := activeFirewallBackend()
	if err != nil {
		return "", err
	}
	if backend == "" {
		return "No active UFW or firewalld firewall found; no firewall changes were needed.", writeFirewallManifest(manifest)
	}
	if err := removeOwnedFirewallRules(); err != nil {
		return "", err
	}
	prefixes, err := connectedPrefixes()
	if err != nil {
		return "", err
	}
	if len(prefixes) == 0 {
		return "No connected IPv4 subnet was found; no inbound firewall rule was added.", writeFirewallManifest(manifest)
	}
	defaultZone := ""
	if backend == "firewalld" {
		defaultZone, err = firewallCommand("firewall-cmd", "--get-default-zone")
		if err != nil || defaultZone == "" {
			return "", errors.New("could not determine the default firewalld zone")
		}
	}
	manifest.Rules = nil
	for _, prefix := range prefixes {
		for _, protocol := range []string{"tcp", "udp"} {
			rule := firewallRule{Backend: backend, Prefix: prefix.Prefix, Port: port, Protocol: protocol, Zone: defaultZone}
			if backend == "firewalld" {
				if zone, zoneErr := firewallCommand("firewall-cmd", "--get-zone-of-interface="+prefix.Interface); zoneErr == nil && zone != "" && zone != "no zone" {
					rule.Zone = zone
				}
			}
			output, ruleErr := runFirewallRule(rule, false, false)
			if ruleErr != nil {
				_ = writeFirewallManifest(manifest)
				return "", fmt.Errorf("add firewall rule for %s: %w", prefix.Prefix, ruleErr)
			}
			rule.Runtime = !alreadyPresent(output)
			if rule.Runtime {
				manifest.Rules = append(manifest.Rules, rule)
			}
			if backend == "firewalld" {
				output, ruleErr = runFirewallRule(rule, false, true)
				if ruleErr != nil {
					_ = writeFirewallManifest(manifest)
					return "", fmt.Errorf("persist firewall rule for %s: %w", prefix.Prefix, ruleErr)
				}
				rule.Permanent = !alreadyPresent(output)
				if rule.Permanent {
					if rule.Runtime {
						manifest.Rules[len(manifest.Rules)-1].Permanent = true
					} else {
						manifest.Rules = append(manifest.Rules, rule)
					}
				}
			}
		}
	}
	if err := writeFirewallManifest(manifest); err != nil {
		return "", err
	}
	return fmt.Sprintf("Allowed TCP commands and UDP discovery on %d from connected local subnets using %s.", port, backend), nil
}
