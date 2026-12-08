package main

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"sync"
	"time"
)

const historyLimit = 100

type historyEvent struct {
	Timestamp time.Time `json:"timestamp"`
	Action    string    `json:"action,omitempty"`
	Source    string    `json:"source"`
	Outcome   string    `json:"outcome"`
	Message   string    `json:"message"`
}

// A separate lock file survives atomic replacement of history.json. Every
// writer, including elevated management processes, uses this same lock.
func updateHistory(directory string, event *historyEvent) error {
	if err := os.MkdirAll(directory, 0700); err != nil {
		return err
	}
	unlock, err := lockHistory(filepath.Join(directory, "history.lock"))
	if err != nil {
		return err
	}
	defer unlock()
	if event == nil {
		// A queued write may still be waiting for this lock. Its earlier timestamp
		// must not make an event reappear after the user clears history.
		marker := []byte(time.Now().UTC().Format(time.RFC3339Nano))
		if err := os.WriteFile(filepath.Join(directory, "history.cleared"), marker, 0o600); err != nil {
			return err
		}
	}
	events := []historyEvent{}
	if event != nil {
		events, err = readHistory(directory)
		if err != nil {
			return err
		}
		events = append(events, *event)
		if len(events) > historyLimit {
			events = events[len(events)-historyLimit:]
		}
	}
	data, err := json.Marshal(events)
	if err != nil {
		return err
	}
	file, err := os.CreateTemp(directory, ".history-*")
	if err != nil {
		return err
	}
	name := file.Name()
	defer os.Remove(name)
	if _, err = file.Write(data); err != nil {
		file.Close()
		return err
	}
	if err = file.Sync(); err != nil {
		file.Close()
		return err
	}
	if err = file.Close(); err != nil {
		return err
	}
	return os.Rename(name, filepath.Join(directory, "history.json"))
}

func readHistory(directory string) ([]historyEvent, error) {
	events := []historyEvent{}
	data, err := os.ReadFile(filepath.Join(directory, "history.json"))
	if errors.Is(err, os.ErrNotExist) {
		return events, nil
	}
	if err != nil {
		return events, err
	}
	if err = json.Unmarshal(data, &events); err != nil {
		return []historyEvent{}, err
	}
	if events == nil {
		events = []historyEvent{}
	}
	marker, markerErr := os.ReadFile(filepath.Join(directory, "history.cleared"))
	if markerErr != nil && !errors.Is(markerErr, os.ErrNotExist) {
		return []historyEvent{}, markerErr
	}
	if markerErr == nil {
		clearedAt, parseErr := time.Parse(time.RFC3339Nano, string(marker))
		if parseErr != nil {
			return []historyEvent{}, parseErr
		}
		visible := events[:0]
		for _, event := range events {
			if event.Timestamp.After(clearedAt) {
				visible = append(visible, event)
			}
		}
		events = visible
	}
	if len(events) > historyLimit {
		events = events[len(events)-historyLimit:]
	}
	return events, nil
}

type historyWrite struct {
	directory string
	event     historyEvent
}

var historyQueue = make(chan historyWrite, historyLimit)
var historyWorker sync.Once

// No history I/O or lock acquisition runs on a power-command goroutine.
// A full queue or a persistence error drops history, never a power request.
func queueHistory(event historyEvent) {
	historyWorker.Do(func() {
		go func() {
			for write := range historyQueue {
				_ = updateHistory(write.directory, &write.event)
			}
		}()
	})
	select {
	case historyQueue <- historyWrite{configDir, event}:
	default:
	}
}

func recordLocalEvent(outcome, message string) {
	// Management operations are not power commands. A failed history write must
	// still not change their successful result.
	_ = updateHistory(configDir, &historyEvent{Timestamp: time.Now().UTC(), Source: "local", Outcome: outcome, Message: message})
}

func clearHistory() error {
	if err := authorizeHistoryClear(); err != nil {
		return err
	}
	if err := updateHistory(configDir, nil); err != nil {
		return err
	}
	return writeManagementOutput(false)
}
