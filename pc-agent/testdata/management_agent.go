package main

import (
	"encoding/json"
	"fmt"
	"os"
	"strings"
)

// This test double records the Windows command line after the operating system
// parses it, then writes the same management result shape as the real agent.
func main() {
	if logPath := os.Getenv("SILENTPOWER_ARGUMENT_LOG"); logPath != "" {
		if err := os.WriteFile(logPath, []byte(strings.Join(os.Args[1:], "\n")), 0o600); err != nil {
			panic(err)
		}
	}

	output := ""
	for index, argument := range os.Args {
		if argument == "--management-output" && index+1 < len(os.Args) {
			output = os.Args[index+1]
			break
		}
	}
	if output == "" {
		fmt.Fprintln(os.Stderr, "missing --management-output argument")
		os.Exit(2)
	}

	result, err := json.Marshal(map[string]any{
		"name":           "Windows helper test",
		"serviceRunning": true,
		"relayEnabled":   true,
	})
	if err != nil {
		panic(err)
	}
	if err := os.WriteFile(output, result, 0o600); err != nil {
		panic(err)
	}
}
