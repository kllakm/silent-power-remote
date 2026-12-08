# Recent activity and PC event history

## What you will get

- A **View event history** button on each paired PC screen in the Android app and web remote.
- A dedicated history screen showing newest events first, with PC name, action, precise time, transport where known, and a **Clear history** confirmation.
- Honest remote entries such as **Sleep request accepted**, **Wake signal sent**, **PC became reachable**, **Startup not confirmed**, and **Request not accepted**. Reachability never gets described as a completed boot, unlock, sleep or shutdown.
- Android Quick Settings tile and widget outcomes appear in the same phone history, so native controls are not missing from the list.
- A separate **Event history** view in the Windows/Linux settings app. It records commands the PC service accepted or failed to start, plus local relay and pairing changes where those outcomes are known.
- Both histories remain on their own device, are capped to a small recent list, and have their own Clear option. They do not synchronise and do not require accounts or a database.

## Technical approach

- Add a validated activity model and browser storage, with an Android-native store for tile/widget events and a Capacitor bridge for reading and clearing them.
- Record remote command results only after the PC/relay response, and Wake reachability only after an actual status probe succeeds.
- Add bounded, service-owned JSON history storage to the Go agent, with concurrent-write protection and best-effort event persistence so history failure never blocks a power command.
- Add read and clear management actions to the agent and Electron settings app. Viewing remains free of extra Windows elevation; clearing protected PC history uses the existing privileged action path.
- Preserve existing pairing, commands, controls and layouts. Add regression tests for accepted versus confirmed wording, storage limits, clearing, native outcomes, agent command results, and desktop action permissions.
- Verify the running remote flows and desktop renderer, then run the web tests, Go tests and available Android/desktop checks.

## Verification limits

Real Windows/Linux service events and physical Android tile/widget behaviour still need a release build on hardware; local tests will cover the logic and packaged interfaces available here.
