package main

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
)

// Existing identities stay unchanged. New or incomplete identities bind the
// room ID to the key, so knowing the ID alone cannot claim the relay room.
func preparePairingIdentity(id, token string) (string, string, error) {
	if id != "" && token != "" {
		return id, token, nil
	}
	if token == "" {
		key := make([]byte, 32)
		if _, err := rand.Read(key); err != nil {
			return "", "", err
		}
		token = hex.EncodeToString(key)
	}
	digest := sha256.Sum256([]byte(token))
	return "sp2_" + hex.EncodeToString(digest[:]), token, nil
}
