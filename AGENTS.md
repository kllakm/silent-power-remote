<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Browser localStorage (`paired_pcs`) is the pairing source of truth; Android mirrors a validated snapshot in Keystore-encrypted, backup-disabled app-private storage solely for native tiles/widgets, so commands work without a WebView and no accounts or backend database are introduced.
- Release download URLs live only in `src/config/links.ts` so releases are updated in one place.
- Capacitor and html5-qrcode are loaded via dynamic import inside effects/handlers — they touch browser APIs and must not run during SSR.
- `pc-agent/` is a standalone CGO-free Go module with shared transport/pairing and build-tagged Windows/Linux systemd adapters; the web remote URL embedded in its QR code is set at build time with `-X main.webAppURL`.
- Status and signed commands try LAN (1.5s), then relay when permitted; native tiles/widgets mirror `relayEnabled`. Power requires a fresh QR `commandKey` with HMAC-SHA256, a 60s timestamp and durable nonces; legacy token commands are rejected, and the relay forwards v2 only to protocol-2 agents. The agent's outbound relay is independent of client preference.
- Every remote route uses `requireAndroidRemote` in `beforeLoad`: browsers redirect to the landing page without pairing parameters; the Capacitor APK retains the shared screens and local-first relay preference. Do not delete those routes from Android builds.
- `cloudflare-relay/` is a separate Worker project (own package.json/tsconfig), excluded from the app's tsconfig and eslint.
- `android/` is the Capacitor native shell; build its web assets with `ANDROID_BUILD=true npm run build` so `dist/client/index.html` is a static SPA shell, then run `npx cap sync android`. Normal Cloudflare builds remain SSR. The UDP plugin is vendored under `android/vendor/` because upstream's retired `jcenter()` configuration cannot build with current Gradle.
- Reset Pairing rotates the agent ID, relay token, command key and replay state; the relay room requires a new ID when its token changes.
- Wake-on-LAN binds an ephemeral IPv4 UDP socket before enabling broadcast and sending; the vendored plugin accepts omitted properties and IPv4-only interfaces so common Android networks work.
- Windows/Linux ship one offline Electron settings app for QR pairing, confirmed reset, relay toggle, status, updates and Donate; privileged actions go through the agent, and old pairing/reset shortcuts are removed.
- New relay identities use `sp2_` plus SHA-256 of the UTF-8 hex pairing token; verify this binding before first registration in a storage transaction, while accepting already-stored legacy credentials unchanged, to prevent ID-only room claiming without invalidating existing pairings.
- Keep agent identity generation in a platform-neutral Go file so its security and compatibility rules can be tested without Windows.
- Remote screens live at `/app` (list), `/app/pc/$id` and `/app/settings` as non-nested routes (`app_.*`); settings and last-seen times stay in localStorage (`remote_settings`, `pc_last_seen`) to keep the app account-free.
- The landing page `LiveDemo` phone mirrors the remote's PC detail screen; update it whenever that layout changes.
- Keep Android marketing mock-ups in a browser-safe, theme-isolated landing component matching native widget layouts and tile labels; never register native controls from the showcase.
- Android CI APKs are signed with the committed `android/app/silentpower-debug.keystore` — a fixed key lets new APKs install over old ones (random runner debug keys broke updates).
- Wake-on-LAN sends to 255.255.255.255 and the PC's /24 subnet broadcast, succeeding if any send works — global broadcast alone is unreliable on some Android networks.

- Scope remote touch sizing to `.remote-app`, with `.remote-menu` / `.remote-dialog` on Radix portals, so Android and web share accessible controls without changing the landing page.
- Every remote AppBar resolves one destination for its chevron and native Back: swipe settings returns to Settings, PC history to its PC, other secondary screens to the list; the list exits Android at its root. This keeps visible and system navigation consistent.
- Apply remote Dark/Light/System tokens after hydration at the document root for portals; reset to dark on marketing pages so appearance preferences never restyle the landing page.
- Android-only route transitions use TanStack view transitions with a reduced-motion-aware fallback; browser navigation stays unanimated.
- Native controls share four TileService slots and two RemoteViews widget providers; pass only assignment references in intents, re-read pairing/settings before commands, and use a non-exported native activity for confirmation/status rather than background activity trampolines.
- Widget pinning configures a saved, expiring draft before the system prompt and finalizes it through an explicit nonce-bound callback; launchers do not automatically run configuration for requestPinAppWidget.
- Native tile/widget dialogs follow the phone's system light/dark mode (they appear outside the app); widget setup instead mirrors the in-app dialog styling and theme so its pickers stay legible.
- Remote screens scale rem to 17px via `html:has(.remote-app)` for readability on dense phones; the landing page keeps 16px.
- Android startup draws a native in-app splash overlay matching the system splash layout (power mark on a 160dp tile) until the WebView loads, because some OEM skins show only the splash background colour.

- Release workflows build only from published GitHub releases (plus manual dispatch and main-branch CI), never from tag pushes, so one release starts exactly one run per platform; they check out the release tag explicitly so all platform assets match it. Linux ships an x86-64 tarball with an embedded systemd unit and root-only pairing; its installer owns active UFW/firewalld connected-subnet rules with a `--no-firewall` opt-out. Missing OS fields remain Windows for existing pairings.
- The Android update banner compares the installed APK version with GitHub's latest release tag (versionName comes from the tag), dismissing per version; the web remote never shows it.

- Share swipe reveal icons, labels and semantic colours through `SwipePreview.tsx` for actual rows and settings previews; the picker edits a draft until Done so dismissing it preserves the saved choice.
- BottomNav provides PCs and Settings on main remote screens; keep content above its safe-area inset and retain native Back independently.
