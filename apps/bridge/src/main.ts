import { app, BrowserWindow, Tray, Menu, nativeImage } from "electron";
import { join } from "path";
import { startSync, stopSync } from "./sync/sync";
import { registerIpcHandlers } from "./ipc/handlers";
import { getDb } from "./db/local";

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 400,
    height: 300,
    resizable: false,
    title: "TamTamMarket Bridge",
    webPreferences: {
      preload: join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
    // In productie, bridge-ul ruleaza minimizat in tray
    show: process.env.NODE_ENV === "development",
  });

  if (process.env.NODE_ENV === "development") {
    mainWindow.loadURL("http://localhost:5173");
    mainWindow.webContents.openDevTools({ mode: "detach" });
  } else {
    mainWindow.loadFile(join(__dirname, "../renderer/index.html"));
  }
}

function createTray() {
  const icon = nativeImage.createEmpty();
  tray = new Tray(icon);

  const contextMenu = Menu.buildFromTemplate([
    { label: "TamTamMarket Bridge", enabled: false },
    { type: "separator" },
    { label: "Deschide POS", click: () => { mainWindow?.show(); } },
    { label: "Setări Bridge", click: () => { mainWindow?.show(); } },
    { type: "separator" },
    { label: "Ieșire", role: "quit" },
  ]);

  tray.setToolTip("TamTamMarket Bridge - activ");
  tray.setContextMenu(contextMenu);

  tray.on("double-click", () => {
    mainWindow?.show();
  });
}

app.whenReady().then(() => {
  // Initializare DB local
  getDb();

  // Inregistrare handlere IPC
  registerIpcHandlers();

  // Fereastra si tray
  createWindow();
  createTray();

  // Pornire sync cu cloud
  startSync();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  // Pe Mac, app-ul ramane activ chiar daca fereastra e inchisa
  if (process.platform !== "darwin") {
    // Bridge-ul continua sa ruleze in tray
    // app.quit() - nu facem quit, ramanem in tray
  }
});

app.on("before-quit", () => {
  stopSync();
});

// Previne multiple instante
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}
