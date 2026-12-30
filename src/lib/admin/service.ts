import { getDb, nowIso } from "../db";
import { getStore, listProducts, listCategories } from "../db/repo";
import type { Category, Product, Store } from "../types";

export type StoreSettings = Pick<Store, "brand_name" | "tone" | "entry_copy" | "entry_enabled">;

export type StoreSnapshot = {
  settings: StoreSettings;
  products: Product[];
  categories: Category[];
};

export type PartialDraft = {
  settings?: Partial<StoreSettings>;
  products?: Product[];
  categories?: Category[];
};

export function liveSnapshot(storeId: string): StoreSnapshot {
  const store = getStore(storeId);
  if (!store) throw new Error("STORE_NOT_FOUND");
  return {
    settings: {
      brand_name: store.brand_name,
      tone: store.tone,
      entry_copy: store.entry_copy,
      entry_enabled: Number(store.entry_enabled),
    },
    products: listProducts(storeId),
    categories: listCategories(storeId),
  };
}

/** 草稿与线上版本的合并视图：未保存草稿时即为线上数据 */
export function effectiveSnapshot(storeId: string): { snapshot: StoreSnapshot; hasDraft: boolean } {
  const live = liveSnapshot(storeId);
  const store = getStore(storeId)!;
  if (!store.draft) return { snapshot: live, hasDraft: false };
  const draft = JSON.parse(store.draft) as PartialDraft;
  return {
    hasDraft: true,
    snapshot: {
      settings: { ...live.settings, ...(draft.settings ?? {}) },
      products: draft.products ?? live.products,
      categories: draft.categories ?? live.categories,
    },
  };
}

export function saveDraft(storeId: string, patch: PartialDraft) {
  const db = getDb();
  const store = getStore(storeId);
  if (!store) throw new Error("STORE_NOT_FOUND");
  const existing: PartialDraft = store.draft ? JSON.parse(store.draft) : {};
  const next: PartialDraft = {
    settings: { ...(existing.settings ?? {}), ...(patch.settings ?? {}) },
    products: patch.products ?? existing.products,
    categories: patch.categories ?? existing.categories,
  };
  db.prepare("UPDATE stores SET draft = ?, updated_at = ? WHERE id = ?").run(JSON.stringify(next), nowIso(), storeId);
  return effectiveSnapshot(storeId);
}

export function discardDraft(storeId: string) {
  getDb().prepare("UPDATE stores SET draft = NULL, updated_at = ? WHERE id = ?").run(nowIso(), storeId);
  return effectiveSnapshot(storeId);
}

function applySnapshot(storeId: string, snap: StoreSnapshot) {
  const db = getDb();
  const ts = nowIso();
  db.prepare("UPDATE stores SET brand_name = ?, tone = ?, entry_copy = ?, entry_enabled = ?, updated_at = ? WHERE id = ?").run(
    snap.settings.brand_name,
    snap.settings.tone,
    snap.settings.entry_copy,
    Number(snap.settings.entry_enabled) ? 1 : 0,
    ts,
    storeId,
  );
  db.prepare("DELETE FROM products WHERE store_id = ?").run(storeId);
  const insP = db.prepare(
    `INSERT INTO products (id, store_id, name, category, price_cents, currency, stock_status, image, style, spec_label, tags, attrs, source, enabled, updated_at, description, highlights, model)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const p of snap.products) {
    insP.run(
      p.id,
      storeId,
      p.name,
      p.category,
      Math.round(p.price_cents),
      p.currency || "CNY",
      p.stock_status || "in_stock",
      p.image || "",
      p.style || "",
      p.spec_label || "",
      JSON.stringify(p.tags ?? []),
      JSON.stringify(p.attrs ?? {}),
      p.source || "商家录入",
      p.enabled ? 1 : 0,
      ts,
      p.description || "",
      JSON.stringify(p.highlights ?? []),
      JSON.stringify(p.model ?? {}),
    );
  }
  db.prepare("DELETE FROM categories WHERE store_id = ?").run(storeId);
  const insC = db.prepare(`INSERT INTO categories (id, store_id, name, attrs, guide, updated_at) VALUES (?, ?, ?, ?, ?, ?)`);
  for (const c of snap.categories) {
    insC.run(c.id, storeId, c.name, JSON.stringify(c.attrs ?? []), JSON.stringify(c.guide ?? {}), ts);
  }
}

function wasMissing(p: Product | undefined, field: string): boolean {
  if (!p) return true;
  const v = p.attrs?.[field];
  return !v || v.value === "" || v.value === null || v.value === undefined;
}

function isPresent(p: Product, field: string): boolean {
  const v = p.attrs?.[field];
  return !!(v && v.value !== "" && v.value !== null && v.value !== undefined && v.source);
}

/** 发布草稿（仅店主）：生成新版本；失败不覆盖旧数据；补录缺失字段时记录 fills 用于前后对比 */
export function publish(storeId: string, note: string, publishedBy: string): { version: number } {
  const db = getDb();
  const store = getStore(storeId);
  if (!store) throw new Error("STORE_NOT_FOUND");
  const before = liveSnapshot(storeId);
  const { snapshot, hasDraft } = effectiveSnapshot(storeId);
  if (!hasDraft) return { version: store.version };
  const ts = nowIso();

  applySnapshot(storeId, snapshot);

  // 记录“补录”的字段
  const beforeById = new Map(before.products.map((p) => [p.id, p]));
  const insFill = db.prepare("INSERT INTO fills (store_id, product_id, field, filled_at) VALUES (?, ?, ?, ?)");
  for (const p of snapshot.products) {
    const old = beforeById.get(p.id);
    for (const field of Object.keys(p.attrs ?? {})) {
      if (wasMissing(old, field) && isPresent(p, field)) {
        insFill.run(storeId, p.id, field, ts);
      }
    }
  }

  const nextVersion = store.version + 1;
  db.prepare("UPDATE stores SET version = ?, draft = NULL WHERE id = ?").run(nextVersion, storeId);
  db.prepare(`INSERT INTO config_versions (store_id, version, snapshot, note, published_by, created_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
    storeId,
    nextVersion,
    JSON.stringify(snapshot),
    note || "发布配置",
    publishedBy,
    ts,
  );
  return { version: nextVersion };
}

export type ConfigVersionRow = { id: number; store_id: string; version: number; snapshot: string; note: string; published_by: string; created_at: string };

export function listVersions(storeId: string): ConfigVersionRow[] {
  return getDb().prepare("SELECT * FROM config_versions WHERE store_id = ? ORDER BY version DESC").all(storeId) as unknown as ConfigVersionRow[];
}

/** 回滚到指定历史版本（仅店主）：恢复其快照并记为新的版本号，历史记录保留 */
export function rollback(storeId: string, version: number, publishedBy: string): { version: number } {
  const db = getDb();
  const store = getStore(storeId);
  if (!store) throw new Error("STORE_NOT_FOUND");
  const row = db.prepare("SELECT * FROM config_versions WHERE store_id = ? AND version = ?").get(storeId, version) as unknown as ConfigVersionRow | undefined;
  if (!row) throw new Error("VERSION_NOT_FOUND");
  const snap = JSON.parse(row.snapshot) as StoreSnapshot | { initial: true };
  if ("initial" in snap && snap.initial) throw new Error("初始占位版本不能恢复");
  const ts = nowIso();
  applySnapshot(storeId, snap as StoreSnapshot);
  const nextVersion = store.version + 1;
  db.prepare("UPDATE stores SET version = ?, draft = NULL WHERE id = ?").run(nextVersion, storeId);
  db.prepare(`INSERT INTO config_versions (store_id, version, snapshot, note, published_by, created_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
    storeId,
    nextVersion,
    row.snapshot,
    `回滚自 v${version}`,
    publishedBy,
    ts,
  );
  return { version: nextVersion };
}
