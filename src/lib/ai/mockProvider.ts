import type { BoardInput, BoardProvider, PersonaLine, ProviderOutput } from "./types";

function yuan(cents: number): string {
  return `¥${cents / 100}`;
}

function firstCompareAttr(input: BoardInput) {
  const { category, result } = input;
  const p = result.primary?.product;
  if (!p || !category) return null;
  const defs = [...category.attrs].sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99));
  for (const def of defs) {
    const v = p.attrs[def.name];
    if (v && v.value !== "" && v.value !== null && v.value !== undefined) {
      return { field: def.name, value: `${v.value}${v.unit ?? def.unit ?? ""}`, source: v.source ?? "商品资料" };
    }
  }
  return null;
}

/**
 * 模拟的三位董事：所有句子都由规则引擎算出的真实数据拼出，
 * 不改价格、不改排序；以后接入真实模型时替换为 OpenAICompatProvider 即可。
 */
export class MockProvider implements BoardProvider {
  readonly name = "mock";

  async generate(input: BoardInput): Promise<ProviderOutput> {
    const { result, currentProduct, category } = input;
    const cond = result.conditions;
    const primary = result.primary;
    const pendingCurrent = currentProduct ? result.pending.find((p) => p.product.id === currentProduct.id) : undefined;
    const pendingFirst = result.pending[0];
    const budget = cond.budgetMax;
    const personaName = { li: "小理", qian: "小钱", le: "小乐" } as const;

    /* —— 小理：核对规格和用途 —— */
    let li = "参数资料齐全，符合你给的硬性条件。";
    let liBasis = "商品资料";
    if (result.status === "no_match") {
      li = "按现在的硬性条件，本店没有同时满足的款。";
      liBasis = `已核对 ${result.excluded.length} 款被排除的商品`;
    } else if (pendingCurrent) {
      const miss = pendingCurrent.missingAttrs[0] ?? "关键参数";
      li = `先核对${miss}，这项现在没有资料`;
      liBasis = pendingCurrent.pendingReasons[0] ?? `「${pendingCurrent.product.name}」缺少${miss}`;
    } else if (primary) {
      const req = cond.required && cond.required.length ? cond.required[0] : null;
      const attr = firstCompareAttr(input);
      if (req) {
        const v = primary.product.attrs[req.attr];
        const unit = v?.unit ?? req.unit ?? "";
        li = `${primary.product.name} 的${req.attr}是 ${v?.value ?? "—"}${unit}，满足你的要求`;
        liBasis = v?.source ? `${req.attr} ${v.value}${unit}（来源：${v.source}）` : `${req.attr}（来源：商品资料）`;
      } else if (attr) {
        const usage = cond.usage ? `，适合${cond.usage}` : "";
        li = `${primary.product.name} 的${attr.field} ${attr.value}${usage}`;
        liBasis = `${attr.field} ${attr.value}（来源：${attr.source}）`;
      }
    } else if (pendingFirst) {
      const miss = pendingFirst.missingAttrs[0] ?? pendingFirst.pendingReasons[0] ?? "参数";
      li = `「${pendingFirst.product.name}」还差${miss}，确认前不能当作确定匹配`;
      liBasis = pendingFirst.pendingReasons[0] ?? "资料缺失";
    }

    /* —— 小钱：核算预算和价差 —— */
    let qian: string;
    let qianBasis: string;
    if (result.status === "no_match") {
      qian = budget !== undefined ? `预算 ¥${budget} 内没有满足条件的款，先别急着加预算。` : "现在没有可以比较价格的款。";
      qianBasis = budget !== undefined ? `预算上限 ¥${budget}` : "无候选商品";
    } else if (pendingCurrent && !primary) {
      const price = pendingCurrent.product.price_cents / 100;
      qian = budget !== undefined ? `预算还剩 ${Math.max(0, Math.round((budget - price) * 100) / 100)} 元，但资料没写全前不算划算` : `这款 ${yuan(pendingCurrent.product.price_cents)}，资料没写全前不算划算`;
      qianBasis = `价格 ${yuan(pendingCurrent.product.price_cents)}（来源：商品详情页）`;
    } else if (primary) {
      const price = primary.product.price_cents / 100;
      let diffText = result.priceDiffs[0]?.text;
      if (!diffText && currentProduct && currentProduct.id !== primary.product.id) {
        const d = Math.round((primary.product.price_cents - currentProduct.price_cents)) / 100;
        if (d > 0) diffText = `比你在看的款贵 ¥${d}`;
        else if (d < 0) diffText = `比你在看的款便宜 ¥${-d}`;
      }
      if (budget !== undefined) {
        const remain = Math.round((budget - price) * 100) / 100;
        qian = `预算还剩 ${remain} 元${diffText ? `；${diffText}` : ""}`;
        qianBasis = `价格 ${yuan(primary.product.price_cents)}（来源：商品详情页）；预算上限 ¥${budget}`;
      } else {
        qian = diffText ? `首选 ${yuan(primary.product.price_cents)}，${diffText}` : `首选 ${yuan(primary.product.price_cents)}，价格由程序核算`;
        qianBasis = `价格 ${yuan(primary.product.price_cents)}（来源：商品详情页）`;
      }
    } else {
      qian = "暂时没有可核算的价格。";
      qianBasis = "无候选商品";
    }

    /* —— 小乐：审美与个人偏好 —— */
    const prefs = (cond.preferences ?? []).filter((p) => primary?.satisfiedPrefs.includes(p));
    let le: string;
    let leBasis: string;
    if (result.status === "no_match") {
      le = "条件稍微松一点，我再帮你挑耐看的款。";
      leBasis = "暂无符合硬性条件的款式";
    } else if (primary) {
      const p = primary.product;
      const styleWord = p.style || "版型";
      if (prefs.length) {
        le = `喜欢${prefs.join("、")}的话，${p.name}的${styleWord}很对味，我投一票`;
      } else {
        le = `${styleWord}造型百搭，${p.name}我投一票`;
      }
      leBasis = `商品标签：${(p.tags ?? []).join("、") || styleWord}`;
    } else if (pendingFirst) {
      le = "颜值在线，等关键参数确认了我也投一票。";
      leBasis = `商品标签：${(pendingFirst.product.tags ?? []).join("、")}`;
    } else {
      le = "暂时没有想投票的款。";
      leBasis = "无候选商品";
    }

    const personas: PersonaLine[] = [
      { key: "li", name: personaName.li, line: li, basis: liBasis },
      { key: "qian", name: personaName.qian, line: qian, basis: qianBasis },
      { key: "le", name: personaName.le, line: le, basis: leBasis },
    ];

    /* —— 下一步建议 —— */
    let suggestionTitle: string;
    let suggestionDetail: string;
    let action: ProviderOutput["action"] = null;
    if (pendingCurrent) {
      const miss = pendingCurrent.missingAttrs[0] ?? "关键参数";
      suggestionTitle = /宽度|尺寸/.test(miss) ? "建议先确认尺寸" : `建议先确认${miss}`;
      suggestionDetail = `「${pendingCurrent.product.name}」缺少${miss}数据${
        primary ? `；同在预算内、资料齐全的「${primary.product.name}」(${yuan(primary.product.price_cents)}) 可以作为备选` : ""
      }。确认后再决定是否下单。`;
      action = { kind: "spec_sheet", label: "查看尺寸表" };
    } else if (result.status === "no_match") {
      suggestionTitle = "建议调整条件或预算";
      suggestionDetail = `当前条件下没有可推荐的款${budget !== undefined ? `（预算 ¥${budget}）` : ""}，可以放宽预算或去掉一项硬性条件。`;
      action = null;
    } else if (primary) {
      suggestionTitle = `推荐「${primary.product.name}」`;
      suggestionDetail = `${yuan(primary.product.price_cents)}，${primary.reason}；注意：${primary.drawback}。${
        result.ties ? ` ${result.ties.note}。` : ""
      }${category ? "" : ""}`;
      action = { kind: "decision", label: "查看决策卡" };
    } else {
      suggestionTitle = "资料不足，先看参数对比";
      suggestionDetail = "暂时没有足够的商品资料生成建议，可以直接查看参数表或咨询商家客服。";
    }

    return {
      personas,
      suggestionTitle,
      suggestionDetail,
      recommendedId: primary?.product.id ?? null,
      action,
    };
  }
}
