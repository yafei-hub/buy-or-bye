import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import os from "node:os";

// 使用独立的临时数据库，避免污染 data/app.db
process.env.BB_DB_PATH = path.join(os.tmpdir(), `bb-test-${process.pid}.db`);
process.env.BB_GUIDE_TIMEOUT_MS = "60";

import { decide, normalizeConditions, clarifyQuestions } from "../src/lib/decision/engine";
import { compareAtLeast, convert } from "../src/lib/decision/units";
import { BAG_CATEGORY, BAG_PRODUCTS, BAG_299, BAG_219, t11Events } from "../src/lib/data/samples/fixtures";
import { computeMetrics } from "../src/lib/events/metrics";
import { MockProvider } from "../src/lib/ai/mockProvider";
import { runBoard } from "../src/lib/guide/service";
import { closeDb } from "../src/lib/db";

test("T03：预算 300 元 + 15.6 英寸电脑 → 首选 299 元款，与 219 元款价差 80 元", () => {
  const cond = normalizeConditions(BAG_CATEGORY, { budgetMax: 300, usage: "装 15.6 英寸电脑" });
  assert.ok(cond.required?.some((r) => r.attr === "最大电脑尺寸" && r.value === 15.6));
  const res = decide(BAG_PRODUCTS, BAG_CATEGORY, cond);
  assert.equal(res.status, "ok");
  assert.equal(res.primary?.product.id, "bag-299");
  // 219 元款因最大电脑尺寸 14 < 15.6 被排除
  assert.ok(res.excluded.some((e) => e.product.id === "bag-219" && /最大电脑尺寸/.test(e.reason)));
  // 169 元款超出预算? 169 ≤ 300，但尺寸 12 不满足
  assert.ok(res.excluded.some((e) => e.product.id === "bag-169"));
  // 价差：首选 299 与更便宜的 219 相差 80
  const diff = (BAG_299.price_cents - 21900) / 100;
  assert.equal(diff, 80);
});

test("T03：预算改成 250 元后旧建议失效，显示无匹配", () => {
  const cond = normalizeConditions(BAG_CATEGORY, { budgetMax: 250, usage: "装 15.6 英寸电脑" });
  const res = decide(BAG_PRODUCTS, BAG_CATEGORY, cond);
  assert.equal(res.status, "no_match");
  assert.equal(res.primary, null);
  // 299 超预算、219 尺寸不足、169 尺寸不足
  assert.equal(res.excluded.length, 3);
});

test("T04：删除尺寸依据（来源）后，结果标为待确认", () => {
  const noSource = {
    ...BAG_299,
    attrs: { ...BAG_299.attrs, 最大电脑尺寸: { value: 15.6, unit: "英寸", source: "" } },
  };
  const res = decide([noSource], BAG_CATEGORY, { budgetMax: 300, usage: "装 15.6 英寸电脑" });
  assert.equal(res.status, "pending");
  assert.equal(res.primary, null);
  assert.equal(res.pending[0].product.id, "bag-299");
  assert.ok(res.pending[0].pendingReasons.some((r) => /缺少依据来源/.test(r)));
});

test("T04：缺必需属性的商品列为待确认，不得作为确定匹配", () => {
  const noAttr = { ...BAG_299, id: "bag-x", attrs: { ...BAG_299.attrs } };
  delete (noAttr.attrs as Record<string, unknown>).最大电脑尺寸;
  const res = decide([noAttr], BAG_CATEGORY, { budgetMax: 300, required: [{ attr: "最大电脑尺寸", value: 15, unit: "英寸" }] });
  assert.equal(res.status, "pending");
  assert.equal(res.primary, null);
});

test("T07：300 毫米与 30 厘米判定相等；单位不明时不比较", () => {
  assert.equal(compareAtLeast(300, "mm", 30, "cm"), true);
  assert.equal(compareAtLeast(30, "cm", 300, "mm"), true);
  assert.equal(compareAtLeast(299, "mm", 30, "cm"), false);
  assert.equal(convert(1, "英寸", "cm"), 2.54);
  assert.equal(convert(300, "mm", "厘米"), 30);
  // 未知单位 → null（不比较）
  assert.equal(compareAtLeast(10, "xx", 5, "cm"), null);
  assert.equal(compareAtLeast(10, "", 5, "cm"), null);
  // 量纲不同 → null
  assert.equal(convert(100, "g", "cm"), null);

  const weird = {
    ...BAG_299,
    id: "bag-weird",
    attrs: { ...BAG_299.attrs, 重量: { value: 1, unit: "袋", source: "手工记录" } },
  };
  const res = decide([weird], BAG_CATEGORY, { required: [{ attr: "重量", value: 500, unit: "g" }] });
  assert.equal(res.status, "pending");
  assert.ok(res.pending[0].pendingReasons.some((r) => /单位不明确/.test(r)));
});

test("预算边界：价格恰好等于预算上限时保留", () => {
  const res = decide([BAG_299], BAG_CATEGORY, { budgetMax: 299 });
  assert.equal(res.status, "ok");
  assert.equal(res.primary?.product.id, "bag-299");
});

test("偏好排序：同等条件下按命中偏好数排序，平局并列说明", () => {
  const res = decide(BAG_PRODUCTS, BAG_CATEGORY, { budgetMax: 300, preferences: ["轻便"] });
  // 219 与 169 都命中“轻便”1 项，同分按价格更低者优先，并给出并列说明
  assert.equal(res.primary?.product.id, "bag-169");
  assert.ok(res.ties && res.ties.productIds.includes("bag-219"));
  // 只有 169 在预算内时不存在并列
  const res2 = decide(BAG_PRODUCTS, BAG_CATEGORY, { budgetMax: 200, preferences: ["轻便"] });
  assert.equal(res2.primary?.product.id, "bag-169");
  assert.equal(res2.ties, null);
  // 偏好“大容量”只命中 299
  const res3 = decide(BAG_PRODUCTS, BAG_CATEGORY, { budgetMax: 300, preferences: ["大容量"] });
  assert.equal(res3.primary?.product.id, "bag-299");
});

test("澄清问题：最多三题，不重复询问已知条件", () => {
  const qs = clarifyQuestions(BAG_CATEGORY, {});
  assert.equal(qs.length, 3);
  assert.deepEqual(qs.map((q) => q.id), ["budget", "usage", "preferences"]);
  const qs2 = clarifyQuestions(BAG_CATEGORY, { budgetMax: 300, usage: "日常通勤", preferences: ["轻便"] });
  assert.equal(qs2.length, 0);
  const qs3 = clarifyQuestions(BAG_CATEGORY, { budgetMax: 300 });
  assert.deepEqual(qs3.map((q) => q.id), ["usage", "preferences"]);
});

test("T02：简单事实问题直接回答价格与来源；复杂问题进入追问", async () => {
  const { answerConcern } = await import("../src/lib/guide/service");
  const fact = answerConcern("store-bag", "bag-219", "黑色款多少钱");
  assert.equal(fact.type, "fact");
  if (fact.type === "fact") {
    assert.match(fact.answer, /299/);
    assert.match(fact.answer, /通勤双肩包/);
    assert.ok(fact.source.length > 0);
  }
  const complex = answerConcern("store-bag", "bag-219", "两款怎么选");
  assert.equal(complex.type, "clarify");
});

test("董事报告：三位角色各给一句不同依据，结论由规则决定", async () => {
  const provider = new MockProvider();
  const res = decide(BAG_PRODUCTS, BAG_CATEGORY, { budgetMax: 300, usage: "装 15.6 英寸电脑" });
  const out = await provider.generate({ store: { name: "演示店铺", brand_name: "通勤装备店", tone: "专业" }, category: BAG_CATEGORY, currentProduct: BAG_219, result: res });
  assert.equal(out.personas.length, 3);
  assert.deepEqual(out.personas.map((p) => p.name), ["小理", "小钱", "小乐"]);
  const lines = new Set(out.personas.map((p) => p.line));
  assert.equal(lines.size, 3);
  assert.equal(out.recommendedId, "bag-299");
  assert.match(out.personas[1].line, /预算还剩 1 元/);
});

test("T11：数据对账 —— 1000/400/280/140 → 开启率 40%、报告选择率 50%；重复提交结果不变", () => {
  const events = t11Events();
  const m1 = computeMetrics(events);
  assert.equal(m1.exposureSessions, 1000);
  assert.equal(m1.openSessions, 400);
  assert.equal(m1.openRate, 0.4);
  assert.equal(m1.reportSelectRate, 0.5);
  const m2 = computeMetrics([...events, ...events]);
  assert.equal(m2.openRate, 0.4);
  assert.equal(m2.reportSelectRate, 0.5);
  // 分母为零时返回 null
  const m3 = computeMetrics([]);
  assert.equal(m3.openRate, null);
  assert.equal(m3.reportSelectRate, null);
});

test("T05：超时、非法结果、预算耗尽分别被拦截/降级，仍保留参数对比", async () => {
  // 非法结果：模型推荐了不存在的商品
  const invalid = await runBoard({ storeId: "store-bag", productId: "bag-219", conditions: { budgetMax: 300, usage: "装 15.6 英寸电脑" }, fault: "invalid" });
  assert.equal(invalid.report, null);
  assert.equal(invalid.degradedReason, "invalid");
  assert.ok(invalid.comparison.length >= 3);

  // 超时
  const timeout = await runBoard({ storeId: "store-bag", productId: "bag-219", conditions: { budgetMax: 300, usage: "装 15.6 英寸电脑" }, fault: "timeout" });
  assert.equal(timeout.report, null);
  assert.equal(timeout.degradedReason, "timeout");
  assert.ok(timeout.comparison.length >= 3);

  // 预算耗尽
  const budget = await runBoard({ storeId: "store-bag", productId: "bag-219", conditions: { budgetMax: 300, usage: "装 15.6 英寸电脑" }, fault: "budget" });
  assert.equal(budget.report, null);
  assert.equal(budget.degradedReason, "budget");
  assert.equal(budget.result.primary?.product.id, "bag-299");

  // 正常路径
  const ok = await runBoard({ storeId: "store-bag", productId: "bag-219", conditions: { budgetMax: 300, usage: "装 15.6 英寸电脑" } });
  assert.equal(ok.degradedReason, undefined);
  assert.ok(ok.report);
  assert.equal(ok.report?.provider, "mock");
  assert.equal(ok.result.primary?.product.id, "bag-299");

  closeDb();
});
