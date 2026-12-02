package main

import (
	"crypto/sha256"
	"encoding/hex"
	"strings"
	"testing"
)

func TestFingerprintMatchesRelayVector(t *testing.T) {
	token := strings.Repeat("0123456789abcdef", 4)
	id, gotToken, err := preparePairingIdentity("", token)
	if err != nil || gotToken != token || id != "sp2_a8ae6e6ee929abea3afcfc5258c8ccd6f85273e0d4626d26c7279f3250f77c8e" {
		t.Fatal("identity does not match the relay fingerprint vector")
	}
}

func TestExistingPairingIsPreserved(t *testing.T) {
	id, token, err := preparePairingIdentity("legacy-room", "existing-key")
	if err != nil || id != "legacy-room" || token != "existing-key" {
		t.Fatal("upgrading changed an existing pairing")
	}
}

func TestNewAndResetPairingsUseFreshBoundKeys(t *testing.T) {
	id, token, err := preparePairingIdentity("", "")
	if err != nil || len(token) != 64 {
		t.Fatal("failed to generate a 256-bit pairing key")
	}
	digest := sha256.Sum256([]byte(token))
	if id != "sp2_"+hex.EncodeToString(digest[:]) {
		t.Fatal("new identity is not bound to its key")
	}
	resetID, resetToken, err := preparePairingIdentity("", "")
	if err != nil || resetID == id || resetToken == token {
		t.Fatal("reset did not rotate both identity and key")
	}
}

func TestMissingKeyReplacesUnboundIdentity(t *testing.T) {
	id, token, err := preparePairingIdentity("old-incomplete-room", "")
	if err != nil || len(token) != 64 || !strings.HasPrefix(id, "sp2_") {
		t.Fatal("incomplete configuration kept an unbound identity")
	}
}
