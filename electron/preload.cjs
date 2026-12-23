const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  isDesktopExe: true,
  getMachineIdSync: () => {
    try {
      return ipcRenderer.sendSync("get-machine-id-sync") || "";
    } catch {
      return "";
    }
  },
});
