import Database from "better-sqlite3";
import { app } from "electron";
import { join } from "path";

let db: Database.Database;

export function getDb(): Database.Database {
  if (!db) {
    const dbPath = join(app.getPath("userData"), "tamtammarket.db");
    db = new Database(dbPath);
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    initSchema();
  }
  return db;
}

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS products_cache (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      barcode TEXT,
      price REAL NOT NULL,
      price_without_vat REAL NOT NULL,
      vat_rate REAL NOT NULL,
      unit TEXT NOT NULL DEFAULT 'buc',
      is_weighed INTEGER NOT NULL DEFAULT 0,
      category_name TEXT,
      stock_quantity REAL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_cache_barcode ON products_cache(barcode);

    -- Coada de bonuri emise offline (se sincronizeaza la reconectare)
    CREATE TABLE IF NOT EXISTS offline_queue (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      retry_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      error TEXT
    );

    -- Config local terminal
    CREATE TABLE IF NOT EXISTS terminal_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    -- Bonuri emise local (backup)
    CREATE TABLE IF NOT EXISTS local_receipts (
      id TEXT PRIMARY KEY,
      receipt_number TEXT NOT NULL,
      total REAL NOT NULL,
      created_at TEXT NOT NULL,
      synced INTEGER NOT NULL DEFAULT 0,
      payload TEXT NOT NULL
    );
  `);
}

export interface ProductCache {
  id: string;
  name: string;
  barcode?: string;
  price: number;
  priceWithoutVat: number;
  vatRate: number;
  unit: string;
  isWeighed: boolean;
  categoryName?: string;
  stockQuantity: number;
}

export function upsertProductsCache(products: ProductCache[]) {
  const stmt = getDb().prepare(`
    INSERT OR REPLACE INTO products_cache
    (id, name, barcode, price, price_without_vat, vat_rate, unit, is_weighed, category_name, stock_quantity, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `);

  const upsertMany = getDb().transaction((items: ProductCache[]) => {
    for (const p of items) {
      stmt.run(p.id, p.name, p.barcode ?? null, p.price, p.priceWithoutVat, p.vatRate, p.unit, p.isWeighed ? 1 : 0, p.categoryName ?? null, p.stockQuantity);
    }
  });

  upsertMany(products);
}

export function searchProductByBarcode(barcode: string): ProductCache | null {
  const row = getDb().prepare("SELECT * FROM products_cache WHERE barcode = ?").get(barcode) as any;
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    barcode: row.barcode,
    price: row.price,
    priceWithoutVat: row.price_without_vat,
    vatRate: row.vat_rate,
    unit: row.unit,
    isWeighed: row.is_weighed === 1,
    categoryName: row.category_name,
    stockQuantity: row.stock_quantity,
  };
}

export function searchProductsByName(query: string): ProductCache[] {
  const rows = getDb().prepare(
    "SELECT * FROM products_cache WHERE name LIKE ? LIMIT 40"
  ).all(`%${query}%`) as any[];

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    barcode: row.barcode,
    price: row.price,
    priceWithoutVat: row.price_without_vat,
    vatRate: row.vat_rate,
    unit: row.unit,
    isWeighed: row.is_weighed === 1,
    categoryName: row.category_name,
    stockQuantity: row.stock_quantity,
  }));
}

export function enqueueOffline(id: string, type: string, payload: object) {
  getDb().prepare(`
    INSERT INTO offline_queue (id, type, payload) VALUES (?, ?, ?)
  `).run(id, type, JSON.stringify(payload));
}

export function getPendingQueue() {
  return getDb().prepare(
    "SELECT * FROM offline_queue WHERE status = 'pending' ORDER BY created_at LIMIT 50"
  ).all() as any[];
}

export function markQueueItem(id: string, status: "synced" | "failed", error?: string) {
  getDb().prepare(
    "UPDATE offline_queue SET status = ?, error = ?, retry_count = retry_count + 1 WHERE id = ?"
  ).run(status, error ?? null, id);
}

export function getConfig(key: string): string | null {
  const row = getDb().prepare("SELECT value FROM terminal_config WHERE key = ?").get(key) as any;
  return row?.value ?? null;
}

export function setConfig(key: string, value: string) {
  getDb().prepare("INSERT OR REPLACE INTO terminal_config (key, value) VALUES (?, ?)").run(key, value);
}
