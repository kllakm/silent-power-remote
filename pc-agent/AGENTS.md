# PC agent rules

- Replay persistence failure tests use a temporary file blocking the parent directory, not OS-specific paths or permission bits, so they work on Windows and privileged Linux runners.
- Firewall manifest writes create the parent of the configured state path, so tests stay isolated and production keeps its protected system directory.
- Config persistence tests inject `saveConfig` and `primaryInterface` instead of relying on permission bits, so a blocked write is verified the same way on Windows and privileged Linux runners.
- An address-only config refresh is best effort: a signed-in user who can read but not write the service config must still get status and pairing, while a new pairing identity must fail if it cannot be saved.- Windows status checks run unelevated, so open the service manager and service with read-only access (SC_MANAGER_CONNECT, SERVICE_QUERY_STATUS); full-access handles are denied and misreport a running service.
- Each relay heartbeat also sends `addr:` with the current LAN IP/port HMAC-signed by the command key (`SilentPower-address-v1`); clients adopt it only after a failed local attempt and a valid, recent signature, so the relay can never redirect phones.
- Local UDP discovery shares the configured agent port and returns `SilentPower-discovery-v1` signatures bound to a fresh request nonce. Android tries the saved address, discovery, then the new local address before relay; browsers cannot use this path.
