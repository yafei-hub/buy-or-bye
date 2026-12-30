import type { Category, CategoryAttrDef, Product } from "../types";
import { compareAtLeast, normalizeUnit } from "./units";

export type Requirement = { attr: string; value: number | string; unit?: string };

export type Condition = {
  /** 预算上限（元） */
  budgetMax?: number;
  /** 用途，例如“日常通勤”“装 15.6 英寸电脑” */
  usage?: string;
  /** 偏好标签，例如 ["百搭", "轻便"] */
  preferences?: string[];
  /** 硬性条件：必须满足的参数 */
  required?: Requirement[];
};

export type Evidence = { field: string; value: string; source: string };

export type Candidate = {
  product: Product;
  status: "match" | "pending";
  score: number;
  satisfiedPrefs: string[];
  missingAttrs: string[];
  pendingReasons: string[];
  evidence: Evidence[];
  reason: string;
  drawback: string;
  userDrawback?: string;
};

export type Excluded = { product: Product; reason: string };

export type ComparisonRow = {
  productId: string;
  name: string;
  price: number;
  specLabel: string;
  status: "match" | "pending" | "excluded";
  statusText: string;
  cells: { name: string; text: string }[];
};

export type PriceDiff = { productId: string; name: string; diff: number; text: string };
export type Gap = { productId: string; productName: string; field: string };

export type DecisionResult = {
  status: "ok" | "pending" | "no_match";
  primary: Candidate | null;
  alternatives: Candidate[];
  pending: Candidate[];
  excluded: Excluded[];
  ties: { productIds: string[]; note: string } | null;
  priceDiffs: PriceDiff[];
  comparison: ComparisonRow[];
  gaps: Gap[];
  conditions: Condition;
};

export type ClarifyQuestion =
  | { id: "budget"; kind: "budget"; text: string; hint: string }
  | { id: "usage"; kind: "usage"; text: string; options: string[] }
  | { id: "preferences"; kind: "preferences"; text: string; options: string[] };

function toNumber(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return null;
}

/** 把“用途”里隐含的硬性条件（如 装 15.6 英寸电脑）并入 required，并去重 */
export function normalizeConditions(category: Category | undefined, cond: Condition): Condition {
  const out: Condition = {
    ...cond,
    preferences: cond.preferences ? [...cond.preferences] : undefined,
    required: cond.required ? cond.required.map((r) => ({ ...r })) : [],
  };
  const rule = cond.usage ? category?.guide?.usageRules?.[cond.usage] : undefined;
  if (rule) {
    const exists = out.required!.some((r) => r.attr === rule.attr);
    if (!exists) out.required!.push({ attr: rule.attr, value: rule.value, unit: rule.unit });
  }
  return out;
}

/** 根据当前已知条件生成待询问的问题（最多三题，不重复问已知条件） */
export function clarifyQuestions(category: Category | undefined, cond: Condition): ClarifyQuestion[] {
  const qs: ClarifyQuestion[] = [];
  if (cond.budgetMax === undefined || cond.budgetMax === null) {
    qs.push({ id: "budget", kind: "budget", text: "最多花多少？", hint: "这是硬预算，超过就不考虑" });
  }
  const guide = category?.guide;
  if (!cond.usage && guide?.usageOptions?.length) {
    qs.push({ id: "usage", kind: "usage", text: "主要拿来做什么？", options: guide.usageOptions });
  }
  if ((!cond.preferences || cond.preferences.length === 0) && guide?.preferenceOptions?.length) {
    qs.push({ id: "preferences", kind: "preferences", text: "你更喜欢什么风格？", options: guide.preferenceOptions });
  }
  return qs.slice(0, 3);
}

function attrText(name: string, def: CategoryAttrDef | undefined, product: Product): string {
  const v = product.attrs[name];
  if (!v || v.value === null || v.value === undefined || v.value === "") return "—（缺失）";
  const unit = v.unit ?? def?.unit ?? "";
  return `${v.value}${unit}`;
}

type Eval = { candidate?: Candidate; excluded?: Excluded };

function evaluateProduct(product: Product, category: Category | undefined, cond: Condition): Eval {
  const price = product.price_cents / 100;
  if (!product.enabled) return { excluded: { product, reason: "未启用" } };
  if (product.stock_status === "out_of_stock") return { excluded: { product, reason: "暂时缺货" } };
  if (cond.budgetMax !== undefined && cond.budgetMax !== null && price > cond.budgetMax) {
    return { excluded: { product, reason: `超出预算（¥${price} > ¥${cond.budgetMax}）` } };
  }

  const attrDefs = new Map((category?.attrs ?? []).map((d) => [d.name, d]));
  const missingAttrs: string[] = [];
  const pendingReasons: string[] = [];

  // 品类定义的“必填属性”缺失或缺少来源 → 列为待确认，不能作为确定匹配
  for (const def of category?.attrs ?? []) {
    if (!def.required) continue;
    const v = product.attrs[def.name];
    if (!v || v.value === "" || v.value === null || v.value === undefined) {
      missingAttrs.push(def.name);
      pendingReasons.push(`缺少「${def.name}」数据`);
    } else if (!v.source) {
      missingAttrs.push(def.name);
      pendingReasons.push(`「${def.name}」缺少依据来源`);
    }
  }

  for (const req of cond.required ?? []) {
    if (missingAttrs.includes(req.attr)) continue;
    const v = product.attrs[req.attr];
    const def = attrDefs.get(req.attr);
    if (!v || v.value === null || v.value === undefined || v.value === "") {
      missingAttrs.push(req.attr);
      pendingReasons.push(`缺少「${req.attr}」数据`);
      continue;
    }
    if (!v.source) {
      missingAttrs.push(req.attr);
      pendingReasons.push(`「${req.attr}」缺少依据来源`);
      continue;
    }
    const reqNum = toNumber(req.value);
    const prodNum = toNumber(v.value);
    if (reqNum !== null && prodNum !== null) {
      const result = compareAtLeast(prodNum, v.unit ?? def?.unit, reqNum, req.unit ?? def?.unit);
      if (result === null) {
        pendingReasons.push(`「${req.attr}」单位不明确，无法比较`);
        continue;
      }
      if (!result) {
        return {
          excluded: {
            product,
            reason: `${req.attr}不满足（${prodNum}${v.unit ?? ""} < 要求 ${reqNum}${req.unit ?? ""}）`,
          },
        };
      }
    } else {
      const prodStr = String(v.value).trim();
      const reqStr = String(req.value).trim();
      const ok = prodStr === reqStr || prodStr.includes(reqStr) || reqStr.includes(prodStr);
      if (!ok) return { excluded: { product, reason: `${req.attr}不满足（${prodStr} ≠ ${reqStr}）` } };
    }
  }

  // 偏好命中（用途也当作一个偏好词参与打分）
  const tags = product.tags ?? [];
  const terms = [...(cond.preferences ?? []), ...(cond.usage ? [cond.usage] : [])];
  const satisfiedPrefs: string[] = [];
  for (const term of terms) {
    if (!term) continue;
    const hit =
      tags.some((t) => t === term || t.includes(term) || term.includes(t)) ||
      (product.style && (product.style === term || term.includes(product.style))) ||
      product.name.includes(term);
    if (hit && !satisfiedPrefs.includes(term)) satisfiedPrefs.push(term);
  }

  const evidence: Evidence[] = [];
  for (const def of category?.attrs ?? []) {
    const v = product.attrs[def.name];
    if (v && v.value !== "" && v.value !== null && v.value !== undefined && v.source) {
      evidence.push({ field: def.name, value: `${v.value}${v.unit ?? def.unit ?? ""}`, source: v.source });
    }
  }

  const pending = pendingReasons.length > 0;
  const candidate: Candidate = {
    product,
    status: pending ? "pending" : "match",
    score: satisfiedPrefs.length,
    satisfiedPrefs,
    missingAttrs,
    pendingReasons,
    evidence,
    reason: satisfiedPrefs.length ? `满足偏好：${satisfiedPrefs.join("、")}` : "参数齐全，符合硬性条件",
    drawback: "",
  };
  return { candidate };
}

function assignDrawbacks(primary: Candidate | null, alternatives: Candidate[], matches: Candidate[]) {
  if (!primary) return;
  const cheapest = [...matches].sort((a, b) => a.product.price_cents - b.product.price_cents)[0];
  for (const c of [primary, ...alternatives]) {
    if (c.userDrawback) continue;
    if (c.missingAttrs.length) {
      c.drawback = `缺少${c.missingAttrs.join("、")}资料，待确认`;
    } else if (c === primary && cheapest && cheapest.product.id !== primary.product.id) {
      const diff = (primary.product.price_cents - cheapest.product.price_cents) / 100;
      c.drawback = `比同条件下的「${cheapest.product.name}」贵 ¥${diff}`;
    } else if (c !== primary) {
      const diff = (c.product.price_cents - primary.product.price_cents) / 100;
      if (diff > 0) c.drawback = `比首选贵 ¥${diff}`;
      else if (diff < 0) c.drawback = `比首选便宜 ¥${-diff}`;
      else c.drawback = "与首选同价";
      if (c.satisfiedPrefs.length < primary.satisfiedPrefs.length) {
        c.drawback += `；偏好只命中 ${c.satisfiedPrefs.length} 项`;
      }
    } else {
      c.drawback = "无明显短板";
    }
  }
}

export function decide(products: Product[], category: Category | undefined, rawConditions: Condition): DecisionResult {
  const cond = normalizeConditions(category, rawConditions);
  const matches: Candidate[] = [];
  const pending: Candidate[] = [];
  const excluded: Excluded[] = [];

  for (const p of products) {
    const res = evaluateProduct(p, category, cond);
    if (res.excluded) excluded.push(res.excluded);
    else if (res.candidate) {
      if (res.candidate.status === "match") matches.push(res.candidate);
      else pending.push(res.candidate);
    }
  }

  matches.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.product.price_cents !== b.product.price_cents) return a.product.price_cents - b.product.price_cents;
    return a.product.id.localeCompare(b.product.id);
  });
  pending.sort((a, b) => a.product.price_cents - b.product.price_cents);

  const primary = matches[0] ?? null;
  const tied = primary ? matches.filter((m) => m.score === primary.score) : [];
  const alternatives = primary ? matches.slice(1, 3) : [];
  assignDrawbacks(primary, alternatives, matches);

  const priceDiffs: PriceDiff[] = [];
  if (primary) {
    for (const alt of alternatives) {
      const diff = (primary.product.price_cents - alt.product.price_cents) / 100;
      priceDiffs.push({
        productId: alt.product.id,
        name: alt.product.name,
        diff,
        text: diff > 0 ? `首选比「${alt.product.name}」贵 ¥${diff}` : diff < 0 ? `首选比「${alt.product.name}」便宜 ¥${-diff}` : `与「${alt.product.name}」同价`,
      });
    }
  }

  // 完整参数对比表（包括被排除的，用于模型不可用时的降级展示）
  const statusText = (s: string) => (s === "match" ? "可确定匹配" : s === "pending" ? "待确认" : "不符合");
  const all: { product: Product; status: "match" | "pending" | "excluded" }[] = [
    ...matches.map((c) => ({ product: c.product, status: "match" as const })),
    ...pending.map((c) => ({ product: c.product, status: "pending" as const })),
    ...excluded.map((e) => ({ product: e.product, status: "excluded" as const })),
  ];
  const comparison: ComparisonRow[] = all.map(({ product, status }) => ({
    productId: product.id,
    name: product.name,
    price: product.price_cents / 100,
    specLabel: product.spec_label,
    status,
    statusText: statusText(status),
    cells: (category?.attrs ?? []).map((def) => ({
      name: def.name,
      text: status === "excluded" && !product.attrs[def.name] ? "—" : attrText(def.name, def, product),
    })),
  }));

  // 信息缺口：仅针对首选（或唯一待确认款）缺失的可选字段与必需字段
  const focus = primary ?? pending[0] ?? null;
  const gaps: Gap[] = [];
  if (focus) {
    for (const def of category?.attrs ?? []) {
      const v = focus.product.attrs[def.name];
      const missing = !v || v.value === "" || v.value === null || v.value === undefined;
      if (missing) gaps.push({ productId: focus.product.id, productName: focus.product.name, field: def.name });
    }
  }

  const status: DecisionResult["status"] = primary ? "ok" : pending.length ? "pending" : "no_match";
  return {
    status,
    primary,
    alternatives,
    pending,
    excluded,
    ties: tied.length > 1 ? { productIds: tied.map((t) => t.product.id), note: `「${tied.map((t) => t.product.name).join("」「")}」偏好命中数相同（${tied[0].score} 项），并列说明` } : null,
    priceDiffs,
    comparison,
    gaps,
    conditions: cond,
  };
}

/** 仅返回“确定匹配”的商品 id（供服务端校验模型输出用） */
export function allowedCandidateIds(result: DecisionResult): string[] {
  return [...(result.primary ? [result.primary.product.id] : []), ...result.alternatives.map((a) => a.product.id)];
}
