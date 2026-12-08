package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestHistoryBoundedPersistenceAndClear(t *testing.T) {
	dir := t.TempDir()
	for i := 0; i < 125; i++ {
		event := historyEvent{Timestamp: time.Unix(int64(i), 0).UTC(), Action: "sleep", Source: "lan", Outcome: "accepted", Message: fmt.Sprint(i)}
		if err := updateHistory(dir, &event); err != nil {
			t.Fatal(err)
		}
	}
	events, err := readHistory(dir)
	if err != nil || len(events) != 100 || events[0].Message != "25" || events[99].Message != "124" {
		t.Fatalf("bounded history: %v %v", events, err)
	}
	if err = updateHistory(dir, nil); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(filepath.Join(dir, "history.json"))
	if err != nil || string(data) != "[]" {
		t.Fatalf("clear: %s %v", data, err)
	}
}

func TestHistoryClearHidesAlreadyQueuedEvents(t *testing.T) {
	dir := t.TempDir()
	old := historyEvent{Timestamp: time.Now().Add(-time.Minute).UTC(), Action: "sleep", Source: "lan", Outcome: "accepted", Message: "queued before clear"}
	if err := updateHistory(dir, &old); err != nil {
		t.Fatal(err)
	}
	if err := updateHistory(dir, nil); err != nil {
		t.Fatal(err)
	}
	// Simulate a service worker that was queued before Clear but writes after it.
	if err := updateHistory(dir, &old); err != nil {
		t.Fatal(err)
	}
	events, err := readHistory(dir)
	if err != nil || len(events) != 0 {
		t.Fatalf("cleared event reappeared: %v %v", events, err)
	}
	newer := historyEvent{Timestamp: time.Now().Add(time.Second).UTC(), Action: "lock", Source: "relay", Outcome: "accepted", Message: "after clear"}
	if err := updateHistory(dir, &newer); err != nil {
		t.Fatal(err)
	}
	events, err = readHistory(dir)
	if err != nil || len(events) != 1 || events[0].Message != "after clear" {
		t.Fatalf("new event missing after clear: %v %v", events, err)
	}
}

func TestHistoryLockExcludesOtherWriters(t *testing.T) {
	dir := t.TempDir()
	unlock, err := lockHistory(filepath.Join(dir, "history.lock"))
	if err != nil {
		t.Fatal(err)
	}
	if err := updateHistory(dir, &historyEvent{}); err == nil {
		t.Fatal("concurrent writer acquired held lock")
	}
	unlock()
	if err := updateHistory(dir, &historyEvent{}); err != nil {
		t.Fatal(err)
	}
}

func TestHistoryFailurePortable(t *testing.T) {
	blocker := filepath.Join(t.TempDir(), "file")
	if err := os.WriteFile(blocker, []byte("blocked"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := updateHistory(filepath.Join(blocker, "history"), &historyEvent{}); err == nil {
		t.Fatal("expected failure")
	}
}

func TestPowerHistoryTruthfulOutcomes(t *testing.T) {
	for _, action := range []string{"shutdown", "restart", "sleep", "lock"} {
		for _, fail := range []bool{false, true} {
			t.Run(fmt.Sprintf("%s/fail=%v", action, fail), func(t *testing.T) {
				events := []historyEvent{}
				var delayed func()
				calls := 0
				operation := func() error {
					calls++
					if fail {
						return errors.New("secret should not enter history")
					}
					return nil
				}
				p := powerActions{power: func(string) error { return operation() }, lock: operation, later: func(f func()) { delayed = f }, record: func(e historyEvent) { events = append(events, e) }, now: func() time.Time { return time.Unix(42, 0) }}
				err := p.execute(action, "relay")
				if action == "lock" && fail {
					if err == nil || len(events) != 1 || events[0].Outcome != "rejected" {
						t.Fatalf("lock rejection: %v %v", events, err)
					}
				} else {
					if err != nil || len(events) != 1 || events[0].Outcome != "accepted" || !strings.Contains(events[0].Message, "Completion is not confirmed") {
						t.Fatalf("acceptance: %v %v", events, err)
					}
				}
				if delayed != nil {
					if calls != 0 {
						t.Fatal("power ran before delay")
					}
					delayed()
				}
				if action != "lock" && fail && (len(events) != 2 || events[1].Outcome != "failed") {
					t.Fatalf("missing start failure: %v", events)
				}
				if calls != 1 {
					t.Fatalf("calls=%d", calls)
				}
				for _, event := range events {
					if event.Source != "relay" || event.Action != action || event.Timestamp.Unix() != 42 || strings.Contains(event.Message, "secret") {
						t.Fatalf("unsafe event: %v", event)
					}
				}
			})
		}
	}
}

func TestSignedHistorySourceAndDuplicate(t *testing.T) {
	cfg := &Config{ID: "test-pc", CommandKey: strings.Repeat("ab", 32)}
	v, err := newCommandVerifier(cfg, func(string) error { t.Fatal("unexpected legacy execution"); return nil }, "")
	if err != nil {
		t.Fatal(err)
	}
	now := time.Unix(1700000000, 0)
	v.now = func() time.Time { return now }
	calls := 0
	v.executeFrom = func(action, source string) error {
		calls++
		if source != "lan:192.0.2.1" || action != "sleep" {
			t.Fatalf("source/action %s %s", source, action)
		}
		return nil
	}
	command, err := signCommand(cfg, "sleep", now.Unix(), "AAAAAAAAAAAAAAAAAAAAAA")
	if err != nil {
		t.Fatal(err)
	}
	data, _ := json.Marshal(command)
	if _, err = v.verifyAndExecuteFrom(data, "lan:192.0.2.1"); err != nil {
		t.Fatal(err)
	}
	if duplicate, err := v.verifyAndExecuteFrom(data, "relay"); err != nil || !duplicate {
		t.Fatalf("duplicate %v %v", duplicate, err)
	}
	command.Sig = strings.Repeat("x", 43)
	data, _ = json.Marshal(command)
	if _, err = v.verifyAndExecuteFrom(data, "relay"); err == nil {
		t.Fatal("invalid signature accepted")
	}
	if calls != 1 {
		t.Fatalf("execution calls=%d", calls)
	}
}
