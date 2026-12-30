import type { BoardInput, BoardProvider, PersonaLine, ProviderOutput } from "./types";
import { MockProvider } from "./mockProvider";

export * from "./types";

/**
 * 可选的 OpenAI 兼容接口（DeepSeek、通义千问、OpenAI 等）。
 * 只有同时配置 AI_BASE_URL、AI_API_KEY、AI_MODEL 时才会启用；
 * 模型只负责“提炼取舍与措辞”，候选、价格、排序均由服务端规则决定，
 * 返回的 recommendedId 会再经服务端校验，不合法则整体作废并退回参数表。
 */
class OpenAICompatProvider implements BoardProvider {
  readonly name = "openai-compat";

  async generate(input: BoardInput, signal?: AbortSignal): Promise<ProviderOutput> {
    const base = process.env.AI_BASE_URL!.replace(/\/$/, "");
    const model = process.env.AI_MODEL!;
    const facts = {
      currentProduct: input.currentProduct ? { id: input.currentProduct.id, name: input.currentProduct.name } : null,
      conditions: input.result.conditions,
      status: input.result.status,
      primary: input.result.primary
        ? {
            id: input.result.primary.product.id,
            name: input.result.primary.product.name,
            price: input.result.primary.product.price_cents / 100,
            reason: input.result.primary.reason,
            drawback: input.result.primary.drawback,
            satisfiedPrefs: input.result.primary.satisfiedPrefs,
            evidence: input.result.primary.evidence,
          }
        : null,
      alternatives: input.result.alternatives.map((a) => ({
        id: a.product.id,
        name: a.product.name,
        price: a.product.price_cents / 100,
        drawback: a.drawback,
        satisfiedPrefs: a.satisfiedPrefs,
      })),
      pending: input.result.pending.map((p) => ({
        id: p.product.id,
        name: p.product.name,
        price: p.product.price_cents / 100,
        missingAttrs: p.missingAttrs,
        pendingReasons: p.pendingReasons,
      })),
      priceDiffs: input.result.priceDiffs,
      ties: input.result.ties,
    };
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.AI_API_KEY}` },
      signal,
      body: JSON.stringify({
        model,
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "你是导购“脑内董事会”的三位董事：小理（key=li，核对规格和用途）、小钱（key=qian，核算预算和价差）、小乐（key=le，关注审美与个人偏好）。" +
              "只能使用给定事实，不得编造优惠、倒计时、功效或评价，不得修改价格和排序。" +
              "只返回 JSON：{\"personas\":[{\"key\":\"li\",\"name\":\"小理\",\"line\":\"一句中文，不超过22字\",\"basis\":\"依据\"},...]," +
              "\"suggestionTitle\":\"下一步建议标题\",\"suggestionDetail\":\"一两句说明\",\"recommendedId\":\"必须是给定的 primary/alternatives/pending 的 id 或 null\"}",
          },
          { role: "user", content: JSON.stringify(facts) },
        ],
      }),
    });
    if (!res.ok) throw new Error(`model http ${res.status}`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content ?? "";
    // 兼容部分模型把 JSON 包在 ```json 代码块里的情况
    const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
    let parsed: ProviderOutput;
    try {
      parsed = JSON.parse(cleaned) as ProviderOutput;
    } catch {
      throw new Error("INVALID_OUTPUT");
    }
    const nameByKey: Record<string, string> = { li: "小理", qian: "小钱", le: "小乐" };
    parsed.personas = (Array.isArray(parsed.personas) ? parsed.personas : []).map((p) => {
      const key = String(p.key ?? "").trim().toLowerCase() as PersonaLine["key"];
      return {
        key,
        name: nameByKey[key] ?? String(p.name ?? ""),
        line: String(p.line ?? "").slice(0, 60),
        basis: String(p.basis ?? "").slice(0, 80),
      };
    }) as PersonaLine[];
    return parsed;
  }
}

export function getProvider(): BoardProvider {
  if (process.env.AI_BASE_URL && process.env.AI_API_KEY && process.env.AI_MODEL) {
    return new OpenAICompatProvider();
  }
  return new MockProvider();
}

export function providerCostCents(): number {
  const isReal = !!(process.env.AI_BASE_URL && process.env.AI_API_KEY && process.env.AI_MODEL);
  const def = isReal ? 100 : 50; // 模拟调用每次记 0.5 元，用于演示月预算限制
  const v = Number(process.env.BB_AI_COST_CENTS ?? def);
  return Number.isFinite(v) ? v : def;
}
