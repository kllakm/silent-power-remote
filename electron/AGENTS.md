# Desktop settings app
- Stage the trusted bundled PowerShell helper into the per-action temporary directory before invoking it; external PowerShell cannot read Electron ASAR paths. Clean the directory after every action.
- Use a landscape, two-column settings/pairing layout and a landscape default window on both desktop platforms; the remote phone layout is separate.
- Keep desktop renderer colors in semantic CSS custom properties in renderer/styles.css; this standalone offline renderer does not load the web app stylesheet.
- Pass the release tag version to Electron packager on both PC workflows so desktop metadata matches the installer and APK release.
- Keep a nonempty author in package.json; Windows version-resource generation requires this metadata when setting the app version.
