import type { StoredEvent, StoredReport } from "../db/repo";

export type Metrics = {
  exposureSessions: number;
  openSessions: number;
  reportSessions: number;
  selectSessions: number;
  addToCartSessions: number;
  /** 入口开启率 = 打开会话数 ÷ 入口曝光会话数 */
  openRate: number | null;
  /** 报告选择率 = 查看报告后选择推荐规格的会话数 ÷ 查看报告会话数 */
  reportSelectRate: number | null;
  funnel: { key: string; label: string; sessions: number }[];
  concerns: { label: string; count: number; pct: number }[];
  concernTotal: number;
};

const CONCERN_ORDER = ["价格", "选择困难", "信息不足"];

/**
 * 指标口径（PRD 第 11 页）：
 * - 同一事件 ID 只计一次；
 * - 会话维度去重：同一会话多次触发只算一次；
 * - 分母为 0 时返回 null（页面显示“暂无数据”）。
 */
export function computeMetrics(rawEvents: StoredEvent[]): Metrics {
  const seen = new Set<string>();
  const events = rawEvents.filter((e) => {
    if (seen.has(e.id)) return false;
    seen.add(e.id);
    return true;
  });

  const sessionsOf = (type: string) => new Set(events.filter((e) => e.type === type).map((e) => e.session_id));
  const exposure = sessionsOf("exposure");
  const open = sessionsOf("open");
  const report = sessionsOf("view_report");
  const select = sessionsOf("select_spec");
  const cart = sessionsOf("add_to_cart");

  let reportSelected = 0;
  for (const s of report) if (select.has(s)) reportSelected++;

  const concernsMap = new Map<string, number>();
  for (const e of events) {
    if (e.type !== "select_concern") continue;
    let label = "其他";
    try {
      const p = JSON.parse(e.payload || "{}") as { concern?: string };
      if (p.concern) label = p.concern;
    } catch {
      /* ignore */
    }
    concernsMap.set(label, (concernsMap.get(label) ?? 0) + 1);
  }
  const concernTotal = [...concernsMap.values()].reduce((a, b) => a + b, 0);
  const labels = [...CONCERN_ORDER.filter((l) => concernsMap.has(l)), ...[...concernsMap.keys()].filter((l) => !CONCERN_ORDER.includes(l))];
  const concerns = labels.map((label) => {
    const count = concernsMap.get(label) ?? 0;
    return { label, count, pct: concernTotal ? Math.round((count / concernTotal) * 100) : 0 };
  });

  return {
    exposureSessions: exposure.size,
    openSessions: open.size,
    reportSessions: report.size,
    selectSessions: select.size,
    addToCartSessions: cart.size,
    openRate: exposure.size ? open.size / exposure.size : null,
    reportSelectRate: report.size ? reportSelected / report.size : null,
    funnel: [
      { key: "exposure", label: "入口曝光", sessions: exposure.size },
      { key: "open", label: "打开导购", sessions: open.size },
      { key: "view_report", label: "查看报告", sessions: report.size },
      { key: "select_spec", label: "选择规格", sessions: select.size },
      { key: "add_to_cart", label: "加购成功（模拟）", sessions: cart.size },
    ],
    concerns,
    concernTotal,
  };
}

/* ------------------------------ 趋势 / 排行 / 品类对比 ------------------------------ */

function dedupeEvents(rawEvents: StoredEvent[]): StoredEvent[] {
  const seen = new Set<string>();
  return rawEvents.filter((e) => {
    if (seen.has(e.id)) return false;
    seen.add(e.id);
    return true;
  });
}

function localDateKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export type DailyPoint = {
  date: string;
  exposure: number;
  open: number;
  viewReport: number;
  selectSpec: number;
  openRate: number | null;
};

/** 按自然日统计（最近 days 天，含今天；没有数据的日期补 0） */
export function computeDaily(rawEvents: StoredEvent[], days: number, now = Date.now()): DailyPoint[] {
  const events = dedupeEvents(rawEvents);
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) keys.push(localDateKey(new Date(now - i * 24 * 3600 * 1000)));
  const buckets = new Map<string, { ex: Set<string>; op: Set<string>; rp: Set<string>; sl: Set<string> }>();
  for (const k of keys) buckets.set(k, { ex: new Set(), op: new Set(), rp: new Set(), sl: new Set() });
  for (const e of events) {
    const b = buckets.get(localDateKey(new Date(e.created_at)));
    if (!b) continue;
    if (e.type === "exposure") b.ex.add(e.session_id);
    else if (e.type === "open") b.op.add(e.session_id);
    else if (e.type === "view_report") b.rp.add(e.session_id);
    else if (e.type === "select_spec") b.sl.add(e.session_id);
  }
  return keys.map((k) => {
    const b = buckets.get(k)!;
    return {
      date: k,
      exposure: b.ex.size,
      open: b.op.size,
      viewReport: b.rp.size,
      selectSpec: b.sl.size,
      openRate: b.ex.size ? b.op.size / b.ex.size : null,
    };
  });
}

export type ProductStat = {
  productId: string;
  name: string;
  category: string;
  exposure: number;
  open: number;
  viewReport: number;
  selectSpec: number;
  openRate: number | null;
  reportSelectRate: number | null;
};

/** 商品表现排行（按打开会话数降序） */
export function rankProducts(rawEvents: StoredEvent[], products: { id: string; name: string; category: string }[]): ProductStat[] {
  const events = dedupeEvents(rawEvents);
  type B = { ex: Set<string>; op: Set<string>; rp: Set<string>; sl: Set<string> };
  const map = new Map<string, B>();
  const bucket = (id: string): B => {
    let b = map.get(id);
    if (!b) {
      b = { ex: new Set(), op: new Set(), rp: new Set(), sl: new Set() };
      map.set(id, b);
    }
    return b;
  };
  for (const e of events) {
    if (!e.product_id) continue;
    if (e.type === "exposure") bucket(e.product_id).ex.add(e.session_id);
    else if (e.type === "open") bucket(e.product_id).op.add(e.session_id);
    else if (e.type === "view_report") bucket(e.product_id).rp.add(e.session_id);
    else if (e.type === "select_spec") bucket(e.product_id).sl.add(e.session_id);
  }
  const stats: ProductStat[] = [];
  for (const p of products) {
    const b = map.get(p.id);
    if (!b || b.ex.size === 0) continue;
    let selected = 0;
    for (const s of b.rp) if (b.sl.has(s)) selected++;
    stats.push({
      productId: p.id,
      name: p.name,
      category: p.category,
      exposure: b.ex.size,
      open: b.op.size,
      viewReport: b.rp.size,
      selectSpec: b.sl.size,
      openRate: b.ex.size ? b.op.size / b.ex.size : null,
      reportSelectRate: b.rp.size ? selected / b.rp.size : null,
    });
  }
  return stats.sort((a, b) => b.open - a.open || b.exposure - a.exposure);
}

export type CategoryStat = {
  category: string;
  exposure: number;
  open: number;
  openRate: number | null;
  viewReport: number;
  selectSpec: number;
  reportSelectRate: number | null;
};

/** 品类对比：各品类的开启率与报告选择率 */
export function compareCategories(rawEvents: StoredEvent[], products: { id: string; category: string }[]): CategoryStat[] {
  const catOf = new Map(products.map((p) => [p.id, p.category]));
  const events = dedupeEvents(rawEvents);
  type B = { ex: Set<string>; op: Set<string>; rp: Set<string>; sl: Set<string> };
  const map = new Map<string, B>();
  for (const e of events) {
    const cat = catOf.get(e.product_id);
    if (!cat) continue;
    let b = map.get(cat);
    if (!b) {
      b = { ex: new Set(), op: new Set(), rp: new Set(), sl: new Set() };
      map.set(cat, b);
    }
    if (e.type === "exposure") b.ex.add(e.session_id);
    else if (e.type === "open") b.op.add(e.session_id);
    else if (e.type === "view_report") b.rp.add(e.session_id);
    else if (e.type === "select_spec") b.sl.add(e.session_id);
  }
  const out: CategoryStat[] = [];
  for (const [category, b] of map) {
    let selected = 0;
    for (const s of b.rp) if (b.sl.has(s)) selected++;
    out.push({
      category,
      exposure: b.ex.size,
      open: b.op.size,
      openRate: b.ex.size ? b.op.size / b.ex.size : null,
      viewReport: b.rp.size,
      selectSpec: b.sl.size,
      reportSelectRate: b.rp.size ? selected / b.rp.size : null,
    });
  }
  return out.sort((a, b) => b.exposure - a.exposure);
}

export type GapAggregate = { productId: string; productName: string; field: string; count: number; lastAt: string };

/** 从报告中聚合信息缺口（按商品 + 字段） */
export function aggregateGaps(reports: StoredReport[]): GapAggregate[] {
  const map = new Map<string, GapAggregate>();
  for (const r of reports) {
    let parsed: { gaps?: { productId: string; productName: string; field: string }[] } = {};
    try {
      parsed = JSON.parse(r.result || "{}");
    } catch {
      continue;
    }
    for (const g of parsed.gaps ?? []) {
      const key = `${g.productId}::${g.field}`;
      const cur = map.get(key);
      if (cur) {
        cur.count++;
        if (r.created_at > cur.lastAt) cur.lastAt = r.created_at;
      } else {
        map.set(key, { productId: g.productId, productName: g.productName, field: g.field, count: 1, lastAt: r.created_at });
      }
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

/* ------------------------------ 全链路耗时 & 商品转化诊断 ------------------------------ */

export type StepKey = "open" | "report" | "select" | "cart" | "pay";

export const STEP_DEFS: { step: StepKey; from: string; to: string; label: string }[] = [
  { step: "open", from: "exposure", to: "open", label: "曝光 → 打开导购" },
  { step: "report", from: "open", to: "view_report", label: "打开导购 → 查看报告" },
  { step: "select", from: "view_report", to: "select_spec", label: "查看报告 → 选择规格" },
  { step: "cart", from: "select_spec", to: "add_to_cart", label: "选择规格 → 加入购物车" },
  { step: "pay", from: "add_to_cart", to: "pay", label: "加入购物车 → 模拟支付" },
];

export const FUNNEL_STEP_LABELS: { key: StepKey; label: string; event: string }[] = [
  { key: "open", label: "打开导购", event: "open" },
  { key: "report", label: "查看报告", event: "view_report" },
  { key: "select", label: "选择规格", event: "select_spec" },
  { key: "cart", label: "加入购物车", event: "add_to_cart" },
  { key: "pay", label: "模拟支付", event: "pay" },
];

export type StepDuration = {
  step: StepKey;
  label: string;
  from: string;
  to: string;
  samples: number;
  /** 到达该步骤（即发生过 to 事件）的会话数 */
  toSessions: number;
  avgSec: number | null;
  medianSec: number | null;
};

export type DurationSummary = {
  steps: StepDuration[];
  totals: { key: "to_cart" | "to_pay"; label: string; samples: number; avgSec: number | null; medianSec: number | null }[];
};

type Timeline = Partial<Record<string, number>>;

function buildTimelines(rawEvents: StoredEvent[], keyOf: (e: StoredEvent) => string): Map<string, Timeline> {
  const map = new Map<string, Timeline>();
  for (const e of dedupeEvents(rawEvents)) {
    const t = Date.parse(e.created_at);
    if (Number.isNaN(t)) continue;
    const key = keyOf(e);
    let m = map.get(key);
    if (!m) {
      m = {};
      map.set(key, m);
    }
    const prev = m[e.type];
    if (prev === undefined || t < prev) m[e.type] = t;
  }
  return map;
}

function statsOf(values: number[]): { samples: number; avgSec: number | null; medianSec: number | null } {
  if (!values.length) return { samples: 0, avgSec: null, medianSec: null };
  const sorted = [...values].sort((a, b) => a - b);
  const avg = values.reduce((s, v) => s + v, 0) / values.length;
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return { samples: values.length, avgSec: Math.round(avg), medianSec: Math.round(median) };
}

function durationsFromTimelines(timelines: Iterable<Timeline>): DurationSummary {
  const buckets: Record<string, number[]> = {};
  const toCount: Record<string, number> = {};
  for (const d of STEP_DEFS) {
    buckets[d.step] = [];
    toCount[d.step] = 0;
  }
  const toCart: number[] = [];
  const toPay: number[] = [];
  for (const m of timelines) {
    for (const d of STEP_DEFS) {
      const a = m[d.from];
      const b = m[d.to];
      if (b !== undefined) toCount[d.step]++;
      if (a !== undefined && b !== undefined && b >= a) buckets[d.step].push((b - a) / 1000);
    }
    if (m.exposure !== undefined && m.add_to_cart !== undefined && m.add_to_cart >= m.exposure) toCart.push((m.add_to_cart - m.exposure) / 1000);
    if (m.exposure !== undefined && m.pay !== undefined && m.pay >= m.exposure) toPay.push((m.pay - m.exposure) / 1000);
  }
  return {
    steps: STEP_DEFS.map((d) => ({ step: d.step, label: d.label, from: d.from, to: d.to, toSessions: toCount[d.step], ...statsOf(buckets[d.step]) })),
    totals: [
      { key: "to_cart", label: "曝光 → 加入购物车", ...statsOf(toCart) },
      { key: "to_pay", label: "曝光 → 模拟支付", ...statsOf(toPay) },
    ],
  };
}

/** 整体：各相邻步骤的平均 / 中位耗时（秒），按会话配对，事件重复不重复计 */
export function computeStepDurations(rawEvents: StoredEvent[]): DurationSummary {
  return durationsFromTimelines(buildTimelines(rawEvents, (e) => e.session_id).values());
}

/** 按商品拆分的步骤耗时 */
export function computeStepDurationsByProduct(rawEvents: StoredEvent[], productIds?: string[]): Record<string, DurationSummary> {
  const set = productIds ? new Set(productIds) : null;
  const byProduct = new Map<string, StoredEvent[]>();
  for (const e of dedupeEvents(rawEvents)) {
    if (!e.product_id) continue;
    if (set && !set.has(e.product_id)) continue;
    const list = byProduct.get(e.product_id);
    if (list) list.push(e);
    else byProduct.set(e.product_id, [e]);
  }
  const out: Record<string, DurationSummary> = {};
  for (const [pid, list] of byProduct) {
    out[pid] = durationsFromTimelines(buildTimelines(list, (e) => e.session_id).values());
  }
  return out;
}

export type StepRate = {
  step: StepKey;
  label: string;
  fromLabel: string;
  fromSessions: number;
  toSessions: number;
  rate: number | null;
};

export type ProductDiagnosis = {
  productId: string;
  name: string;
  category: string;
  sessions: { exposure: number; open: number; viewReport: number; selectSpec: number; addToCart: number; pay: number };
  steps: StepRate[];
  bottleneck: { step: StepKey; label: string; rate: number; categoryAvgRate: number | null } | null;
  mainConcern: { label: string; count: number; pct: number } | null;
  concerns: { label: string; count: number; pct: number }[];
  avgSeconds: { toCart: number | null; toPay: number | null; medianToPay: number | null };
  gapFields: string[];
  reason: { kind: "price" | "info" | "choice" | "weak" | "smooth"; text: string };
  suggestion: string;
  needsAttention: boolean;
};

type StepSets = Record<string, Set<string>>;

function emptySets(): StepSets {
  return { exposure: new Set(), open: new Set(), view_report: new Set(), select_spec: new Set(), add_to_cart: new Set(), pay: new Set() };
}

function computeStepRates(sets: StepSets): StepRate[] {
  const out: StepRate[] = [];
  let prevSessions = sets.exposure;
  let prevLabel = "入口曝光";
  for (const s of FUNNEL_STEP_LABELS) {
    const cur = sets[s.event] ?? new Set<string>();
    let fromPrev = 0;
    for (const sid of cur) if (prevSessions.has(sid)) fromPrev++;
    out.push({
      step: s.key,
      label: `${prevLabel} → ${s.label}`,
      fromLabel: prevLabel,
      fromSessions: prevSessions.size,
      toSessions: fromPrev,
      rate: prevSessions.size ? fromPrev / prevSessions.size : null,
    });
    prevSessions = cur;
    prevLabel = s.label;
  }
  return out;
}

function pctText(r: number): string {
  return `${Math.round(r * 100)}%`;
}

/**
 * 逐商品转化诊断：
 * - 每步会话数 / 转化率（要求前后两步在同一会话内都发生）；
 * - 最大阻碍环节（转化率最低且样本足够的步骤），并与同品类均值比较；
 * - 主要顾虑标签、决策耗时、缺口字段；
 * - 按规则推断犹豫原因（价格 / 信息不足 / 选择困难 / 转化偏弱 / 顺畅）并给出建议。
 */
export function diagnoseProducts(
  rawEvents: StoredEvent[],
  products: { id: string; name: string; category: string }[],
  gaps: { productId: string; field: string }[] = [],
): ProductDiagnosis[] {
  const events = dedupeEvents(rawEvents);
  const productMap = new Map(products.map((p) => [p.id, p]));
  const perProduct = new Map<string, StepSets>();
  const perCategory = new Map<string, StepSets>();
  const concernCount = new Map<string, Map<string, number>>();
  const setFor = (map: Map<string, StepSets>, key: string): StepSets => {
    let s = map.get(key);
    if (!s) {
      s = emptySets();
      map.set(key, s);
    }
    return s;
  };
  for (const e of events) {
    const p = productMap.get(e.product_id);
    if (!p) continue;
    if (e.type in emptySets()) {
      setFor(perProduct, p.id)[e.type].add(e.session_id);
      setFor(perCategory, p.category)[e.type].add(e.session_id);
    }
    if (e.type === "select_concern") {
      let label = "其他";
      try {
        const parsed = JSON.parse(e.payload || "{}") as { concern?: string };
        if (parsed.concern) label = parsed.concern;
      } catch {
        /* ignore */
      }
      let cm = concernCount.get(p.id);
      if (!cm) {
        cm = new Map();
        concernCount.set(p.id, cm);
      }
      cm.set(label, (cm.get(label) ?? 0) + 1);
    }
  }

  const categoryRates = new Map<string, StepRate[]>();
  for (const [cat, sets] of perCategory) categoryRates.set(cat, computeStepRates(sets));

  const durationsByProduct = computeStepDurationsByProduct(events);
  const gapMap = new Map<string, string[]>();
  for (const g of gaps) {
    const list = gapMap.get(g.productId) ?? [];
    if (!list.includes(g.field)) list.push(g.field);
    gapMap.set(g.productId, list);
  }

  const result: ProductDiagnosis[] = [];
  for (const p of products) {
    const sets = perProduct.get(p.id);
    if (!sets || sets.exposure.size === 0) continue;
    const steps = computeStepRates(sets);
    const catRates = categoryRates.get(p.category) ?? [];

    // 最大阻碍环节：在样本足够（前一步会话 ≥ 12）的步骤中，找“比同品类均值低得最多”的一步；
    // 没有品类均值时按绝对转化率与 45% 的差距衡量。
    let bottleneck: ProductDiagnosis["bottleneck"] = null;
    let maxShortfall = -Infinity;
    for (const st of steps) {
      if (st.fromSessions < 12 || st.rate === null) continue;
      const cat = catRates.find((c) => c.step === st.step)?.rate ?? null;
      const shortfall = cat !== null ? cat - st.rate : 0.45 - st.rate;
      if (shortfall > maxShortfall || (shortfall === maxShortfall && bottleneck && st.rate < bottleneck.rate)) {
        maxShortfall = shortfall;
        bottleneck = { step: st.step, label: st.label, rate: st.rate, categoryAvgRate: cat };
      }
    }
    // 明显偏弱：最大阻碍环节比品类均值低 15 个百分点以上（无品类均值时低于 45% 且差距 ≥15 个百分点）
    const weak = !!bottleneck && maxShortfall >= 0.15;

    // 顾虑分布
    const cm = concernCount.get(p.id) ?? new Map<string, number>();
    const totalConcerns = [...cm.values()].reduce((s, v) => s + v, 0);
    const concerns = [...cm.entries()]
      .map(([label, count]) => ({ label, count, pct: totalConcerns ? count / totalConcerns : 0 }))
      .sort((a, b) => b.count - a.count);
    const mainConcern = concerns[0] ?? null;

    const gapFields = gapMap.get(p.id) ?? [];
    const dur = durationsByProduct[p.id];
    const toCart = dur?.totals.find((t) => t.key === "to_cart");
    const toPay = dur?.totals.find((t) => t.key === "to_pay");

    // 规则推断原因：顾虑占比需要足够样本（≥5 条）且 ≥45% 才作为主因；否则看是否明显偏弱
    const confident = !!mainConcern && mainConcern.count >= 5 && mainConcern.pct >= 0.45;
    let kind: ProductDiagnosis["reason"]["kind"];
    let text: string;
    if (confident && mainConcern && mainConcern.label === "价格") {
      kind = "price";
      text = `价格犹豫：${pctText(mainConcern.pct)} 的顾虑集中在价格${weak && bottleneck ? `，最大流失在「${bottleneck.label}」（转化 ${pctText(bottleneck.rate)}）` : ""}`;
    } else if (confident && mainConcern && mainConcern.label === "选择困难") {
      kind = "choice";
      text = `选择困难：${pctText(mainConcern.pct)} 的顾虑是在多个款式间比较${weak && bottleneck ? `，最大流失在「${bottleneck.label}」` : ""}`;
    } else if ((confident && mainConcern && mainConcern.label === "信息不足") || (gapFields.length > 0 && weak)) {
      kind = "info";
      text = `信息不足：${confident && mainConcern && mainConcern.label === "信息不足" ? `${pctText(mainConcern.pct)} 的顾虑是资料看不懂/不全` : "存在资料缺口"}${gapFields.length ? `，缺少「${gapFields.join("、")}」` : ""}${weak && bottleneck ? `；最大流失在「${bottleneck.label}」` : ""}`;
    } else if (weak && bottleneck) {
      kind = "weak";
      text = `转化偏弱：最大流失在「${bottleneck.label}」（转化 ${pctText(bottleneck.rate)}${bottleneck.categoryAvgRate !== null ? `，品类均值 ${pctText(bottleneck.categoryAvgRate)}` : ""}，明显低于同类商品）`;
    } else {
      kind = "smooth";
      text = "转化顺畅：主要步骤转化不低于品类均值，用户顾虑较分散";
    }

    const suggestions: Record<ProductDiagnosis["reason"]["kind"], string> = {
      price: "在详情页说明价格构成与售后保障，或考虑组合装、限时券等方式降低价格门槛",
      info: gapFields.length ? `补充商品资料：${gapFields.join("、")}（写上数值与来源），发布后重新预览原问题` : "补充买家关心的参数与来源，减少“待确认”",
      choice: "强化决策卡对比（突出首选理由、缺点与价差），或在导购中减少同质款式",
      weak: bottleneck ? `围绕「${bottleneck.label}」排查：该步骤的文案、按钮与等待时间` : "检查该商品资料与入口配置",
      smooth: "保持当前资料与导购策略，可作为同品类参考样板",
    };

    result.push({
      productId: p.id,
      name: p.name,
      category: p.category,
      sessions: {
        exposure: sets.exposure.size,
        open: sets.open.size,
        viewReport: sets.view_report.size,
        selectSpec: sets.select_spec.size,
        addToCart: sets.add_to_cart.size,
        pay: sets.pay.size,
      },
      steps,
      bottleneck,
      mainConcern,
      concerns,
      avgSeconds: {
        toCart: toCart?.avgSec ?? null,
        toPay: toPay?.avgSec ?? null,
        medianToPay: toPay?.medianSec ?? null,
      },
      gapFields,
      reason: { kind, text },
      suggestion: suggestions[kind],
      needsAttention: kind === "price" || kind === "info" || kind === "choice" || kind === "weak",
    });
  }
  return result.sort((a, b) => b.sessions.exposure - a.sessions.exposure);
}
