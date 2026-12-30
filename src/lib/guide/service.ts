import { nowIso } from "../db";
import { getStore, getProduct, listProducts, getCategoryByName, insertReport, tryCharge, getUsage, monthlyBudgetCents } from "../db/repo";
import {
  decide,
  clarifyQuestions,
  normalizeConditions,
  allowedCandidateIds,
  type Condition,
  type DecisionResult,
  type ClarifyQuestion,
} from "../decision/engine";
import { getProvider, providerCostCents, type BoardReport, type ProviderOutput } from "../ai";

export const FACT_ANSWER_SOURCE_PREFIX = "商品资料";

export type ConcernResponse =
  | { type: "fact"; answer: string; source: string }
  | { type: "clarify"; questions: ClarifyQuestion[]; reason?: string };

export type FaultKind = "timeout" | "invalid" | "budget";

export type BoardResponse = {
  type: "board";
  result: DecisionResult;
  report: BoardReport | null;
  degradedReason?: "budget" | "timeout" | "invalid" | "error";
  degradedMessage?: string;
  comparison: DecisionResult["comparison"];
  usage: { cost_cents: number; calls: number; limit_cents: number };
};

function timeoutMs(): number {
  const v = Number(process.env.BB_GUIDE_TIMEOUT_MS ?? 8000);
  return Number.isFinite(v) && v > 0 ? v : 8000;
}

/** 把商品属性拼成可读文本 */
function attrValueText(v: { value: number | string; unit?: string; source?: string }): string {
  return `${v.value}${v.unit ?? ""}`;
}

/**
 * B02：判断是不是“简单事实问题”。是则直接答，否则返回需要追问的问题。
 * 只回答有来源的商品资料，不编造。
 */
export function answerConcern(storeId: string, productId: string, message: string): ConcernResponse {
  const product = getProduct(productId);
  const store = getStore(storeId);
  if (!product || !store || product.store_id !== storeId) {
    return { type: "clarify", questions: [], reason: "not_found" };
  }
  const text = (message ?? "").trim();
  const category = getCategoryByName(storeId, product.category);
  const storeProducts = listProducts(storeId, true).filter((p) => p.category === product.category);

  // 识别用户提到的商品（当前商品或同店其他款）
  const named = storeProducts.find((p) => {
    const short = p.name.split("·")[0].trim();
    return (p.id === product.id && text.includes(p.name)) || (text.includes(p.name)) || (short.length >= 2 && text.includes(short));
  });
  const byColor =
    named ??
    storeProducts.find((p) => {
      const c = p.attrs["颜色"] ?? p.attrs["镜框颜色"];
      if (!c || typeof c.value !== "string") return false;
      const chars = [...c.value].filter((ch) => !"色款式的".includes(ch));
      return chars.some((ch) => text.includes(ch));
    });
  const mentioned = byColor ?? storeProducts.find((p) => p.style && text.includes(p.style));
  const target = mentioned ?? product;

  // 价格类事实问题
  if (/多少钱|价格|几块|多贵|什么价|售价|价钱/.test(text)) {
    return {
      type: "fact",
      answer: `${target.name} 售价 ¥${target.price_cents / 100}${target.spec_label ? `（${target.spec_label}）` : ""}，当前${target.stock_status === "in_stock" ? "有货" : "缺货"}。`,
      source: `${FACT_ANSWER_SOURCE_PREFIX} · 商家价格表（${target.source}）`,
    };
  }

  // 参数类事实问题：消息里出现了某个属性名
  for (const def of category?.attrs ?? []) {
    if (text.includes(def.name)) {
      const v = target.attrs[def.name];
      if (v && v.value !== "" && v.value !== null && v.value !== undefined) {
        return {
          type: "fact",
          answer: `${target.name} 的${def.name}为 ${attrValueText(v)}${v.source ? `（来源：${v.source}）` : ""}。`,
          source: `${FACT_ANSWER_SOURCE_PREFIX} · ${v.source ?? "商家资料"}`,
        };
      }
      return {
        type: "fact",
        answer: `商品资料里暂时没有「${target.name}」的${def.name}信息，建议咨询商家客服确认。`,
        source: `${FACT_ANSWER_SOURCE_PREFIX} · 资料缺失，未作推测`,
      };
    }
  }

  // 其他：需要权衡 → 先澄清
  const questions = clarifyQuestions(category, {});
  return { type: "clarify", questions };
}

function validateProviderOutput(out: ProviderOutput | null | undefined, result: DecisionResult): out is ProviderOutput {
  if (!out || !Array.isArray(out.personas) || out.personas.length !== 3) return false;
  const keys = out.personas.map((p) => p.key).sort().join(",");
  if (keys !== "le,li,qian") return false;
  if (!out.personas.every((p) => typeof p.line === "string" && p.line.trim().length > 0)) return false;
  if (typeof out.suggestionTitle !== "string" || !out.suggestionTitle.trim()) return false;
  if (out.recommendedId !== undefined && out.recommendedId !== null && !allowedCandidateIds(result).includes(out.recommendedId)) {
    return false;
  }
  return true;
}

export type BoardArgs = {
  storeId: string;
  productId: string;
  conditions: Condition;
  sessionId?: string;
  /** 仅演示环境使用：故障演练（T05） */
  fault?: FaultKind;
  /** 传入 true 时不写报告、不扣费（例如商家后台预览） */
  preview?: boolean;
};

export async function runBoard(args: BoardArgs): Promise<BoardResponse> {
  const db = { store: getStore(args.storeId), product: getProduct(args.productId) };
  const store = db.store;
  const product = db.product;
  if (!store || !product || product.store_id !== args.storeId) {
    throw new Error("NOT_FOUND");
  }
  const category = getCategoryByName(args.storeId, product.category);
  const candidates = listProducts(args.storeId, true).filter((p) => p.category === product.category);
  const conditions = normalizeConditions(category, args.conditions ?? {});
  const result = decide(candidates, category, conditions);
  const usageBefore = getUsage(args.storeId);

  const baseUsage = { ...usageBefore, limit_cents: monthlyBudgetCents() };
  const degraded = (reason: BoardResponse["degradedReason"], message: string): BoardResponse => ({
    type: "board",
    result,
    report: null,
    degradedReason: reason,
    degradedMessage: message,
    comparison: result.comparison,
    usage: baseUsage,
  });

  const provider = getProvider();
  const cost = providerCostCents();

  // 预算控制：达到上限后停用生成，保留规则比较
  let charged = false;
  if (args.fault === "budget") {
    charged = false;
  } else if (!args.preview) {
    charged = tryCharge(args.storeId, cost);
  }
  if (args.fault === "budget" || (!args.preview && !charged)) {
    return degraded("budget", "本月模型预算已用完，已停用生成，继续为你提供参数对比。");
  }

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let report: BoardReport | null = null;
  let degradedReason: BoardResponse["degradedReason"];
  let degradedMessage = "";

  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error("TIMEOUT"));
      }, timeoutMs());
    });
    let call: Promise<ProviderOutput>;
    if (args.fault === "timeout") {
      call = new Promise<ProviderOutput>(() => {
        /* 永不返回，等待超时 */
      });
    } else if (args.fault === "invalid") {
      call = provider.generate(
        {
          store,
          category,
          currentProduct: product,
          // 故意污染结果：让“模型”推荐一个不存在的商品
          result: {
            ...result,
            primary: result.primary
              ? {
                  ...result.primary,
                  product: { ...result.primary.product, id: "model-invented-id" },
                }
              : result.primary,
          },
        },
        controller.signal,
      );
    } else {
      call = provider.generate({ store, category, currentProduct: product, result }, controller.signal);
    }
    const out = await Promise.race([call, timeout]);
    if (validateProviderOutput(out, result)) {
      report = { ...out, provider: provider.name };
    } else {
      degradedReason = "invalid";
      degradedMessage = "模型返回的结果没有通过校验已拦截，已退回原始参数表。";
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg === "TIMEOUT") {
      degradedReason = "timeout";
      degradedMessage = "生成超过等待时间，已显示参数对比，可手动重试。";
    } else if (msg === "INVALID_OUTPUT" || args.fault === "invalid") {
      degradedReason = "invalid";
      degradedMessage = "模型返回的结果没有通过校验已拦截，已退回原始参数表。";
    } else {
      degradedReason = "error";
      degradedMessage = "生成服务暂时不可用，已退回原始参数表。";
    }
  } finally {
    if (timer) clearTimeout(timer);
  }

  if (report) report.action = report.action ?? (result.primary ? { kind: "decision", label: "查看决策卡" } : null);

  const usageAfter = getUsage(args.storeId);

  // 记录报告（供信息缺口与历史版本追溯）；预览/演练不记录
  if (!args.preview && !args.fault) {
    insertReport({
      store_id: args.storeId,
      session_id: args.sessionId ?? "anonymous",
      product_id: result.primary?.product.id ?? product.id,
      env: store.kind === "demo" ? "demo" : "formal",
      config_version: store.version,
      conditions: JSON.stringify(conditions),
      result: JSON.stringify({
        status: result.status,
        gaps: result.gaps,
        citedFields: (result.primary?.evidence ?? []).map((e) => e.field),
        degradedReason: degradedReason ?? null,
        provider: report?.provider ?? null,
        configVersion: store.version,
      }),
    });
  }

  return {
    type: "board",
    result,
    report,
    degradedReason: report ? undefined : degradedReason,
    degradedMessage: report ? undefined : degradedMessage,
    comparison: result.comparison,
    usage: { ...usageAfter, limit_cents: monthlyBudgetCents() },
  };
}

/** B06：交接前重新核对价格与库存 */
export function recheckHandoff(productId: string, expected: { price_cents: number; stock_status: string }) {
  const fresh = getProduct(productId);
  if (!fresh) return { status: "missing" as const, product: null, changes: ["商品已下架"] };
  const changes: string[] = [];
  if (fresh.price_cents !== expected.price_cents) {
    changes.push(`价格已从 ¥${expected.price_cents / 100} 变为 ¥${fresh.price_cents / 100}`);
  }
  if (fresh.stock_status !== expected.stock_status) {
    changes.push(fresh.stock_status === "out_of_stock" ? "商品刚刚缺货" : "商品已恢复有货");
  }
  return { status: changes.length ? ("changed" as const) : ("ok" as const), product: fresh, changes };
}

export function now(): string {
  return nowIso();
}
