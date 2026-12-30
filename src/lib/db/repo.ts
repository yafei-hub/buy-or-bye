import { getDb, nowIso } from "./index";
import type { Account, Category, Product, Store } from "../types";

type RawRow = Record<string, unknown>;

export function mapProduct(r: RawRow): Product {
  return {
    id: String(r.id),
    store_id: String(r.store_id),
    name: String(r.name),
    category: String(r.category),
    price_cents: Number(r.price_cents),
    currency: String(r.currency ?? "CNY"),
    stock_status: r.stock_status === "out_of_stock" ? "out_of_stock" : "in_stock",
    image: String(r.image ?? ""),
    style: String(r.style ?? ""),
    spec_label: String(r.spec_label ?? ""),
    tags: JSON.parse(String(r.tags ?? "[]")),
    attrs: JSON.parse(String(r.attrs ?? "{}")),
    source: String(r.source ?? ""),
    enabled: Number(r.enabled ?? 1),
    updated_at: String(r.updated_at ?? ""),
    description: String(r.description ?? ""),
    highlights: JSON.parse(String(r.highlights ?? "[]")),
    model: JSON.parse(String(r.model ?? "{}")),
  };
}

export function mapCategory(r: RawRow): Category {
  return {
    id: String(r.id),
    store_id: String(r.store_id),
    name: String(r.name),
    attrs: JSON.parse(String(r.attrs ?? "[]")),
    guide: JSON.parse(String(r.guide ?? "{}")),
    updated_at: String(r.updated_at ?? ""),
  };
}

export function listStores(): Store[] {
  return getDb()
    .prepare("SELECT * FROM stores ORDER BY CASE id WHEN 'store-bag' THEN 0 WHEN 'store-sun' THEN 1 ELSE 9 END, id")
    .all() as unknown as Store[];
}

export function getStore(idOrSlug: string): Store | undefined {
  const db = getDb();
  return (db.prepare("SELECT * FROM stores WHERE id = ? OR slug = ?").get(idOrSlug, idOrSlug) as unknown as Store | undefined) ?? undefined;
}

export function listProducts(storeId: string, onlyEnabled = false): Product[] {
  const rows = getDb()
    .prepare(`SELECT * FROM products WHERE store_id = ? ${onlyEnabled ? "AND enabled = 1" : ""} ORDER BY price_cents ASC, id ASC`)
    .all(storeId) as unknown as RawRow[];
  return rows.map(mapProduct);
}

export function getProduct(id: string): Product | undefined {
  const row = getDb().prepare("SELECT * FROM products WHERE id = ?").get(id) as unknown as RawRow | undefined;
  return row ? mapProduct(row) : undefined;
}

export function listCategories(storeId: string): Category[] {
  const rows = getDb().prepare("SELECT * FROM categories WHERE store_id = ? ORDER BY name").all(storeId) as unknown as RawRow[];
  return rows.map(mapCategory);
}

export function getCategoryByName(storeId: string, name: string): Category | undefined {
  const row = getDb().prepare("SELECT * FROM categories WHERE store_id = ? AND name = ?").get(storeId, name) as unknown as RawRow | undefined;
  return row ? mapCategory(row) : undefined;
}

export function listAccounts(): Account[] {
  return getDb().prepare("SELECT * FROM accounts ORDER BY demo DESC, id").all() as unknown as Account[];
}

export function getAccount(id: string): Account | undefined {
  return (getDb().prepare("SELECT * FROM accounts WHERE id = ?").get(id) as unknown as Account | undefined) ?? undefined;
}

export function getAccountByRole(storeId: string, role: string): Account | undefined {
  return (getDb().prepare("SELECT * FROM accounts WHERE store_id = ? AND role = ?").get(storeId, role) as unknown as Account | undefined) ?? undefined;
}

export function getTemplates(): { key: string; name: string; attrs: Category["attrs"]; guide: Category["guide"] }[] {
  const row = getDb().prepare("SELECT value FROM settings WHERE key = 'template_library'").get() as { value: string } | undefined;
  return row ? JSON.parse(row.value) : [];
}

/* ------------------------------ 会话与事件 ------------------------------ */

export type StoredEvent = {
  id: string;
  store_id: string;
  session_id: string;
  product_id: string;
  type: string;
  env: string;
  config_version: number;
  experiment_group: string;
  payload: string;
  created_at: string;
};

export function insertEvent(e: Omit<StoredEvent, "config_version" | "experiment_group"> & { config_version?: number; experiment_group?: string }): "accepted" | "duplicate" {
  const db = getDb();
  const exists = db.prepare("SELECT 1 AS x FROM events WHERE id = ?").get(e.id);
  if (exists) return "duplicate";
  db.prepare(
    `INSERT OR IGNORE INTO events (id, store_id, session_id, product_id, type, env, config_version, experiment_group, payload, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    e.id,
    e.store_id,
    e.session_id,
    e.product_id ?? "",
    e.type,
    e.env ?? "demo",
    e.config_version ?? 1,
    e.experiment_group ?? "demo",
    e.payload ?? "{}",
    e.created_at ?? nowIso(),
  );
  // 记录/刷新会话
  db.prepare(
    `INSERT INTO sessions (id, store_id, env, created_at, last_active_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET last_active_at = excluded.last_active_at`,
  ).run(e.session_id, e.store_id, e.env ?? "demo", e.created_at ?? nowIso(), e.created_at ?? nowIso());
  return "accepted";
}

export function listEvents(filter: { storeId: string; env?: string; fromIso?: string; toIso?: string; productId?: string }): StoredEvent[] {
  const db = getDb();
  const where: string[] = ["store_id = ?"];
  const params: (string | number)[] = [filter.storeId];
  if (filter.env) {
    where.push("env = ?");
    params.push(filter.env);
  }
  if (filter.fromIso) {
    where.push("created_at >= ?");
    params.push(filter.fromIso);
  }
  if (filter.toIso) {
    where.push("created_at <= ?");
    params.push(filter.toIso);
  }
  if (filter.productId) {
    where.push("product_id = ?");
    params.push(filter.productId);
  }
  return db.prepare(`SELECT * FROM events WHERE ${where.join(" AND ")} ORDER BY created_at ASC`).all(...params) as unknown as StoredEvent[];
}

export type StoredReport = {
  id: string;
  store_id: string;
  session_id: string;
  product_id: string;
  env: string;
  config_version: number;
  conditions: string;
  result: string;
  created_at: string;
};

export function insertReport(r: Omit<StoredReport, "id" | "created_at"> & { id?: string; created_at?: string }) {
  getDb()
    .prepare(
      `INSERT OR IGNORE INTO reports (id, store_id, session_id, product_id, env, config_version, conditions, result, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(r.id ?? crypto.randomUUID(), r.store_id, r.session_id, r.product_id, r.env, r.config_version, r.conditions, r.result, r.created_at ?? nowIso());
}

export function listReports(filter: { storeId: string; env?: string; fromIso?: string; toIso?: string }): StoredReport[] {
  const where: string[] = ["store_id = ?"];
  const params: (string | number)[] = [filter.storeId];
  if (filter.env) {
    where.push("env = ?");
    params.push(filter.env);
  }
  if (filter.fromIso) {
    where.push("created_at >= ?");
    params.push(filter.fromIso);
  }
  if (filter.toIso) {
    where.push("created_at <= ?");
    params.push(filter.toIso);
  }
  return getDb().prepare(`SELECT * FROM reports WHERE ${where.join(" AND ")} ORDER BY created_at ASC`).all(...params) as unknown as StoredReport[];
}

/* ------------------------------ 用量预算 ------------------------------ */

export function currentMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

export function monthlyBudgetCents(): number {
  const v = Number(process.env.BB_MONTHLY_BUDGET_CENTS ?? 3000);
  return Number.isFinite(v) ? v : 3000;
}

export function getUsage(storeId: string, month = currentMonth()): { cost_cents: number; calls: number } {
  const row = getDb().prepare("SELECT cost_cents, calls FROM usage WHERE store_id = ? AND month = ?").get(storeId, month) as
    | { cost_cents: number; calls: number }
    | undefined;
  return { cost_cents: Number(row?.cost_cents ?? 0), calls: Number(row?.calls ?? 0) };
}

/** 尝试扣费；超过月预算返回 false（不扣费） */
export function tryCharge(storeId: string, cents: number, month = currentMonth()): boolean {
  const usage = getUsage(storeId, month);
  if (usage.cost_cents + cents > monthlyBudgetCents()) return false;
  getDb()
    .prepare(
      `INSERT INTO usage (store_id, month, cost_cents, calls) VALUES (?, ?, ?, 1)
       ON CONFLICT(store_id, month) DO UPDATE SET cost_cents = cost_cents + excluded.cost_cents, calls = calls + 1`,
    )
    .run(storeId, month, cents);
  return true;
}
