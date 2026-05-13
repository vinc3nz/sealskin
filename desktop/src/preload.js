const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronDesktop", {
  createSessionWindow: (payload) => ipcRenderer.invoke("desktop:create-session-window", payload),
  focusWindow: (windowId) => ipcRenderer.invoke("desktop:focus-window", windowId),
  closeWindow: (windowId) => ipcRenderer.invoke("desktop:close-window", windowId)
});
