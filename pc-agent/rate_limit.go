package main

import (
	"errors"
	"sync"
	"time"
)

const (
	lanCommandLimit   = 12
	relayCommandLimit = 30
	commandWindow     = time.Minute
	maxCommandSources = 256
)

var errRateLimited = errors.New("too many commands; wait a moment and try again")

type commandWindowState struct {
	started time.Time
	count   int
}

type commandLimiter struct {
	mu       sync.Mutex
	sources  map[string]commandWindowState
	relay    commandWindowState
	relaySet bool
}

func newCommandLimiter() *commandLimiter {
	return &commandLimiter{sources: make(map[string]commandWindowState)}
}

func (l *commandLimiter) allow(source string, now time.Time, limit int) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if source == "relay" {
		if !l.relaySet || now.Sub(l.relay.started) >= commandWindow {
			l.relay = commandWindowState{started: now, count: 1}
			l.relaySet = true
			return true
		}
		if l.relay.count >= limit {
			return false
		}
		l.relay.count++
		return true
	}
	for key, state := range l.sources {
		if now.Sub(state.started) >= commandWindow {
			delete(l.sources, key)
		}
	}
	state, exists := l.sources[source]
	if exists && now.Sub(state.started) < commandWindow {
		if state.count >= limit {
			return false
		}
		state.count++
		l.sources[source] = state
		return true
	}
	if len(l.sources) >= maxCommandSources {
		return false
	}
	l.sources[source] = commandWindowState{started: now, count: 1}
	return true
}
