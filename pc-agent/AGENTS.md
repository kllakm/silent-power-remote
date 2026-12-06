# PC agent rules

- Replay persistence failure tests use a temporary file blocking the parent directory, not OS-specific paths or permission bits, so they work on Windows and privileged Linux runners.
- Firewall manifest writes create the parent of the configured state path, so tests stay isolated and production keeps its protected system directory.
- Config persistence tests inject `saveConfig` and `primaryInterface` instead of relying on permission bits, so a blocked write is verified the same way on Windows and privileged Linux runners.
- An address-only config refresh is best effort: a signed-in user who can read but not write the service config must still get status and pairing, while a new pairing identity must fail if it cannot be saved.- Windows status checks run unelevated, so open the service manager and service with read-only access (SC_MANAGER_CONNECT, SERVICE_QUERY_STATUS); full-access handles are denied and misreport a running service.
