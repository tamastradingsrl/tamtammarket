import { contextBridge, ipcRenderer } from "electron";

// Expune bridge API catre renderer (POS web app)
contextBridge.exposeInMainWorld("tamtamBridge", {
  status: () => ipcRenderer.invoke("bridge:status"),

  product: {
    barcode: (code: string) => ipcRenderer.invoke("product:barcode", code),
    search: (query: string) => ipcRenderer.invoke("product:search", query),
  },

  receipt: {
    print: (data: unknown) => ipcRenderer.invoke("receipt:print", data),
    sync: (payload: unknown) => ipcRenderer.invoke("receipt:sync", payload),
  },

  printer: {
    configure: (type: string, config: unknown) => ipcRenderer.invoke("printer:configure", type, config),
    xReport: () => ipcRenderer.invoke("printer:x-report"),
    zReport: () => ipcRenderer.invoke("printer:z-report"),
  },

  drawer: {
    open: () => ipcRenderer.invoke("drawer:open"),
  },

  config: {
    get: (key: string) => ipcRenderer.invoke("config:get", key),
    set: (key: string, value: string) => ipcRenderer.invoke("config:set", key, value),
  },

  on: (channel: string, cb: (...args: unknown[]) => void) => {
    ipcRenderer.on(channel, (_e, ...args) => cb(...args));
  },
  off: (channel: string, cb: (...args: unknown[]) => void) => {
    ipcRenderer.removeListener(channel, cb as any);
  },
});
