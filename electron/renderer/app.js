const $ = (id) => document.getElementById(id);
const controls = ["refresh", "relay", "pair", "reset", "copy", "history", "history-refresh", "history-clear", "confirm-clear-history-button"];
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
  if ($("history-dialog").open) renderHistory(status);
  $("pc-name").textContent = status.name || "PC settings";
  $("pc-address").textContent = status.ip ? `${status.ip}:${status.port}` : "Local address unavailable";
  $("service-status").textContent = status.serviceRunning ? "Running" : "Stopped";
  $("service-dot").classList.toggle("online", status.serviceRunning);
  $("service-pill-text").textContent = status.serviceRunning ? "Service running" : "Service stopped";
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
  const label = name === "history" ? "Loading local event history…" : name === "clear-history" ? "Clearing local event history…" : name === "pair" ? "Preparing your pairing QR…" : name === "reset" ? "Resetting pairing…" : name === "relay" ? "Updating remote access…" : "Checking the service…";
  setBusy(true, label);
  try {
    const result = await window.silentPower.action(name, value);
    render(result);
    message(name === "history" ? "Local event history refreshed." : name === "clear-history" ? "Local event history cleared." : name === "pair" || name === "reset" ? "Scan the QR with each phone or browser you want to pair." : name === "relay" ? (result.relayEnabled ? "Remote access is on." : "Remote access is off. Local control still works.") : "Service status is up to date.");
  } catch (error) {
    $("relay").checked = relayEnabled;
    const detail = error instanceof Error ? error.message : "The service action failed.";
    message(detail, true);
    if ($("history-dialog").open) $("history-note").textContent = detail;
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


function renderHistory(status) {
  const list = $("history-events");
  list.replaceChildren();
  const events = Array.isArray(status.events) ? status.events.slice(0, 100) : [];
  $("history-note").textContent = status.historyUnavailable ? "Local history is currently unavailable. Power controls are unaffected."
    : !Array.isArray(status.events) ? "Event history requires an updated PC agent."
    : events.length ? "Newest events first. Times are shown in your local time zone." : "No recent events on this PC.";
  $("history-clear").hidden = !Array.isArray(status.events);
  events.reverse().forEach((event) => {
    const item = document.createElement("li");
    const action = ["shutdown", "restart", "sleep", "lock"].includes(event.action) ? event.action : "Local setting";
    const source = event.source === "relay" ? "Relay" : event.source === "lan" ? "LAN" : "Local";
    const time = document.createElement("time");
    const date = new Date(event.timestamp);
    time.textContent = Number.isNaN(date.getTime()) ? "Time unavailable" : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    if (!Number.isNaN(date.getTime())) time.dateTime = date.toISOString();
    const title = document.createElement("strong");
    title.textContent = action === "Local setting" ? action : action[0].toUpperCase() + action.slice(1);
    const via = document.createElement("small");
    via.textContent = `via ${source}`;
    title.append(" ", via);
    const outcome = document.createElement("span");
    outcome.className = "outcome";
    outcome.textContent = event.outcome || "Event";
    const description = document.createElement("p");
    description.textContent = event.message || "";
    item.append(time, title, outcome, description);
    list.append(item);
  });
}

$("history").addEventListener("click", () => {
  $("history-dialog").showModal();
  $("history-note").textContent = "Loading local event history…";
  $("history-events").replaceChildren();
  action("history");
});
$("history-refresh").addEventListener("click", () => action("history"));
$("history-close").addEventListener("click", () => $("history-dialog").close());
$("history-clear").addEventListener("click", () => $("confirm-clear-history").showModal());
$("confirm-clear-history-button").addEventListener("click", (event) => {
  event.preventDefault();
  $("confirm-clear-history").close();
  action("clear-history");
});
