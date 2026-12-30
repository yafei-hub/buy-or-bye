import { test } from "node:test";
import assert from "node:assert/strict";
import { computeStepDurations, computeStepDurationsByProduct, diagnoseProducts } from "../src/lib/events/metrics";
import type { StoredEvent } from "../src/lib/db/repo";

function ev(id: string, session: string, type: string, product: string, tsMs: number, payload = "{}"): StoredEvent {
  return { id, store_id: "store-bag", session_id: session, product_id: product, type, env: "demo", config_version: 1, experiment_group: "demo", payload, created_at: new Date(tsMs).toISOString() };
}

const T0 = Date.parse("2026-12-20T10:00:00.000Z");
const S = 1000;

test("computeStepDurations：按会话配对相邻步骤，计算平均/中位耗时（秒），重复事件不重复计", () => {
  const events: StoredEvent[] = [
    // s1：完整链路：曝光→打开 30s→报告 60s→选规格 60s→加购 20s→模拟支付 30s
    ev("a1", "s1", "exposure", "bag-299", T0),
    ev("a2", "s1", "open", "bag-299", T0 + 30 * S),
    ev("a3", "s1", "view_report", "bag-299", T0 + 90 * S),
    ev("a4", "s1", "select_spec", "bag-299", T0 + 150 * S),
    ev("a5", "s1", "add_to_cart", "bag-299", T0 + 170 * S),
    ev("a6", "s1", "pay", "bag-299", T0 + 200 * S, JSON.stringify({ simulated: true })),
    // 重复事件（同一事件 ID 重试）不应重复计
    ev("a6", "s1", "pay", "bag-299", T0 + 200 * S, JSON.stringify({ simulated: true })),
    // s2：没有模拟支付：曝光→打开 50s→报告 60s→选规格 80s→加购 20s
    ev("b1", "s2", "exposure", "bag-299", T0),
    ev("b2", "s2", "open", "bag-299", T0 + 50 * S),
    ev("b3", "s2", "view_report", "bag-299", T0 + 110 * S),
    ev("b4", "s2", "select_spec", "bag-299", T0 + 190 * S),
    ev("b5", "s2", "add_to_cart", "bag-299", T0 + 210 * S),
    // s3：只曝光未打开
    ev("c1", "s3", "exposure", "bag-299", T0),
  ];
  const d = computeStepDurations(events);
  const byStep = Object.fromEntries(d.steps.map((s) => [s.step, s]));
  assert.equal(byStep.open.samples, 2);
  assert.equal(byStep.open.avgSec, 40);
  assert.equal(byStep.open.medianSec, 40);
  assert.equal(byStep.report.avgSec, 60);
  assert.equal(byStep.select.avgSec, 70); // (60 + 80) / 2
  assert.equal(byStep.select.medianSec, 70);
  assert.equal(byStep.cart.avgSec, 20);
  assert.equal(byStep.pay.samples, 1); // 只有 s1 到了模拟支付
  assert.equal(byStep.pay.avgSec, 30);
  assert.equal(byStep.pay.toSessions, 1);

  const byTotal = Object.fromEntries(d.totals.map((t) => [t.key, t]));
  assert.equal(byTotal.to_cart.samples, 2);
  assert.equal(byTotal.to_cart.avgSec, 190); // (170 + 210) / 2
  assert.equal(byTotal.to_cart.medianSec, 190);
  assert.equal(byTotal.to_pay.samples, 1);
  assert.equal(byTotal.to_pay.avgSec, 200);

  // 按商品拆分
  const byProduct = computeStepDurationsByProduct(events);
  assert.equal(byProduct["bag-299"].steps.find((s) => s.step === "open")?.samples, 2);
});

/** 按模式生成某商品的一批会话 */
function sessions(productId: string, opts: { n: number; open: number; concern?: string; concernUpTo?: number; report: number; select: number; cart: number; pay: number }): StoredEvent[] {
  const out: StoredEvent[] = [];
  for (let i = 0; i < opts.n; i++) {
    const sid = `${productId}-s${i}`;
    let t = T0 + i * 60000;
    const push = (type: string, payload = "{}") => {
      out.push({ id: `${sid}-${type}`, store_id: "store-bag", session_id: sid, product_id: productId, type, env: "demo", config_version: 1, experiment_group: "demo", payload, created_at: new Date(t).toISOString() });
      t += 45000;
    };
    push("exposure");
    if (i < opts.open) {
      push("open");
      if (opts.concern && i < (opts.concernUpTo ?? opts.open)) push("select_concern", JSON.stringify({ concern: opts.concern }));
      if (i < opts.report) {
        push("view_report");
        if (i < opts.select) {
          push("select_spec", JSON.stringify({ simulated: true }));
          if (i < opts.cart) {
            push("add_to_cart", JSON.stringify({ simulated: true }));
            if (i < opts.pay) push("pay", JSON.stringify({ simulated: true }));
          }
        }
      }
    }
  }
  return out;
}

test("diagnoseProducts：逐商品识别最大阻碍环节、主要顾虑与犹豫原因", () => {
  const products = [
    { id: "p-price", name: "价格敏感商品", category: "A" },
    { id: "p-price-ref", name: "同类顺畅参考 A", category: "A" },
    { id: "p-info", name: "缺资料商品", category: "B" },
    { id: "p-info-ref", name: "同类顺畅参考 B", category: "B" },
    { id: "p-choice", name: "选择困难商品", category: "C" },
    { id: "p-choice-ref", name: "同类顺畅参考 C", category: "C" },
    { id: "p-smooth", name: "顺畅商品", category: "D" },
    { id: "p-none", name: "没有曝光的商品", category: "D" },
  ];
  // 每类的“顺畅参考商品”：各步转化都很高，用来提供品类均值
  const refPlan = { n: 40, open: 38, report: 36, select: 34, cart: 32, pay: 28 };
  const events: StoredEvent[] = [
    // 价格敏感：打开 24/30，报告 18/24，选规格 14/18，加购 8/14，支付 4/8；顾虑全是价格
    ...sessions("p-price", { n: 30, open: 24, concern: "价格", report: 18, select: 14, cart: 8, pay: 4 }),
    ...sessions("p-price-ref", refPlan),
    // 信息不足 + 有缺口字段：加购 5/14 偏低
    ...sessions("p-info", { n: 30, open: 24, concern: "信息不足", report: 19, select: 14, cart: 5, pay: 2 }),
    ...sessions("p-info-ref", refPlan),
    // 选择困难
    ...sessions("p-choice", { n: 30, open: 24, concern: "选择困难", report: 18, select: 12, cart: 6, pay: 3 }),
    ...sessions("p-choice-ref", refPlan),
    // 转化顺畅：各步都高；顾虑分散（每类 <40%）
    ...sessions("p-smooth", { n: 20, open: 18, report: 16, select: 14, cart: 12, pay: 8 }),
  ];
  // p-smooth 补三种顾虑各 3~4 条（都不足 40%）
  let k = 0;
  for (const c of ["价格", "价格", "价格", "信息不足", "信息不足", "信息不足", "选择困难", "选择困难", "选择困难"]) {
    events.push(ev(`smooth-concern-${k}`, `p-smooth-s${k}`, "select_concern", "p-smooth", T0 + k * 1000, JSON.stringify({ concern: c })));
    k++;
  }

  const diags = diagnoseProducts(events, products, [{ productId: "p-info", field: "防水等级" }]);
  assert.equal(diags.length, 7); // 没有曝光的商品不出现
  const byId = Object.fromEntries(diags.map((d) => [d.productId, d]));

  // 价格敏感
  const price = byId["p-price"];
  assert.equal(price.sessions.exposure, 30);
  assert.equal(price.sessions.pay, 4);
  assert.equal(price.mainConcern?.label, "价格");
  assert.equal(price.mainConcern?.pct, 1);
  assert.equal(price.reason.kind, "price");
  assert.match(price.reason.text, /价格犹豫/);
  assert.equal(price.needsAttention, true);
  // 最大阻碍环节：相对同品类均值低得最多的一步 —— 加入购物车（8/14≈57%）
  // 品类均值按会话合并计算：加购会话 (8+32) ÷ 选规格会话 (14+34) = 40/48 ≈ 83.3%
  assert.equal(price.bottleneck?.step, "cart");
  assert.ok(Math.abs((price.bottleneck?.rate ?? 0) - 8 / 14) < 1e-9);
  const catCartAvg = 40 / 48;
  assert.ok(Math.abs((price.bottleneck?.categoryAvgRate ?? 0) - catCartAvg) < 1e-9);
  // 耗时：曝光→打开→顾虑→查看报告→选择规格→加入购物车 = 5 段 × 45s = 225s；到模拟支付再 +45s = 270s
  assert.equal(price.avgSeconds.toCart, 225);
  assert.equal(price.avgSeconds.toPay, 270);

  // 资料缺失
  const info = byId["p-info"];
  assert.equal(info.reason.kind, "info");
  assert.match(info.reason.text, /防水等级/);
  assert.deepEqual(info.gapFields, ["防水等级"]);
  assert.match(info.suggestion, /补充商品资料：防水等级/);
  assert.equal(info.bottleneck?.step, "cart"); // 5/14 ≈ 35.7%，比品类均值低约 29 个百分点 → 明显偏弱
  assert.ok((info.bottleneck?.rate ?? 1) < 0.45);
  assert.equal(info.needsAttention, true);

  // 选择困难
  const choice = byId["p-choice"];
  assert.equal(choice.reason.kind, "choice");
  assert.match(choice.reason.text, /选择困难/);
  assert.equal(choice.bottleneck?.step, "cart");

  // 转化顺畅：同类里没有明显弱于均值的环节，顾虑也分散
  const smooth = byId["p-smooth"];
  assert.equal(smooth.reason.kind, "smooth");
  assert.equal(smooth.needsAttention, false);
  assert.ok((smooth.mainConcern?.pct ?? 0) < 0.45);

  // 同品类的顺畅参考商品不会被误报
  assert.equal(byId["p-price-ref"].needsAttention, false);
  assert.equal(byId["p-price-ref"].reason.kind, "smooth");
});
