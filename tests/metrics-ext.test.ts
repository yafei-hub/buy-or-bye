import { test } from "node:test";
import assert from "node:assert/strict";
import { computeDaily, rankProducts, compareCategories } from "../src/lib/events/metrics";
import type { StoredEvent } from "../src/lib/db/repo";

function ev(id: string, session: string, type: string, product: string, iso: string): StoredEvent {
  return { id, store_id: "store-bag", session_id: session, product_id: product, type, env: "demo", config_version: 1, experiment_group: "demo", payload: "{}", created_at: iso };
}

const NOW = new Date("2026-12-30T10:00:00").getTime();
const day = 86400000;
const d0 = new Date(NOW - 2 * 3600000).toISOString(); // 今天
const d1 = new Date(NOW - day - 3600000).toISOString(); // 昨天
const d2 = new Date(NOW - 2 * day - 3600000).toISOString(); // 前天

const events: StoredEvent[] = [
  // 今天：s1 曝光+打开+查看报告+选择规格；s2 曝光；s3 曝光+打开
  ev("1", "s1", "exposure", "bag-299", d0),
  ev("2", "s1", "open", "bag-299", d0),
  ev("3", "s1", "view_report", "bag-299", d0),
  ev("4", "s1", "select_spec", "bag-299", d0),
  ev("5", "s2", "exposure", "bag-219", d0),
  ev("6", "s3", "exposure", "bag-219", d0),
  ev("7", "s3", "open", "bag-219", d0),
  // 昨天：s4 曝光+打开（重复事件不应重复计）
  ev("8", "s4", "exposure", "bag-299", d1),
  ev("9", "s4", "open", "bag-299", d1),
  ev("9", "s4", "open", "bag-299", d1),
  // 前天：s5 曝光（耳机）
  ev("10", "s5", "exposure", "hp-over", d2),
];

test("computeDaily：按自然日去重统计并补齐空日", () => {
  const daily = computeDaily(events, 4, NOW);
  assert.equal(daily.length, 4);
  const today = daily[3];
  assert.equal(today.exposure, 3);
  assert.equal(today.open, 2);
  assert.equal(today.viewReport, 1);
  assert.equal(today.selectSpec, 1);
  assert.ok(Math.abs((today.openRate ?? 0) - 2 / 3) < 1e-9);
  assert.equal(daily[2].exposure, 1); // 昨天（重复事件只算一次）
  assert.equal(daily[2].open, 1);
  assert.equal(daily[1].exposure, 1); // 前天
  assert.equal(daily[0].exposure, 0); // 空日补 0
  assert.equal(daily[0].openRate, null);
});

test("rankProducts：按打开会话数降序，报告选择率按会话计算", () => {
  const products = [
    { id: "bag-299", name: "通勤双肩包 · 15.6英寸款", category: "背包" },
    { id: "bag-219", name: "通勤双肩包 · 14英寸款", category: "背包" },
    { id: "hp-over", name: "头戴式主动降噪耳机", category: "耳机" },
    { id: "never-seen", name: "无曝光商品", category: "背包" },
  ];
  const rows = rankProducts(events, products);
  assert.equal(rows.length, 3); // 无曝光商品不出现
  assert.equal(rows[0].productId, "bag-299");
  assert.equal(rows[0].exposure, 2); // s1、s4
  assert.equal(rows[0].open, 2);
  assert.equal(rows[0].viewReport, 1);
  assert.equal(rows[0].selectSpec, 1);
  assert.equal(rows[0].reportSelectRate, 1);
  assert.equal(rows[1].productId, "bag-219");
  assert.equal(rows[1].reportSelectRate, null); // 无报告 → 暂无数据
  assert.equal(rows[2].productId, "hp-over");
});

test("compareCategories：各品类开启率与报告选择率", () => {
  const products = [
    { id: "bag-299", category: "背包" },
    { id: "bag-219", category: "背包" },
    { id: "hp-over", category: "耳机" },
  ];
  const rows = compareCategories(events, products);
  assert.equal(rows.length, 2);
  const bag = rows.find((r) => r.category === "背包")!;
  // 背包曝光会话：s1、s2、s3、s4 = 4；打开：s1、s3、s4 = 3；查看报告 s1；选择规格 s1
  assert.equal(bag.exposure, 4);
  assert.equal(bag.open, 3);
  assert.equal(bag.openRate, 0.75);
  assert.equal(bag.reportSelectRate, 1);
  const hp = rows.find((r) => r.category === "耳机")!;
  assert.equal(hp.exposure, 1);
  assert.equal(hp.openRate, 0);
  assert.equal(hp.reportSelectRate, null);
});
