import type { DatabaseSync } from "node:sqlite";
import type { CategoryAttrDef, CategoryGuide } from "../types";
import {
  BAG_CATEGORY,
  BAG_STORE_CATEGORIES,
  BAG_STORE_PRODUCTS,
  SUN_CATEGORY,
  SUN_PRODUCTS,
  type SeedCategory,
  type SeedProduct,
} from "./seed-catalog";
import { seedMetrics } from "./seed-metrics";

const NOW = () => new Date().toISOString();

/* ------------------------------ 模板库（不含本店已有品类以外的通用模板） ------------------------------ */

const EXTRA_TEMPLATES: { key: string; name: string; attrs: CategoryAttrDef[]; guide: CategoryGuide }[] = [
  {
    key: "tpl-apparel",
    name: "服装",
    attrs: [
      { name: "版型", unit: "", type: "option", options: ["宽松", "修身", "直筒"], required: true, compare: false, priority: 1 },
      { name: "胸围", unit: "cm", type: "number", required: true, compare: true, priority: 2 },
      { name: "衣长", unit: "cm", type: "number", required: true, compare: true, priority: 3 },
      { name: "面料", unit: "", type: "text", required: false, compare: true, priority: 4 },
      { name: "尺码", unit: "", type: "text", required: false, compare: false, priority: 5 },
    ],
    guide: {
      usageOptions: ["日常通勤", "休闲", "运动", "正式场合"],
      preferenceOptions: ["宽松", "修身", "百搭", "显瘦", "透气"],
    },
  },
  {
    key: "tpl-digital",
    name: "数码配件",
    attrs: [
      { name: "兼容机型", unit: "", type: "text", required: true, compare: false, priority: 1 },
      { name: "接口类型", unit: "", type: "text", required: true, compare: false, priority: 2 },
      { name: "线长", unit: "mm", type: "number", required: false, compare: true, priority: 3 },
      { name: "功率", unit: "W", type: "number", required: true, compare: true, priority: 4 },
      { name: "重量", unit: "g", type: "number", required: false, compare: true, priority: 5 },
    ],
    guide: {
      usageOptions: ["手机充电", "笔记本电脑", "车载", "桌面使用"],
      preferenceOptions: ["便携", "快充", "耐用"],
    },
  },
  {
    key: "tpl-storage",
    name: "家居收纳",
    attrs: [
      { name: "外部长度", unit: "cm", type: "number", required: true, compare: true, priority: 1 },
      { name: "外部宽度", unit: "cm", type: "number", required: true, compare: true, priority: 2 },
      { name: "外部高度", unit: "cm", type: "number", required: true, compare: true, priority: 3 },
      { name: "材质", unit: "", type: "text", required: false, compare: true, priority: 4 },
      { name: "承重", unit: "kg", type: "number", required: false, compare: true, priority: 5 },
    ],
    guide: {
      usageOptions: ["衣柜", "厨房", "书桌", "浴室"],
      preferenceOptions: ["省空间", "可叠放", "透明可视"],
    },
  },
];

export const TEMPLATE_LIBRARY: { key: string; name: string; attrs: CategoryAttrDef[]; guide: CategoryGuide }[] = [
  ...BAG_STORE_CATEGORIES.map((c, i) => ({ key: `tpl-${i}-${c.name}`, name: c.name, attrs: c.attrs, guide: c.guide })),
  ...EXTRA_TEMPLATES,
];

/* ------------------------------ 写入 ------------------------------ */

function insertStore(
  db: DatabaseSync,
  s: { id: string; name: string; brand_name: string; slug: string; kind: "demo" | "formal"; tone?: string; entry_copy?: string; entry_enabled?: number },
) {
  db.prepare(
    `INSERT INTO stores (id, name, brand_name, slug, kind, tone, entry_copy, entry_enabled, version, draft, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, NULL, ?)`,
  ).run(
    s.id,
    s.name,
    s.brand_name,
    s.slug,
    s.kind,
    s.tone ?? "专业、简洁、不夸张",
    s.entry_copy ?? "AI 帮我选",
    s.entry_enabled ?? 1,
    NOW(),
  );
}

function insertProduct(db: DatabaseSync, storeId: string, p: SeedProduct) {
  db.prepare(
    `INSERT INTO products (id, store_id, name, category, price_cents, currency, stock_status, image, style, spec_label, tags, attrs, source, enabled, updated_at, description, highlights, model)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    p.id,
    storeId,
    p.name,
    p.category,
    p.price_cents,
    p.currency ?? "CNY",
    p.stock_status,
    p.image,
    p.style,
    p.spec_label,
    JSON.stringify(p.tags),
    JSON.stringify(p.attrs),
    p.source,
    p.enabled ?? 1,
    NOW(),
    p.description ?? "",
    JSON.stringify(p.highlights ?? []),
    JSON.stringify(p.model ?? {}),
  );
}

function insertCategory(db: DatabaseSync, storeId: string, id: string, c: SeedCategory) {
  db.prepare(`INSERT INTO categories (id, store_id, name, attrs, guide, updated_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
    id,
    storeId,
    c.name,
    JSON.stringify(c.attrs),
    JSON.stringify(c.guide),
    NOW(),
  );
}

function insertAccount(db: DatabaseSync, id: string, name: string, role: string, storeId: string, title: string, demo: number) {
  db.prepare(`INSERT INTO accounts (id, name, role, store_id, title, demo) VALUES (?, ?, ?, ?, ?, ?)`).run(
    id,
    name,
    role,
    storeId,
    title,
    demo,
  );
}

const CATEGORY_ID_SUFFIX: Record<string, string> = {
  背包: "bag",
  耳机: "headphone",
  保温杯: "cup",
  台灯: "lamp",
  充电宝: "powerbank",
  雨伞: "umbrella",
  键盘: "keyboard",
};

export function seedDatabase(db: DatabaseSync) {
  const ts = NOW();

  // 店铺
  insertStore(db, { id: "store-bag", name: "演示店铺", brand_name: "好物严选 · 品牌集合店", slug: "bag", kind: "demo" });
  insertStore(db, { id: "store-sun", name: "太阳镜样店", brand_name: "NIMO 视界", slug: "sun", kind: "demo" });
  insertStore(db, { id: "store-other", name: "乙店", brand_name: "乙店（正式）", slug: "other", kind: "formal" });

  // 商品：太阳镜样店 26 款；演示店铺 7 个品类 18 款
  for (const p of SUN_PRODUCTS) insertProduct(db, "store-sun", p);
  for (const p of BAG_STORE_PRODUCTS) insertProduct(db, "store-bag", p);

  // 品类
  insertCategory(db, "store-sun", "cat-sun", SUN_CATEGORY);
  for (const c of BAG_STORE_CATEGORIES) {
    insertCategory(db, "store-bag", `cat-${CATEGORY_ID_SUFFIX[c.name] ?? c.name}`, c);
  }
  insertCategory(db, "store-other", "cat-other-bag", BAG_CATEGORY);

  // 乙店：仅用于越权隔离测试的正式店铺，不可通过演示环境访问
  db.prepare(
    `INSERT INTO products (id, store_id, name, category, price_cents, currency, stock_status, image, style, spec_label, tags, attrs, source, enabled, updated_at, description, highlights, model)
     VALUES (?, ?, ?, ?, ?, 'CNY', 'in_stock', '/products/bag-299.svg', '双肩包', '15.6 英寸电脑仓', ?, ?, '乙店资料', 1, ?, '', '[]', '{}')`,
  ).run(
    "other-bag-299",
    "store-other",
    "乙店机密款双肩包",
    "背包",
    29900,
    JSON.stringify(["通勤"]),
    JSON.stringify({
      最大电脑尺寸: { value: 15.6, unit: "英寸", source: "乙店资料" },
      容量: { value: 22, unit: "L", source: "乙店资料" },
      重量: { value: 800, unit: "g", source: "乙店资料" },
    }),
    ts,
  );

  // 账号
  insertAccount(db, "acc-bag-owner", "店主 · 演示店铺", "owner", "store-bag", "店主", 1);
  insertAccount(db, "acc-bag-operator", "运营 · 演示店铺", "operator", "store-bag", "运营", 1);
  insertAccount(db, "acc-sun-owner", "店主 · 太阳镜样店", "owner", "store-sun", "店主", 1);
  insertAccount(db, "acc-sun-operator", "运营 · 太阳镜样店", "operator", "store-sun", "运营", 1);
  insertAccount(db, "acc-visitor", "访客（演示只读）", "visitor", "", "访客", 1);
  insertAccount(db, "acc-other-owner", "店主 · 乙店", "owner", "store-other", "店主", 0);

  // 模板库
  db.prepare(`INSERT INTO settings (key, value) VALUES (?, ?)`).run("template_library", JSON.stringify(TEMPLATE_LIBRARY));

  // 初始发布版本快照
  for (const storeId of ["store-bag", "store-sun", "store-other"]) {
    db.prepare(
      `INSERT INTO config_versions (store_id, version, snapshot, note, published_by, created_at) VALUES (?, 1, ?, ?, ?, ?)`,
    ).run(storeId, JSON.stringify({ initial: true }), "初始版本", "系统", ts);
  }

  // 60 天真实感运营数据（事件、报告、预置补录记录）
  seedMetrics(db);
}
