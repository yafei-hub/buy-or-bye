import type { DatabaseSync } from "node:sqlite";

/**
 * 逼真的 60 天模拟运营数据（确定性生成，每次 seed 结果一致）：
 * - 每天按“品类基础流量 × 星期系数 × 缓慢增长 × 随机波动”生成曝光会话；
 * - 会话内事件带递进时间戳（曝光 → 打开 → 顾虑 → 查看报告 → 选择规格 → 加购 → 模拟支付），用于耗时分析；
 * - 各品类有差异化的漏斗概率与顾虑分布，每个商品可叠加 PRODUCT_BIAS 偏差（价格敏感 / 信息缺口 / 选择困难 / 顺畅）；
 * - 生成对应报告（reports）与信息缺口，并预置 2 条“已补录”记录（fills）。
 */

const DAY_MS = 24 * 3600 * 1000;

/** mulberry32：固定种子的伪随机数，保证可复现 */
function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeighted<T>(rand: () => number, items: { value: T; weight: number }[]): T {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let r = rand() * total;
  for (const it of items) {
    r -= it.weight;
    if (r <= 0) return it.value;
  }
  return items[items.length - 1].value;
}

type ProductBias = {
  /** 顾虑标签权重：价格 / 选择困难 / 信息不足（不填则用品类默认） */
  concerns?: [number, number, number];
  openMul?: number;
  reportMul?: number;
  selectMul?: number;
  cartMul?: number;
  payMul?: number;
  /** 停留时长倍率（犹豫越久越大） */
  delayMul?: number;
};

/** 商品级偏差：让转化诊断能看出“这个商品卡在哪” */
const PRODUCT_BIAS: Record<string, ProductBias> = {
  // —— 价格犹豫：选规格→加购流失偏高、犹豫时间长、价格顾虑占比高 ——
  "romoss-20000": { concerns: [0.72, 0.18, 0.1], cartMul: 0.66, delayMul: 1.25 },
  "xiaomi-pb-20000": { concerns: [0.6, 0.22, 0.18], cartMul: 0.72, delayMul: 1.15 },
  "logitech-mx-keys-mini": { concerns: [0.56, 0.24, 0.2], cartMul: 0.7, delayMul: 1.2 },
  "jiaoxia-auto": { concerns: [0.58, 0.24, 0.18], cartMul: 0.72, delayMul: 1.12 },
  // —— 信息缺口：信息不足占比高、选择规格→加购偏低 ——
  "thermos-jnl-503": { concerns: [0.22, 0.16, 0.62], selectMul: 0.72, cartMul: 0.86, delayMul: 1.1 },
  "edifier-w820nb": { concerns: [0.25, 0.18, 0.57], selectMul: 0.74, cartMul: 0.86 },
  "anker-737": { concerns: [0.34, 0.14, 0.52], selectMul: 0.72 },
  // —— 选择困难：墨镜大框 / 猫眼 / 多边形款式多 ——
  "over-tortoise": { concerns: [0.2, 0.62, 0.18], reportMul: 0.72 },
  "over-black": { concerns: [0.2, 0.62, 0.18], reportMul: 0.72 },
  "cateye-leopard": { concerns: [0.2, 0.62, 0.18], reportMul: 0.72 },
  "cat-tortoise": { concerns: [0.21, 0.6, 0.19], reportMul: 0.76 },
  "geo-black": { concerns: [0.21, 0.6, 0.19], reportMul: 0.76 },
  "bag-219": { concerns: [0.26, 0.54, 0.2], cartMul: 0.74 },
  // —— 转化顺畅：加购后更愿意模拟支付、停留更短 ——
  "logitech-k380": { payMul: 1.3, delayMul: 0.85 },
  "90fen-umbrella": { payMul: 1.3, delayMul: 0.85 },
  "huawei-freebuds-se2": { payMul: 1.25 },
  "fuguang-316": { payMul: 1.2 },
  "round-gold": { payMul: 1.15, delayMul: 0.9 },
};

type CategoryPlan = {
  category: string;
  /** 当天基准曝光会话数（工作日约等于此值） */
  daily: number;
  open: number;
  report: number;
  select: number;
  cart: number;
  /** 加购 → 模拟支付（演示数据） */
  pay: number;
  concern: number;
  concerns: [number, number, number];
  productWeights: { id: string; weight: number }[];
};

const BAG_PLAN: CategoryPlan[] = [
  {
    category: "背包", daily: 28, open: 0.4, report: 0.7, select: 0.55, cart: 0.62, pay: 0.62, concern: 0.96, concerns: [0.34, 0.33, 0.33],
    productWeights: [
      { id: "bag-299", weight: 0.24 },
      { id: "bag-219", weight: 0.24 },
      { id: "bag-169", weight: 0.14 },
      { id: "bag-mi-classic", weight: 0.24 },
      { id: "bag-90-biz", weight: 0.14 },
    ],
  },
  {
    category: "耳机", daily: 22, open: 0.52, report: 0.74, select: 0.62, cart: 0.68, pay: 0.64, concern: 0.94, concerns: [0.33, 0.34, 0.33],
    productWeights: [
      { id: "edifier-w820nb", weight: 0.24 },
      { id: "edifier-lolli-pro2", weight: 0.24 },
      { id: "redmi-buds5-pro", weight: 0.2 },
      { id: "huawei-freebuds-se2", weight: 0.18 },
      { id: "shokz-openmove", weight: 0.14 },
    ],
  },
  {
    category: "保温杯", daily: 16, open: 0.38, report: 0.66, select: 0.54, cart: 0.62, pay: 0.66, concern: 0.95, concerns: [0.34, 0.33, 0.33],
    productWeights: [
      { id: "thermos-jnl-503", weight: 0.22 },
      { id: "zojirushi-sm-sr48", weight: 0.18 },
      { id: "tiger-mmj-a50c", weight: 0.2 },
      { id: "fuguang-316", weight: 0.22 },
      { id: "locknlock-straw", weight: 0.18 },
    ],
  },
  {
    category: "台灯", daily: 14, open: 0.3, report: 0.62, select: 0.52, cart: 0.58, pay: 0.62, concern: 0.95, concerns: [0.34, 0.33, 0.33],
    productWeights: [
      { id: "mijia-lamp-pro", weight: 0.24 },
      { id: "mijia-lamp-2-lite", weight: 0.22 },
      { id: "philips-xuantan", weight: 0.2 },
      { id: "panasonic-zhihao", weight: 0.16 },
      { id: "haishibao-oh13", weight: 0.18 },
    ],
  },
  {
    category: "充电宝", daily: 14, open: 0.44, report: 0.68, select: 0.56, cart: 0.64, pay: 0.64, concern: 0.94, concerns: [0.34, 0.34, 0.32],
    productWeights: [
      { id: "xiaomi-pb-20000", weight: 0.24 },
      { id: "xiaomi-mag-10000", weight: 0.2 },
      { id: "anker-737", weight: 0.14 },
      { id: "romoss-20000", weight: 0.24 },
      { id: "baseus-65w", weight: 0.18 },
    ],
  },
  {
    category: "雨伞", daily: 12, open: 0.36, report: 0.58, select: 0.52, cart: 0.7, pay: 0.68, concern: 0.95, concerns: [0.34, 0.34, 0.32],
    productWeights: [
      { id: "jiaoxia-auto", weight: 0.24 },
      { id: "tiantang-strong", weight: 0.22 },
      { id: "90fen-umbrella", weight: 0.2 },
      { id: "umb-90-long", weight: 0.14 },
      { id: "helenmon-3fold", weight: 0.2 },
    ],
  },
  {
    category: "键盘", daily: 10, open: 0.34, report: 0.7, select: 0.52, cart: 0.6, pay: 0.62, concern: 0.95, concerns: [0.34, 0.34, 0.32],
    productWeights: [
      { id: "logitech-k380", weight: 0.24 },
      { id: "logitech-k580", weight: 0.2 },
      { id: "logitech-mx-keys-mini", weight: 0.16 },
      { id: "keychron-k3", weight: 0.18 },
      { id: "langzhu-f75", weight: 0.22 },
    ],
  },
];

const SUN_PLAN: CategoryPlan[] = [
  {
    category: "太阳镜", daily: 26, open: 0.42, report: 0.68, select: 0.54, cart: 0.65, pay: 0.64, concern: 0.95, concerns: [0.33, 0.34, 0.33],
    productWeights: [
      { id: "sq-obsidian", weight: 3 },
      { id: "sq-black-classic", weight: 2 },
      { id: "cat-black", weight: 2 },
      { id: "round-gold", weight: 2 },
      { id: "sq-tortoise", weight: 2 },
      { id: "aviator-silver", weight: 2 },
      { id: "sq-cream", weight: 1.5 },
      { id: "cat-tortoise", weight: 1.5 },
      { id: "round-black", weight: 1.5 },
      { id: "sq-browline", weight: 1 },
      { id: "aviator-silver2", weight: 1 },
      { id: "sq-olive", weight: 1 },
      { id: "sq-sand", weight: 1 },
      { id: "round-tortoise", weight: 1 },
      { id: "oval-tortoise", weight: 1 },
      { id: "geo-gold", weight: 1 },
      { id: "cateye-cream", weight: 1 },
      { id: "brow-metal", weight: 1 },
      { id: "wrap-sport", weight: 1 },
      { id: "rect-slim", weight: 1 },
      { id: "oversize-demi", weight: 1.5 },
      { id: "cat-red", weight: 1 },
      { id: "geo-tortoise", weight: 1 },
      { id: "round-crystal", weight: 1 },
      { id: "aviator-gold", weight: 1 },
      { id: "oval-black", weight: 1 },
      { id: "round-amber", weight: 0.8 },
      { id: "aviator-black", weight: 0.8 },
      { id: "aviator-rose", weight: 0.8 },
      { id: "cateye-leopard", weight: 0.8 },
      { id: "oval-gold", weight: 0.8 },
      { id: "oval-cream", weight: 0.8 },
      { id: "oval-tiger", weight: 0.8 },
      { id: "geo-silver", weight: 0.8 },
      { id: "geo-black", weight: 0.8 },
      { id: "geo-cream", weight: 0.8 },
      { id: "wrap-white", weight: 0.8 },
      { id: "wrap-black", weight: 0.8 },
      { id: "wrap-red", weight: 0.8 },
      { id: "wrap-green", weight: 0.8 },
      { id: "over-tortoise", weight: 0.8 },
      { id: "over-black", weight: 0.8 },
      { id: "over-cream", weight: 0.8 },
      { id: "over-crystal", weight: 0.8 },
    ],
  },
];

type GapPlan = {
  storeId: string;
  productId: string;
  productName: string;
  field: string;
  perWeek: number;
  conditions: Record<string, unknown>;
  citedFields: string[];
  filledDaysAgo?: number;
};

const GAP_PLANS: GapPlan[] = [
  // —— 演示店铺：当前仍缺失的字段 ——
  { storeId: "store-bag", productId: "bag-299", productName: "90分 轻旅通勤双肩包 · 15.6英寸款", field: "内胆尺寸", perWeek: 32, conditions: { budgetMax: 300, usage: "装 15.6 英寸电脑" }, citedFields: ["最大电脑尺寸", "容量", "重量", "材质", "颜色"] },
  { storeId: "store-bag", productId: "bag-219", productName: "90分 轻旅通勤双肩包 · 14英寸款", field: "内胆尺寸", perWeek: 9, conditions: { budgetMax: 250, usage: "装 14 英寸电脑" }, citedFields: ["最大电脑尺寸", "容量", "重量", "材质", "颜色"] },
  { storeId: "store-bag", productId: "thermos-jnl-503", productName: "膳魔师 JNL-503 不锈钢保温杯 500ml", field: "杯口内径", perWeek: 39, conditions: { budgetMax: 200, usage: "日常通勤", preferences: ["长效保温", "好清洗"], required: [{ attr: "材质", value: "304不锈钢" }] }, citedFields: ["容量", "保温时长", "重量", "材质"] },
  { storeId: "store-bag", productId: "edifier-w820nb", productName: "漫步者 W820NB 双金标版 头戴式主动降噪耳机", field: "防水等级", perWeek: 23, conditions: { budgetMax: 500, usage: "日常通勤", preferences: ["降噪", "长续航"] }, citedFields: ["降噪深度", "续航", "重量", "蓝牙版本"] },
  { storeId: "store-bag", productId: "anker-737", productName: "Anker 安克 737 充电宝 24000mAh 140W", field: "接口类型", perWeek: 14, conditions: { budgetMax: 650, usage: "出差旅行", preferences: ["大容量", "快充"], required: [{ attr: "最大输出功率", value: 100, unit: "W" }] }, citedFields: ["电池容量", "最大输出功率", "重量", "可登机"] },
  // —— 演示店铺：已补录（预置 fills，用于前后对比和“重新预览原问题”） ——
  { storeId: "store-bag", productId: "mijia-lamp-2-lite", productName: "米家台灯 2 Lite", field: "色温范围", perWeek: 28, conditions: { budgetMax: 120, usage: "学生宿舍" }, citedFields: ["显色指数", "照度", "功率", "调光方式"], filledDaysAgo: 6 },
  { storeId: "store-bag", productId: "xiaomi-mag-10000", productName: "小米 磁吸无线充电宝 10000mAh", field: "接口类型", perWeek: 16, conditions: { budgetMax: 200, usage: "日常通勤", preferences: ["轻便", "磁吸"] }, citedFields: ["电池容量", "最大输出功率", "重量", "可登机"], filledDaysAgo: 4 },
  // —— 太阳镜样店 ——
  { storeId: "store-sun", productId: "sq-obsidian", productName: "Nimo 49 · 曜石黑", field: "镜框宽度", perWeek: 12, conditions: { budgetMax: 400, usage: "日常通勤", preferences: ["百搭"] }, citedFields: ["镜片宽度", "鼻梁宽度", "重量", "镜框材质"] },
];

const WEEKDAY_FACTOR = [1.28, 0.86, 0.95, 1.0, 1.02, 1.1, 1.36]; // 周日 … 周六

function clamp01(v: number): number {
  return Math.max(0.02, Math.min(0.98, v));
}

/** 步骤停留时长（秒）：min~max 均匀分布，可选长尾（用户走神 / 反复比较） */
function stepDelaySec(rand: () => number, min: number, max: number, mul: number, longTailProb: number, longMinSec: number, longMaxSec: number): number {
  let sec = min + rand() * (max - min);
  if (longTailProb > 0 && rand() < longTailProb) sec = longMinSec + rand() * (longMaxSec - longMinSec);
  return Math.max(1, Math.round(sec * mul));
}

export function seedMetrics(db: DatabaseSync) {
  const rand = mulberry32(20261230);
  const now = Date.now();
  const DAYS = 60;

  const insEvent = db.prepare(
    `INSERT OR IGNORE INTO events (id, store_id, session_id, product_id, type, env, config_version, experiment_group, payload, created_at)
     VALUES (?, ?, ?, ?, ?, 'demo', 1, 'demo', ?, ?)`,
  );
  const insReport = db.prepare(
    `INSERT OR IGNORE INTO reports (id, store_id, session_id, product_id, env, config_version, conditions, result, created_at)
     VALUES (?, ?, ?, ?, 'demo', 1, ?, ?, ?)`,
  );
  const insFill = db.prepare(`INSERT INTO fills (store_id, product_id, field, filled_at) VALUES (?, ?, ?, ?)`);

  let eventCount = 0;
  // 每个商品的顾虑标签计数：用“最大缺口”方式按权重轮流抽取，使每个商品的顾虑分布与设定权重几乎一致（避免小样本噪声）
  const concernCounts = new Map<string, [number, number, number]>();
  const pickConcern = (productId: string, w: [number, number, number]): number => {
    let c = concernCounts.get(productId);
    if (!c) {
      c = [0, 0, 0];
      concernCounts.set(productId, c);
    }
    const total = c[0] + c[1] + c[2];
    let best = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < 3; i++) {
      const score = w[i] * (total + 1) - c[i];
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    c[best]++;
    return best;
  };

  db.exec("BEGIN");
  try {
    const runStore = (storeId: string, plans: CategoryPlan[], prefix: string) => {
      for (let day = DAYS - 1; day >= 0; day--) {
        const windowStart = now - (day + 1) * DAY_MS;
        const windowEnd = now - day * DAY_MS;
        const dow = new Date(windowEnd).getDay();
        const growth = 1 + 0.22 * ((DAYS - 1 - day) / (DAYS - 1));
        let sessionSeq = 0;

        for (const plan of plans) {
          const noise = 0.86 + rand() * 0.28;
          const n = Math.max(1, Math.round(plan.daily * WEEKDAY_FACTOR[dow] * growth * noise));
          const picks = plan.productWeights.map((w) => ({ value: w.id, weight: w.weight }));
          for (let i = 0; i < n; i++) {
            sessionSeq++;
            const sessionId = `${prefix}-${day}-${sessionSeq}`;
            // 留出最多 12 分钟给后续步骤，避免时间戳越过“现在”
            const t0 = windowStart + rand() * Math.max(1000, windowEnd - windowStart - 12 * 60 * 1000);
            const productId = pickWeighted(rand, picks);
            const bias: ProductBias = PRODUCT_BIAS[productId] ?? {};
            const delayMul = bias.delayMul ?? 1;
            let t = t0;
            const ev = (type: string, payload: Record<string, unknown> = {}) => {
              insEvent.run(`ev-${storeId}-${sessionId}-${type}`, storeId, sessionId, productId, type, JSON.stringify(payload), new Date(t).toISOString());
              eventCount++;
            };

            ev("exposure");
            if (rand() < clamp01(plan.open * (bias.openMul ?? 1))) {
              t += stepDelaySec(rand, 8, 90, delayMul, 0.1, 60, 240) * 1000;
              ev("open");
              if (rand() < plan.concern) {
                t += stepDelaySec(rand, 5, 30, delayMul, 0, 0, 0) * 1000;
                const idx = pickConcern(productId, bias.concerns ?? plan.concerns);
                ev("select_concern", { concern: ["价格", "选择困难", "信息不足"][idx] });
              }
              if (rand() < clamp01(plan.report * (bias.reportMul ?? 1))) {
                t += stepDelaySec(rand, 15, 120, delayMul, 0.08, 180, 480) * 1000;
                ev("view_report", { status: "ok" });
                if (rand() < clamp01(plan.select * (bias.selectMul ?? 1))) {
                  t += stepDelaySec(rand, 20, 180, delayMul, 0, 0, 0) * 1000;
                  ev("select_spec", { simulated: true });
                  if (rand() < clamp01(plan.cart * (bias.cartMul ?? 1))) {
                    t += stepDelaySec(rand, 5, 45, delayMul, 0, 0, 0) * 1000;
                    ev("add_to_cart", { simulated: true });
                    if (rand() < clamp01(plan.pay * (bias.payMul ?? 1))) {
                      t += stepDelaySec(rand, 10, 90, delayMul, 0, 0, 0) * 1000;
                      ev("pay", { simulated: true });
                    }
                  }
                }
              }
            }
          }
        }
      }
    };

    runStore("store-bag", BAG_PLAN, "sb");
    runStore("store-sun", SUN_PLAN, "ss");

    // —— 报告（信息缺口）——
    let reportSeq = 0;
    const insertReportWindow = (plan: GapPlan, day: number) => {
      const n = Math.floor(plan.perWeek / 7) + (rand() < (plan.perWeek / 7) % 1 ? 1 : 0);
      const windowStart = now - (day + 1) * DAY_MS;
      for (let k = 0; k < n; k++) {
        reportSeq++;
        const ts = windowStart + rand() * DAY_MS;
        const sessionId = `rep-${plan.storeId}-${day}-${reportSeq}`;
        insReport.run(
          `rep-${plan.storeId}-${plan.productId}-${plan.field}-${reportSeq}`,
          plan.storeId,
          sessionId,
          plan.productId,
          JSON.stringify(plan.conditions),
          JSON.stringify({
            status: "ok",
            gaps: [{ productId: plan.productId, productName: plan.productName, field: plan.field }],
            citedFields: plan.citedFields,
            configVersion: 1,
          }),
          new Date(ts).toISOString(),
        );
      }
    };

    for (const plan of GAP_PLANS) {
      for (let day = DAYS - 1; day >= 0; day--) {
        if (plan.filledDaysAgo !== undefined && day < plan.filledDaysAgo) continue; // 补录之后不再产生该缺口
        insertReportWindow(plan, day);
      }
      if (plan.filledDaysAgo !== undefined) {
        insFill.run(plan.storeId, plan.productId, plan.field, new Date(now - plan.filledDaysAgo * DAY_MS - 2 * 3600 * 1000).toISOString());
      }
    }

    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }

  return { eventCount };
}
