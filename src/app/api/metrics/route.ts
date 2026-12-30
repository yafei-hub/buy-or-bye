import { NextRequest, NextResponse } from "next/server";
import { getActor, canAccessStore, canEdit, canPublish } from "@/lib/auth";
import { getStore, listEvents, listReports, listProducts, listCategories, listStores, getUsage, monthlyBudgetCents, getDb, getProduct } from "@/lib/db/repo-helpers";
import { computeMetrics, aggregateGaps, computeDaily, rankProducts, compareCategories, computeStepDurations, computeStepDurationsByProduct, diagnoseProducts } from "@/lib/events/metrics";

export const runtime = "nodejs";

type ReportResult = { gaps?: { productId: string; productName: string; field: string }[] };

function parseResult(r: string): ReportResult {
  try {
    return JSON.parse(r || "{}") as ReportResult;
  } catch {
    return {};
  }
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const storeRef = sp.get("store") ?? "";
  const days = Math.max(1, Math.min(90, Number(sp.get("days") ?? 7) || 7));
  const product = sp.get("product") ?? "";
  const category = sp.get("category") ?? "";

  const actor = await getActor();
  const store = storeRef ? getStore(storeRef) : undefined;
  if (!store) return NextResponse.json({ error: "store_not_found" }, { status: 404 });
  // 服务端按登录身份校验店铺权限：越权一律拒绝，不返回任何店铺字段
  if (!canAccessStore(actor, store)) {
    return NextResponse.json({ error: "forbidden", message: "无权访问该店铺数据" }, { status: 403 });
  }

  const env = store.kind === "demo" ? "demo" : "formal";
  const nowMs = Date.now();
  const DAY = 24 * 3600 * 1000;
  const fromIso = new Date(nowMs - days * DAY).toISOString();
  const prevFromIso = new Date(nowMs - 2 * days * DAY).toISOString();
  const allProducts = listProducts(store.id);
  const products = allProducts.filter((p) => (category ? p.category === category : true));
  const productIds = new Set(products.map((p) => p.id));

  const inScope = (e: { product_id: string }) => {
    if (product && e.product_id !== product) return false;
    if (category && e.product_id && !productIds.has(e.product_id)) return false;
    return true;
  };

  // 一次性取出“当前窗口 + 上一个等长窗口”的事件，用于计算环比
  const scopedEvents = listEvents({ storeId: store.id, env, fromIso: prevFromIso }).filter(inScope);
  const events = scopedEvents.filter((e) => e.created_at >= fromIso);
  const prevEvents = scopedEvents.filter((e) => e.created_at < fromIso);
  const metrics = computeMetrics(events);
  const prevMetrics = computeMetrics(prevEvents);
  const daily = computeDaily(events, days, nowMs);
  const byProduct = rankProducts(events, allProducts);
  const byCategory = compareCategories(events, allProducts);
  const previous = {
    exposureSessions: prevMetrics.exposureSessions,
    openSessions: prevMetrics.openSessions,
    openRate: prevMetrics.openRate,
    reportSessions: prevMetrics.reportSessions,
    reportSelectRate: prevMetrics.reportSelectRate,
    selectSessions: prevMetrics.selectSessions,
    addToCartSessions: prevMetrics.addToCartSessions,
  };

  const allReports = listReports({ storeId: store.id, env });
  let reports = allReports.filter((r) => r.created_at >= fromIso);
  if (product) reports = reports.filter((r) => r.product_id === product);
  else if (category) reports = reports.filter((r) => productIds.has(r.product_id));
  const gaps = aggregateGaps(reports).map((g) => {
    // 找到最近一条包含该缺口的报告，保留其原始条件用于“重新预览原问题”
    let sampleConditions: Record<string, unknown> = {};
    for (let i = reports.length - 1; i >= 0; i--) {
      const r = reports[i];
      const parsed = parseResult(r.result);
      if ((parsed.gaps ?? []).some((x) => x.productId === g.productId && x.field === g.field)) {
        try {
          sampleConditions = JSON.parse(r.conditions || "{}");
        } catch {
          sampleConditions = {};
        }
        break;
      }
    }
    return { ...g, sampleConditions };
  });

  const fills = getDb()
    .prepare("SELECT product_id, field, filled_at FROM fills WHERE store_id = ? ORDER BY filled_at DESC")
    .all(store.id) as unknown as { product_id: string; field: string; filled_at: string }[];

  // “当前缺失字段”只保留仍未补录的：已经补录过的字段只在历史报告与前后对比里出现
  const filledKeys = new Set(fills.map((f) => `${f.product_id}::${f.field}`));
  const currentGaps = gaps.filter((g) => !filledKeys.has(`${g.productId}::${g.field}`));

  // 全链路耗时（整体 + 按商品）与逐商品转化诊断
  const durations = computeStepDurations(events);
  const scopedProductIds = products.map((p) => p.id);
  const durationsByProduct = computeStepDurationsByProduct(events, scopedProductIds);
  const diagnostics = diagnoseProducts(
    events,
    products.map((p) => ({ id: p.id, name: p.name, category: p.category })),
    currentGaps.map((g) => ({ productId: g.productId, field: g.field })),
  );

  // 补录前后“未回答比例”对比：以补录时刻为中心，前后各取相同长度的时间窗口（7 天）
  const WINDOW = 7 * 24 * 3600 * 1000;
  const fillComparisons = fills.map((f) => {
    const t = Date.parse(f.filled_at);
    const beforeFrom = t - WINDOW;
    const afterTo = t + WINDOW;
    const relevant = allReports.filter((r) => r.product_id === f.product_id);
    const isMissing = (r: (typeof allReports)[number]) => (parseResult(r.result).gaps ?? []).some((x) => x.productId === f.product_id && x.field === f.field);
    const before = relevant.filter((r) => {
      const rt = Date.parse(r.created_at);
      return rt >= beforeFrom && rt < t;
    });
    const after = relevant.filter((r) => {
      const rt = Date.parse(r.created_at);
      return rt >= t && rt < afterTo;
    });
    const missingBefore = before.filter(isMissing).length;
    const missingAfter = after.filter(isMissing).length;
    // 原问题条件：优先取补录前最近一条带该缺口的报告，其次取该商品任意报告
    let sampleConditions: Record<string, unknown> = {};
    const candidates = [...before].reverse().filter(isMissing).concat([...relevant].reverse());
    for (const r of candidates) {
      try {
        const c = JSON.parse(r.conditions || "{}") as Record<string, unknown>;
        if (Object.keys(c).length) {
          sampleConditions = c;
          break;
        }
      } catch {
        /* ignore */
      }
    }
    return {
      productId: f.product_id,
      productName: getProduct(f.product_id)?.name ?? f.product_id,
      field: f.field,
      filledAt: f.filled_at,
      sampleConditions,
      before: { missing: missingBefore, total: before.length, ratio: before.length ? missingBefore / before.length : null },
      after: { missing: missingAfter, total: after.length, ratio: after.length ? missingAfter / after.length : null },
    };
  });

  const usage = getUsage(store.id);
  const storeRow = { id: store.id, name: store.name, brand_name: store.brand_name, kind: store.kind, version: store.version, entry_enabled: store.entry_enabled };

  return NextResponse.json({
    store: storeRow,
    env,
    role: actor.role,
    permissions: { canEdit: canEdit(actor, store), canPublish: canPublish(actor, store) },
    metrics,
    daily,
    byProduct,
    byCategory,
    previous,
    durations,
    durationsByProduct,
    diagnostics,
    gaps: currentGaps,
    fills,
    fillComparisons,
    reportCount: reports.length,
    usage: { ...usage, limit_cents: monthlyBudgetCents() },
    orderPermission: false, // 首版未接入订单权限：支付指标显示“未接入”
    products: allProducts.map((p) => ({ id: p.id, name: p.name, category: p.category })),
    categories: listCategories(store.id).map((c) => c.name),
    stores: listStores()
      .filter((s) => (actor.role === "visitor" ? s.kind === "demo" : s.id === actor.storeId))
      .map((s) => ({ id: s.id, name: s.name })),
  });
}
