const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("silentPower", {
  action: (action, relayEnabled) => ipcRenderer.invoke("silentpower:action", action, relayEnabled),
  checkUpdates: () => ipcRenderer.invoke("silentpower:updates"),
  initialAction: process.argv.includes("--pair") ? "pair" : process.argv.includes("--reset") ? "reset" : "status",
  open: (page) => ipcRenderer.invoke("silentpower:open", page),
  onOpen: (callback) => ipcRenderer.on("silentpower:open", (_event, action) => callback(action)),
});
