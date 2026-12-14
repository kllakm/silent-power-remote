package main

import (
	"encoding/json"
	"net"
	"strings"
	"testing"
)

const testDiscoveryNonce = "AAECAwQFBgcICQoLDA0ODw"

func TestDiscoveryReplyUsesRequestRouteAndMatchesPhoneVector(t *testing.T) {
	original := routedDiscoveryIP
	t.Cleanup(func() { routedDiscoveryIP = original })
	routedDiscoveryIP = func(*net.UDPAddr) string { return "192.168.86.42" }
	cfg := &Config{ID: "sp2_abc", Port: 8765, CommandKey: strings.Repeat("ab", 32)}
	request, _ := json.Marshal(discoveryRequest{Version: 1, ID: cfg.ID, Nonce: testDiscoveryNonce})
	data, err := discoveryReply(cfg, request, &net.UDPAddr{IP: net.ParseIP("192.168.86.50"), Port: 40000}, 1700000000)
	if err != nil {
		t.Fatal(err)
	}
	var report discoveryReport
	if err := json.Unmarshal(data, &report); err != nil {
		t.Fatal(err)
	}
	if report.IP != "192.168.86.42" || report.Port != 8765 || report.Unix != 1700000000 || report.Nonce != testDiscoveryNonce {
		t.Fatalf("unexpected report: %+v", report)
	}
	if report.Sig != "2DC7gzy6PgGb_CruTc72zKcXvbLFWPPo1Thqtkl1vxs" {
		t.Fatalf("signature mismatch: %s", report.Sig)
	}
}

func TestDiscoveryRejectsOtherPCsMalformedNoncesAndLegacyPairings(t *testing.T) {
	cfg := &Config{ID: "sp2_abc", IP: "192.168.86.42", Port: 8765, CommandKey: strings.Repeat("ab", 32)}
	remote := &net.UDPAddr{IP: net.ParseIP("192.168.86.50"), Port: 40000}
	for _, request := range []discoveryRequest{
		{Version: 1, ID: "another-pc", Nonce: testDiscoveryNonce},
		{Version: 1, ID: cfg.ID, Nonce: "not-a-nonce"},
		{Version: 2, ID: cfg.ID, Nonce: testDiscoveryNonce},
	} {
		data, _ := json.Marshal(request)
		if reply, err := discoveryReply(cfg, data, remote, 1700000000); err == nil || reply != nil {
			t.Fatalf("accepted invalid request %+v", request)
		}
	}
	cfg.CommandKey = ""
	data, _ := json.Marshal(discoveryRequest{Version: 1, ID: cfg.ID, Nonce: testDiscoveryNonce})
	if reply, err := discoveryReply(cfg, data, remote, 1700000000); err == nil || reply != nil {
		t.Fatal("legacy pairing returned an unsigned discovery response")
	}
}
