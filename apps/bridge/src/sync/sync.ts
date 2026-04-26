import {
  upsertProductsCache,
  getPendingQueue,
  markQueueItem,
  getConfig,
} from "../db/local";

const API_BASE = () => getConfig("api_url") ?? "http://localhost:3001/api";
const getToken = () => getConfig("access_token") ?? "";

let syncInterval: ReturnType<typeof setInterval> | null = null;
let isOnline = false;

export function startSync() {
  checkConnectivity();
  syncInterval = setInterval(() => {
    checkConnectivity();
  }, 30000);
}

export function stopSync() {
  if (syncInterval) {
    clearInterval(syncInterval);
    syncInterval = null;
  }
}

async function checkConnectivity() {
  try {
    const res = await fetch(`${API_BASE()}/health`, { signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      if (!isOnline) {
        isOnline = true;
        console.log("[Bridge] Online - starting sync");
        await syncAll();
      }
    }
  } catch {
    if (isOnline) {
      isOnline = false;
      console.log("[Bridge] Offline - using local cache");
    }
  }
}

export function getOnlineStatus() {
  return isOnline;
}

async function syncAll() {
  await Promise.allSettled([syncProducts(), flushOfflineQueue()]);
}

async function syncProducts() {
  try {
    const storeId = getConfig("store_id");
    if (!storeId) return;

    const res = await fetch(
      `${API_BASE()}/products?storeId=${storeId}&limit=200&page=1`,
      { headers: { Authorization: `Bearer ${getToken()}` } }
    );

    if (!res.ok) return;
    const { data } = await res.json();

    const products = data.map((p: any) => ({
      id: p.id,
      name: p.name,
      barcode: p.barcode,
      price: parseFloat(p.price),
      priceWithoutVat: parseFloat(p.priceWithoutVat),
      vatRate: parseFloat(p.vatRateValue ?? "19"),
      unit: p.unit,
      isWeighed: p.isWeighed,
      categoryName: p.categoryName,
      stockQuantity: parseFloat(p.stockQuantity ?? "0"),
    }));

    upsertProductsCache(products);
    console.log(`[Bridge] Synced ${products.length} products to local cache`);
  } catch (err) {
    console.error("[Bridge] Product sync failed:", err);
  }
}

async function flushOfflineQueue() {
  const pending = getPendingQueue();
  if (pending.length === 0) return;

  console.log(`[Bridge] Flushing ${pending.length} offline items`);

  for (const item of pending) {
    try {
      const payload = JSON.parse(item.payload);
      const endpoint = item.type === "receipt" ? "/sales/receipts" : "/inventory/stock/adjust";

      const res = await fetch(`${API_BASE()}${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        markQueueItem(item.id, "synced");
        console.log(`[Bridge] Synced offline item ${item.id}`);
      } else {
        const err = await res.text();
        markQueueItem(item.id, "failed", err);
      }
    } catch (err) {
      markQueueItem(item.id, "failed", String(err));
    }
  }
}
