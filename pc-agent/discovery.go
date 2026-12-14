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
	"time"
)

// Discovery uses the same UDP port as the configured HTTP port. A request names
// only the public PC ID; the response is signed with the pairing command key.
type discoveryRequest struct {
	Version int    `json:"v"`
	ID      string `json:"id"`
	Nonce   string `json:"nonce"`
}

type discoveryReport struct {
	Version int    `json:"v"`
	IP      string `json:"ip"`
	Port    int    `json:"port"`
	Unix    int64  `json:"ts"`
	Nonce   string `json:"nonce"`
	Sig     string `json:"sig"`
}

func discoverySigningBytes(deviceID, ip string, port int, unix int64, nonce string) []byte {
	return []byte(fmt.Sprintf("SilentPower-discovery-v1\n%s\n%s\n%d\n%d\n%s", deviceID, ip, port, unix, nonce))
}

// A UDP route lookup chooses the interface that would answer this phone. It does
// not send a packet, and avoids reporting an unrelated VPN or virtual adapter.
var routedDiscoveryIP = func(remote *net.UDPAddr) string {
	conn, err := net.DialUDP("udp4", nil, remote)
	if err != nil {
		return ""
	}
	defer conn.Close()
	local, ok := conn.LocalAddr().(*net.UDPAddr)
	if !ok || local.IP.To4() == nil {
		return ""
	}
	return local.IP.To4().String()
}

func discoveryIP(cfg *Config, remote *net.UDPAddr) string {
	if ip := routedDiscoveryIP(remote); net.ParseIP(ip).To4() != nil {
		return ip
	}
	if ip, _ := primaryInterface(); net.ParseIP(ip).To4() != nil {
		return ip
	}
	return cfg.IP
}

func discoveryReply(cfg *Config, data []byte, remote *net.UDPAddr, unix int64) ([]byte, error) {
	var request discoveryRequest
	if err := json.Unmarshal(data, &request); err != nil {
		return nil, errors.New("invalid discovery request")
	}
	nonce, err := base64.RawURLEncoding.DecodeString(request.Nonce)
	if request.Version != 1 || request.ID != cfg.ID || err != nil || len(nonce) != 16 {
		return nil, errors.New("discovery request does not match this PC")
	}
	if !validCommandKey(cfg.CommandKey) || cfg.Port < 1 || cfg.Port > 65535 {
		return nil, errors.New("discovery is unavailable for this pairing")
	}
	ip := discoveryIP(cfg, remote)
	if net.ParseIP(ip).To4() == nil {
		return nil, errors.New("no local IPv4 address")
	}
	key, _ := hex.DecodeString(cfg.CommandKey)
	mac := hmac.New(sha256.New, key)
	_, _ = mac.Write(discoverySigningBytes(cfg.ID, ip, cfg.Port, unix, request.Nonce))
	report := discoveryReport{Version: 1, IP: ip, Port: cfg.Port, Unix: unix, Nonce: request.Nonce, Sig: base64.RawURLEncoding.EncodeToString(mac.Sum(nil))}
	return json.Marshal(report)
}

func serveDiscovery(cfg *Config, stop <-chan struct{}) error {
	conn, err := net.ListenUDP("udp4", &net.UDPAddr{IP: net.IPv4zero, Port: cfg.Port})
	if err != nil {
		return err
	}
	defer conn.Close()
	if stop != nil {
		go func() { <-stop; _ = conn.Close() }()
	}
	buffer := make([]byte, 512)
	for {
		n, remote, err := conn.ReadFromUDP(buffer)
		if err != nil {
			if errors.Is(err, net.ErrClosed) {
				return nil
			}
			return err
		}
		reply, err := discoveryReply(cfg, buffer[:n], remote, time.Now().Unix())
		if err != nil {
			continue
		}
		if _, err = conn.WriteToUDP(reply, remote); err != nil && !errors.Is(err, net.ErrClosed) {
			return err
		}
	}
}
