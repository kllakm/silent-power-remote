# Play Store assets

`play-store/01..08-*.png`: eight 1080×1920 captioned images for Google Play, in upload order. `raw-*.png`: uncaptained source captures; do not upload these alongside the captioned set.

1. `01-all-your-pcs.png` — current PC list and header
2. `02-swipe.png` — swipe quick action at its activation threshold
3. `03-controls.png` — Android power controls and local-network labels
4. `04-details.png` — technical details and copy controls
5. `05-settings.png` — appearance, local-only connection and confirmation settings
6. `06-light-theme.png` — PC controls in Light mode (Dark and System are also available)
7. `07-widgets.png` — illustrative single-action and all-controls widgets
8. `08-quick-settings.png` — illustrative four-tile Quick Settings panel

The first six images capture the current app UI with fictitious paired PCs and a simulated Android bridge. No real PC commands are sent. The last two reuse the landing page's native-layout mock-ups and carry an illustration disclaimer; actual Android tile/widget presentation varies by phone and launcher. Replace these with real-device captures when available.

Regenerate with `python3 store-assets/generate-screenshots.py` while the dev server runs on :8080. The script refreshes the existing filenames and adds the three new features; no release/version numbers change.
