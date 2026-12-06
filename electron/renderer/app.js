const $ = (id) => document.getElementById(id);
const controls = ["refresh", "relay", "pair", "reset", "copy"];
let pairingLink = "";
let relayEnabled = true;
let busy = false;

function message(text, error = false) {
  $("message").textContent = text;
  $("message").classList.toggle("error", error);
}

function setBusy(value, text = "") {
  busy = value;
  for (const id of controls) $(id).disabled = value;
  if (text) message(text);
}

function render(status) {
  $("pc-name").textContent = status.name || "PC settings";
  $("pc-address").textContent = status.ip ? `${status.ip}:${status.port}` : "Local address unavailable";
  $("service-status").textContent = status.serviceRunning ? "Running" : "Stopped";
  $("service-dot").classList.toggle("online", status.serviceRunning);
  relayEnabled = status.relayEnabled;
  $("relay").checked = relayEnabled;
  $("relay-status").textContent = relayEnabled ? "Enabled" : "Local only";
  if (status.qrPng && status.pairingUrl) {
    pairingLink = status.pairingUrl;
    $("qr").src = `data:image/png;base64,${status.qrPng}`;
    $("pairing").hidden = false;
    $("pairing-placeholder").hidden = true;
    $("pair").hidden = true;
  }
}

async function action(name, value) {
  if (busy) return;
  const label = name === "pair" ? "Preparing your pairing QR…" : name === "reset" ? "Resetting pairing…" : name === "relay" ? "Updating remote access…" : "Checking the service…";
  setBusy(true, label);
  try {
    const result = await window.silentPower.action(name, value);
    render(result);
    message(name === "pair" || name === "reset" ? "Scan the QR with each phone or browser you want to pair." : name === "relay" ? (result.relayEnabled ? "Remote access is on." : "Remote access is off. Local control still works.") : "Service status is up to date.");
  } catch (error) {
    $("relay").checked = relayEnabled;
    message(error instanceof Error ? error.message : "The service action failed.", true);
  } finally {
    setBusy(false);
  }
}

$("refresh").addEventListener("click", () => action("status"));
$("pair").addEventListener("click", () => action("pair"));
$("relay").addEventListener("change", (event) => action("relay", event.currentTarget.checked));
$("reset").addEventListener("click", () => $("confirm-reset").showModal());
$("confirm-reset-button").addEventListener("click", (event) => {
  event.preventDefault();
  $("confirm-reset").close();
  $("pairing").hidden = true;
  $("pairing-placeholder").hidden = false;
  $("pair").hidden = false;
  action("reset");
});
$("donate").addEventListener("click", () => window.silentPower.open("donate"));
$("download-update").addEventListener("click", () => window.silentPower.open("download-update"));
$("dismiss-update").addEventListener("click", () => { $("update-banner").hidden = true; });
async function checkUpdates() {
  try {
    const result = await window.silentPower.checkUpdates();
    $("app-version").textContent = `SilentPower ${result.installedVersion} · Kumalabs`;
    if (result.update) {
      $("update-title").textContent = `SilentPower ${result.update.version} is available`;
      $("update-banner").hidden = false;
    }
  } catch {
    // A failed update check does not interfere with pairing or service status.
  }
}
checkUpdates();
$("copy").addEventListener("click", async () => {
  if (!pairingLink) return;
  await navigator.clipboard.writeText(pairingLink);
  message("Pairing link copied. Keep it private.");
});
window.silentPower.onOpen?.((name) => name === "reset" ? $("confirm-reset").showModal() : action(name));

if (window.silentPower.initialAction === "pair") action("pair");
else if (window.silentPower.initialAction === "reset") { action("status").finally(() => $("confirm-reset").showModal()); }
else action("status");
