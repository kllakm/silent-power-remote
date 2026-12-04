package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestAgentAPI(t *testing.T) {
	cfg := &Config{ID: "sp2_test", Token: "test-secret", Name: "Linux desktop", MAC: "01:02:03:04:05:06"}
	calls := 0
	handler := apiHandler(cfg, func(action string) error { calls++; return nil })
	for _, tc := range []struct {
		method, path, token string
		status              int
	}{
		{"POST", "/power?action=shutdown", "", 401},
		{"POST", "/power?action=shutdown", "wrong", 401},
		{"GET", "/power?action=shutdown", "test-secret", 405},
		{"POST", "/power?action=shell", "test-secret", 400},
	} {
		r := httptest.NewRequest(tc.method, tc.path, nil)
		r.Header.Set("Authorization", "Bearer "+tc.token)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != tc.status {
			t.Fatalf("%s: got %d, want %d", tc.path, w.Code, tc.status)
		}
	}
	if calls != 0 {
		t.Fatal("rejected requests must never execute")
	}
	for _, action := range []string{"shutdown", "restart", "sleep", "lock"} {
		r := httptest.NewRequest("POST", "/power?action="+action, nil)
		r.Header.Set("Authorization", "Bearer test-secret")
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != 200 {
			t.Fatalf("%s failed: %d", action, w.Code)
		}
	}
	if calls != 4 {
		t.Fatalf("expected four commands, got %d", calls)
	}
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, httptest.NewRequest("GET", "/ping", nil))
	var ping map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &ping); err != nil {
		t.Fatal(err)
	}
	if w.Code != 200 || ping["id"] != "sp2_test" || ping["ok"] != true {
		t.Fatal("ping protocol changed")
	}
	w = httptest.NewRecorder()
	handler.ServeHTTP(w, httptest.NewRequest("OPTIONS", "/power", nil))
	if w.Code != http.StatusNoContent || w.Header().Get("Access-Control-Allow-Private-Network") != "true" {
		t.Fatal("LAN preflight must remain supported")
	}
}
