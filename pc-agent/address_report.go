package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net"
)

// AddressReport lets paired phones learn a changed LAN address through the relay.
// It is signed with the pairing command key, so the relay can store it but not forge it.
type AddressReport struct {
	Version int    `json:"v"`
	IP      string `json:"ip"`
	Port    int    `json:"port"`
	Unix    int64  `json:"ts"`
	Sig     string `json:"sig"`
}

func addressSigningBytes(deviceID, ip string, port int, unix int64) []byte {
	return []byte(fmt.Sprintf("SilentPower-address-v1\n%s\n%s\n%d\n%d", deviceID, ip, port, unix))
}

func signAddress(cfg *Config, ip string, unix int64) (AddressReport, error) {
	if !validCommandKey(cfg.CommandKey) {
		return AddressReport{}, errors.New("invalid command key")
	}
	if parsed := net.ParseIP(ip); parsed == nil || parsed.To4() == nil {
		return AddressReport{}, errors.New("invalid IPv4 address")
	}
	if cfg.Port < 1 || cfg.Port > 65535 {
		return AddressReport{}, errors.New("invalid port")
	}
	key, _ := hex.DecodeString(cfg.CommandKey)
	mac := hmac.New(sha256.New, key)
	_, _ = mac.Write(addressSigningBytes(cfg.ID, ip, cfg.Port, unix))
	return AddressReport{Version: 1, IP: ip, Port: cfg.Port, Unix: unix, Sig: base64.RawURLEncoding.EncodeToString(mac.Sum(nil))}, nil
}

// addressMessage is the relay WebSocket text frame; empty when there is nothing valid to report.
func addressMessage(cfg *Config, unix int64) []byte {
	ip, _ := primaryInterface()
	if ip == "" {
		ip = cfg.IP
	}
	report, err := signAddress(cfg, ip, unix)
	if err != nil {
		return nil
	}
	data, _ := json.Marshal(report)
	return append([]byte("addr:"), data...)
}
