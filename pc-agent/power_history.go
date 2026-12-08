package main

import "time"

// The injected functions keep tests deterministic and never invoke OS power APIs.
type powerActions struct {
	power  func(string) error
	lock   func() error
	later  func(func())
	record func(historyEvent)
	now    func() time.Time
}

func (p powerActions) execute(action, source string) error {
	if source != "relay" {
		source = "lan"
	}
	record := func(outcome, message string) {
		p.record(historyEvent{Timestamp: p.now().UTC(), Action: action, Source: source, Outcome: outcome, Message: message})
	}
	if action == "lock" {
		if err := p.lock(); err != nil {
			record("rejected", "Lock request rejected: unable to start session lock.")
			return err
		}
		record("accepted", "Lock request accepted. Completion is not confirmed.")
		return nil
	}
	record("accepted", "Power request accepted. Completion is not confirmed.")
	p.later(func() {
		if err := p.power(action); err != nil {
			record("failed", "Failed to start the requested power action.")
			if elog != nil {
				_ = elog.Error(2, action+": failed to start power action")
			}
		}
	})
	return nil
}

func executeActionFrom(action, source string) error {
	return (powerActions{power: doPower, lock: lockSession,
		later:  func(f func()) { go func() { time.Sleep(500 * time.Millisecond); f() }() },
		record: queueHistory, now: time.Now,
	}).execute(action, source)
}

func newPowerVerifier(cfg *Config, replayPath string) (*commandVerifier, error) {
	verifier, err := newCommandVerifier(cfg, executeAction, replayPath)
	if err == nil {
		verifier.executeFrom = executeActionFrom
	}
	return verifier, err
}
