package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"strings"
	"testing"
)

func TestAddressMessageUsesCurrentInterfaceAndVerifies(t *testing.T) {
	original := primaryInterface
	t.Cleanup(func() { primaryInterface = original })
	primaryInterface = func() (string, string) { return "192.168.86.42", "" }
	cfg := &Config{ID: "sp2_abc", IP: "192.168.86.20", Port: 8765, CommandKey: strings.Repeat("ab", 32)}
	msg := addressMessage(cfg, 1700000000)
	if !strings.HasPrefix(string(msg), "addr:") {
		t.Fatalf("missing prefix: %q", msg)
	}
	var report AddressReport
	if err := json.Unmarshal(msg[5:], &report); err != nil {
		t.Fatal(err)
	}
	if report.IP != "192.168.86.42" || report.Port != 8765 || report.Unix != 1700000000 {
		t.Fatalf("unexpected report %+v", report)
	}
	key, _ := hex.DecodeString(cfg.CommandKey)
	mac := hmac.New(sha256.New, key)
	mac.Write([]byte("SilentPower-address-v1\nsp2_abc\n192.168.86.42\n8765\n1700000000"))
	if report.Sig != base64.RawURLEncoding.EncodeToString(mac.Sum(nil)) {
		t.Fatal("signature mismatch")
	}
}

func TestAddressMessageSkipsLegacyPairing(t *testing.T) {
	if msg := addressMessage(&Config{ID: "x", IP: "10.0.0.2", Port: 8765}, 1); msg != nil {
		t.Fatalf("expected nil, got %q", msg)
	}
}
