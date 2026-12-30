import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import fs from "node:fs";
import { seedDatabase } from "./seed";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS stores (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  brand_name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'demo',
  tone TEXT NOT NULL DEFAULT '专业、简洁',
  entry_copy TEXT NOT NULL DEFAULT 'AI 帮我选',
  entry_enabled INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1,
  draft TEXT,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'CNY',
  stock_status TEXT NOT NULL DEFAULT 'in_stock',
  image TEXT NOT NULL DEFAULT '',
  style TEXT NOT NULL DEFAULT '',
  spec_label TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]',
  attrs TEXT NOT NULL DEFAULT '{}',
  source TEXT NOT NULL DEFAULT '商家录入',
  enabled INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  highlights TEXT NOT NULL DEFAULT '[]',
  model TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  name TEXT NOT NULL,
  attrs TEXT NOT NULL,
  guide TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS config_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  snapshot TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  published_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  store_id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  demo INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  env TEXT NOT NULL DEFAULT 'demo',
  created_at TEXT NOT NULL,
  last_active_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  product_id TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL,
  env TEXT NOT NULL DEFAULT 'demo',
  config_version INTEGER NOT NULL DEFAULT 1,
  experiment_group TEXT NOT NULL DEFAULT 'demo',
  payload TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_store_time ON events(store_id, created_at);
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  env TEXT NOT NULL DEFAULT 'demo',
  config_version INTEGER NOT NULL DEFAULT 1,
  conditions TEXT NOT NULL DEFAULT '{}',
  result TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS fills (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  field TEXT NOT NULL,
  filled_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS usage (
  store_id TEXT NOT NULL,
  month TEXT NOT NULL,
  cost_cents INTEGER NOT NULL DEFAULT 0,
  calls INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (store_id, month)
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

let _db: DatabaseSync | null = null;

/** 老版本数据库升级：补齐 products 新增的列（不破坏已有数据） */
function migrate(db: DatabaseSync) {
  const cols = db.prepare("PRAGMA table_info(products)").all() as unknown as { name: string }[];
  const names = new Set(cols.map((c) => c.name));
  const adds: [string, string][] = [
    ["description", "TEXT NOT NULL DEFAULT ''"],
    ["highlights", "TEXT NOT NULL DEFAULT '[]'"],
    ["model", "TEXT NOT NULL DEFAULT '{}'"],
  ];
  for (const [col, ddl] of adds) {
    if (!names.has(col)) db.exec(`ALTER TABLE products ADD COLUMN ${col} ${ddl}`);
  }
}

export function dbPath(): string {
  return process.env.BB_DB_PATH ?? path.join(process.cwd(), "data", "app.db");
}

export function getDb(): DatabaseSync {
  if (_db) return _db;
  const g = globalThis as unknown as { __bbDb?: DatabaseSync };
  if (g.__bbDb) {
    _db = g.__bbDb;
    return _db;
  }
  const file = dbPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec(SCHEMA);
  migrate(db);
  // 首次使用时自动写入种子数据
  const row = db.prepare("SELECT COUNT(*) AS n FROM stores").get() as { n: number };
  if (!row || Number(row.n) === 0) {
    seedDatabase(db);
  }
  g.__bbDb = db;
  _db = db;
  return db;
}

/** 仅测试使用：关闭并清空连接缓存 */
export function closeDb() {
  const g = globalThis as unknown as { __bbDb?: DatabaseSync };
  if (g.__bbDb) {
    try {
      g.__bbDb.close();
    } catch {
      /* ignore */
    }
  }
  g.__bbDb = undefined;
  _db = null;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function newId(prefix = ""): string {
  return `${prefix}${crypto.randomUUID()}`;
}
