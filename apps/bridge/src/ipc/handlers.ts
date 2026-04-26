import { ipcMain } from "electron";
import { v4 as uuidv4 } from "uuid";
import {
  searchProductByBarcode,
  searchProductsByName,
  enqueueOffline,
  getConfig,
  setConfig,
} from "../db/local";
import { getOnlineStatus } from "../sync/sync";
import { createPrinterDriver } from "@tamtam/printer";
import type { PrinterType, PrinterConfig } from "@tamtam/shared";
import type { FiscalReceiptData } from "@tamtam/printer";

let printerDriver = createPrinterDriver("none");

export function registerIpcHandlers() {
  // Status bridge
  ipcMain.handle("bridge:status", async () => ({
    online: getOnlineStatus(),
    version: "0.1.0",
    printerConnected: (await printerDriver.getStatus()).connected,
  }));

  // Lookup produs dupa cod bare (local first)
  ipcMain.handle("product:barcode", async (_e, barcode: string) => {
    const cached = searchProductByBarcode(barcode);
    if (cached) return { source: "cache", product: cached };

    if (!getOnlineStatus()) {
      return { source: "cache", product: null };
    }

    // Fallback la API daca nu e in cache
    try {
      const storeId = getConfig("store_id");
      const token = getConfig("access_token");
      const res = await fetch(
        `${getConfig("api_url") ?? "http://localhost:3001/api"}/products/barcode/${barcode}?storeId=${storeId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) return { source: "api", product: null };
      const product = await res.json();
      return { source: "api", product };
    } catch {
      return { source: "api", product: null };
    }
  });

  // Cauta produse dupa text
  ipcMain.handle("product:search", async (_e, query: string) => {
    return searchProductsByName(query);
  });

  // Emite bon fiscal
  ipcMain.handle("receipt:print", async (_e, receiptData: FiscalReceiptData) => {
    const result = await printerDriver.printFiscalReceipt(receiptData);
    return result;
  });

  // Deschide sertar numerar
  ipcMain.handle("drawer:open", async () => {
    await printerDriver.openCashDrawer();
    return { success: true };
  });

  // Raport X
  ipcMain.handle("printer:x-report", async () => {
    return printerDriver.printXReport();
  });

  // Raport Z
  ipcMain.handle("printer:z-report", async () => {
    return printerDriver.printZReport();
  });

  // Trimite bon la API sau pune in coada offline
  ipcMain.handle("receipt:sync", async (_e, receiptPayload: object) => {
    if (getOnlineStatus()) {
      try {
        const token = getConfig("access_token");
        const res = await fetch(
          `${getConfig("api_url") ?? "http://localhost:3001/api"}/sales/receipts`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify(receiptPayload),
          }
        );
        if (res.ok) {
          return { synced: true, data: await res.json() };
        }
      } catch {}
    }

    // Offline: pune in coada
    const id = uuidv4();
    enqueueOffline(id, "receipt", receiptPayload);
    return { synced: false, queueId: id };
  });

  // Configurare printer
  ipcMain.handle("printer:configure", async (_e, type: PrinterType, config: PrinterConfig) => {
    try {
      await printerDriver.disconnect();
      printerDriver = createPrinterDriver(type);
      await printerDriver.connect(config);

      setConfig("printer_type", type);
      setConfig("printer_config", JSON.stringify(config));

      const status = await printerDriver.getStatus();
      return { success: true, status };
    } catch (err) {
      return { success: false, error: String(err) };
    }
  });

  // Config terminal
  ipcMain.handle("config:get", (_e, key: string) => getConfig(key));
  ipcMain.handle("config:set", (_e, key: string, value: string) => {
    setConfig(key, value);
    return { success: true };
  });
}
