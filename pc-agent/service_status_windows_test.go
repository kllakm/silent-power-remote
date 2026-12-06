//go:build windows

package main

import (
	"testing"

	"golang.org/x/sys/windows"
)

// The settings app reads status without elevation; any write or control
// right would be denied to a normal user and report a running service as stopped.
func TestServiceStatusRequestsReadOnlyAccess(t *testing.T) {
	if statusManagerAccess != windows.SC_MANAGER_CONNECT {
		t.Fatalf("service manager access %#x is not connect-only", statusManagerAccess)
	}
	if statusServiceAccess != windows.SERVICE_QUERY_STATUS {
		t.Fatalf("service access %#x is not query-status-only", statusServiceAccess)
	}
}
