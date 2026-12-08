//go:build linux

package main

import (
	"errors"
	"golang.org/x/sys/unix"
	"os"
)

func lockHistory(path string) (func(), error) {
	file, err := os.OpenFile(path, os.O_CREATE|os.O_RDWR, 0600)
	if err != nil {
		return nil, err
	}
	if err = unix.Flock(int(file.Fd()), unix.LOCK_EX|unix.LOCK_NB); err != nil {
		file.Close()
		return nil, err
	}
	return func() { _ = unix.Flock(int(file.Fd()), unix.LOCK_UN); _ = file.Close() }, nil
}

func authorizeHistoryClear() error {
	if os.Geteuid() != 0 {
		return errors.New("clearing history requires root")
	}
	return nil
}
