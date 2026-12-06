# PC agent rules

- Replay persistence failure tests use a temporary file blocking the parent directory, not OS-specific paths or permission bits, so they work on Windows and privileged Linux runners.
- Firewall manifest writes create the parent of the configured state path, so tests stay isolated and production keeps its protected system directory.