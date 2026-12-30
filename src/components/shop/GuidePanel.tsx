"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { clarifyQuestions } from "@/lib/decision/engine";
import type { Candidate, ClarifyQuestion, ComparisonRow, Condition, DecisionResult } from "@/lib/decision/engine";
import type { BoardReport } from "@/lib/ai/types";
import type { Category } from "@/lib/types";
import { getSessionId, track } from "@/lib/client/track";
import { PersonaAvatar, PERSONA_META } from "./avatars";
import { yuan, type ShopCategory, type ShopProduct, type ShopStore } from "./types";

type BoardResponse = {
  type: "board";
  result: DecisionResult;
  report: BoardReport | null;
  degradedReason?: "budget" | "timeout" | "invalid" | "error";
  degradedMessage?: string;
  comparison: ComparisonRow[];
  usage: { cost_cents: number; calls: number; limit_cents: number };
};

type FaultKind = "timeout" | "invalid" | "budget";
type Stage = "concern" | "clarify" | "loading" | "board" | "decision" | "handoff" | "done" | "paid" | "declined" | "support";
type PickedProduct = Candidate["product"];
type Recheck = { status: "ok" | "changed" | "missing" | "error"; product: PickedProduct | null; changes: string[] };

type Props = {
  store: ShopStore;
  product: ShopProduct;
  category: ShopCategory;
  onClose: () => void;
};

const CONCERN_CHIPS: { label: string; tag: string; kind: "ask" | "params"; message: string }[] = [
  { label: "值不值", tag: "价格", kind: "ask", message: "值不值？" },
  { label: "两款怎么选", tag: "选择困难", kind: "ask", message: "两款怎么选？" },
  { label: "看不懂参数", tag: "信息不足", kind: "params", message: "" },
  { label: "怕不适合", tag: "信息不足", kind: "ask", message: "怕不适合我" },
];

function allQuestions(guide: ShopCategory["guide"]): ClarifyQuestion[] {
  const qs: ClarifyQuestion[] = [{ id: "budget", kind: "budget", text: "最多花多少？", hint: "这是硬预算，超过就不考虑" }];
  if (guide.usageOptions?.length) qs.push({ id: "usage", kind: "usage", text: "主要拿来做什么？", options: guide.usageOptions });
  if (guide.preferenceOptions?.length) qs.push({ id: "preferences", kind: "preferences", text: "你更喜欢什么风格？", options: guide.preferenceOptions });
  return qs;
}

function CondChips({ cond }: { cond: Condition }) {
  const items: string[] = [];
  if (cond.budgetMax !== undefined) items.push(`预算 ¥${cond.budgetMax}`);
  if (cond.usage) items.push(cond.usage);
  (cond.preferences ?? []).forEach((p) => items.push(p));
  if (items.length === 0) return <span className="chip">还没设置条件</span>;
  return (
    <>
      {items.map((t) => (
        <span key={t} className="chip !bg-white/80 font-medium">
          {t}
        </span>
      ))}
    </>
  );
}

function ComparisonTable({ rows, highlight }: { rows: ComparisonRow[]; highlight?: string }) {
  if (!rows.length) return <p className="text-sm text-[#6b7c90]">没有可比较的商品。</p>;
  const attrs = rows[0]?.cells.map((c) => c.name) ?? [];
  return (
    <div className="thin-scroll overflow-x-auto rounded-2xl border border-white/80 bg-white/50">
      <table className="w-full min-w-[520px] text-left text-xs">
        <thead className="text-[#5c6f85]">
          <tr className="border-b border-white/80">
            <th className="px-3 py-2 font-medium">商品</th>
            <th className="px-3 py-2 font-medium">价格</th>
            <th className="px-3 py-2 font-medium">状态</th>
            {attrs.map((a) => (
              <th key={a} className="whitespace-nowrap px-3 py-2 font-medium">
                {a}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.productId} className={`border-b border-white/60 last:border-0 ${highlight === r.productId ? "bg-[#e8eef7]" : ""}`}>
              <td className="px-3 py-2 font-medium text-[#1f2e3f]">{r.name}</td>
              <td className="whitespace-nowrap px-3 py-2">¥{r.price}</td>
              <td className="whitespace-nowrap px-3 py-2">
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] ${
                    r.status === "match" ? "bg-[#2f4c6e] text-white" : r.status === "pending" ? "bg-amber-100 text-amber-800" : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {r.statusText}
                </span>
              </td>
              {r.cells.map((c) => (
                <td key={c.name} className="whitespace-nowrap px-3 py-2 text-[#33475e]">
                  {c.text}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EvidenceDetails({ items }: { items: Candidate["evidence"] }) {
  if (!items.length) return null;
  return (
    <details className="mt-2 text-xs text-[#55677c]">
      <summary className="focus-ring cursor-pointer select-none text-[#2f4c6e]">展开依据（{items.length} 项）</summary>
      <ul className="mt-1.5 space-y-1 rounded-xl bg-white/55 p-2.5">
        {items.map((e) => (
          <li key={e.field} className="flex flex-wrap gap-x-1.5">
            <span className="font-medium text-[#33475e]">{e.field}</span>
            <span>{e.value}</span>
            <span className="text-[#7a8ba0]">· 来源：{e.source}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

export default function GuidePanel({ store, product, category, onClose }: Props) {
  const router = useRouter();
  const closeRef = useRef<HTMLButtonElement>(null);
  const prevStage = useRef<Stage>("concern");

  const [stage, setStage] = useState<Stage>("concern");
  const [error, setError] = useState<string | null>(null);

  // B02
  const [input, setInput] = useState("");
  const [fact, setFact] = useState<{ answer: string; source: string } | null>(null);
  const [showParams, setShowParams] = useState(false);
  const [pendingComplex, setPendingComplex] = useState(false);
  const [pendingQuestions, setPendingQuestions] = useState<ClarifyQuestion[]>([]);
  const [busy, setBusy] = useState(false);

  // B03
  const [editing, setEditing] = useState(false);
  const [questions, setQuestions] = useState<ClarifyQuestion[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const [workCond, setWorkCond] = useState<Condition>({});
  const [cond, setCond] = useState<Condition>({});
  const [budgetInput, setBudgetInput] = useState("");
  const [selectedUsage, setSelectedUsage] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<string[]>([]);

  // B04 / B05
  const [board, setBoard] = useState<BoardResponse | null>(null);
  const [specSheet, setSpecSheet] = useState(false);
  const [showCompare, setShowCompare] = useState(false);

  // B06
  const [chosen, setChosen] = useState<PickedProduct | null>(null);
  const [recheck, setRecheck] = useState<Recheck | null>(null);
  const [recheckBusy, setRecheckBusy] = useState(false);

  const engineCategory = useMemo<Category>(
    () => ({ id: `client-${category.name}`, store_id: store.id, name: category.name, attrs: category.attrs, guide: category.guide, updated_at: "" }),
    [category, store.id],
  );

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (specSheet) setSpecSheet(false);
        else if (stage === "handoff") setStage("decision");
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, specSheet, stage]);

  async function guideApi(body: Record<string, unknown>) {
    const res = await fetch("/api/guide", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ store: store.id, productId: product.id, ...body }),
    });
    if (!res.ok) throw new Error(`http-${res.status}`);
    return res.json();
  }

  /* ------------------------------ B02 顾虑 ------------------------------ */

  async function ask(message: string, tag?: string) {
    const m = message.trim();
    if (!m || busy) return;
    setFact(null);
    setPendingComplex(false);
    setShowParams(false);
    setError(null);
    setBusy(true);
    if (tag) void track({ store: store.id, productId: product.id, type: "select_concern", payload: { concern: tag } });
    try {
      const res = await guideApi({ stage: "concern", message: m });
      if (res.type === "fact") {
        setFact({ answer: res.answer, source: res.source });
      } else {
        setPendingQuestions((res.questions ?? []) as ClarifyQuestion[]);
        setPendingComplex(true);
      }
    } catch {
      setError("网络开小差了，请再试一次。");
    }
    setBusy(false);
  }

  function onChip(chip: (typeof CONCERN_CHIPS)[number]) {
    if (chip.kind === "params") {
      void track({ store: store.id, productId: product.id, type: "select_concern", payload: { concern: chip.tag } });
      setFact(null);
      setPendingComplex(false);
      setShowParams(true);
      return;
    }
    void ask(chip.message, chip.tag);
  }

  /* ------------------------------ B03 澄清 ------------------------------ */

  function startClarify(edit: boolean) {
    setError(null);
    if (edit) prevStage.current = stage;
    else if (stage !== "clarify") prevStage.current = stage;
    setEditing(edit);
    const qs = edit ? allQuestions(category.guide) : pendingQuestions.length ? pendingQuestions : clarifyQuestions(engineCategory, cond);
    if (!qs.length) {
      setCond(cond);
      void runBoard(cond);
      return;
    }
    setQuestions(qs);
    setQIndex(0);
    setWorkCond({ budgetMax: cond.budgetMax, usage: cond.usage, preferences: cond.preferences ? [...cond.preferences] : undefined });
    setBudgetInput(cond.budgetMax !== undefined ? String(cond.budgetMax) : "");
    setSelectedUsage(cond.usage ?? null);
    setPrefs(cond.preferences ? [...cond.preferences] : []);
    setSpecSheet(false);
    setShowCompare(false);
    setStage("clarify");
  }

  function goNext() {
    let w: Condition = { ...workCond };
    const q = questions[qIndex];
    if (q?.kind === "budget") {
      const t = budgetInput.trim();
      if (t !== "") {
        const n = Number(t);
        if (Number.isFinite(n) && n > 0) w.budgetMax = Math.round(n * 100) / 100;
      }
    } else if (q?.kind === "usage") {
      if (selectedUsage) w.usage = selectedUsage;
    } else if (q?.kind === "preferences") {
      w.preferences = prefs.length ? [...prefs] : undefined;
    }
    setWorkCond(w);
    if (qIndex + 1 < questions.length) {
      setQIndex(qIndex + 1);
    } else {
      finishClarify(w);
    }
  }

  function skipQuestion() {
    setWorkCond((prev) => prev);
    if (qIndex + 1 < questions.length) setQIndex(qIndex + 1);
    else finishClarify(workCond);
  }

  function finishClarify(w: Condition) {
    const finalCond: Condition = { ...w };
    setCond(finalCond);
    setBoard(null);
    void runBoard(finalCond);
  }

  function togglePref(p: string) {
    setPrefs((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  }

  /* ------------------------------ B04 董事会 ------------------------------ */

  async function runBoard(c: Condition, fault?: FaultKind) {
    setStage("loading");
    setError(null);
    setSpecSheet(false);
    setShowCompare(false);
    try {
      const res = (await guideApi({ stage: "board", conditions: c, sessionId: getSessionId(store.id), fault })) as BoardResponse;
      setBoard(res);
      if (!res.degradedReason) {
        void track({ store: store.id, productId: product.id, type: "view_report", payload: { status: res.result.status } });
      }
      setStage("board");
    } catch {
      setError("网络异常，未能召开董事会，请重试。");
      setStage("board");
    }
  }

  /* ------------------------------ B06 交接 ------------------------------ */

  function startHandoff(p: PickedProduct) {
    setChosen(p);
    setRecheck(null);
    setError(null);
    setStage("handoff");
    void track({ store: store.id, productId: p.id, type: "select_spec", payload: { simulated: true } });
    void doRecheck(p);
  }

  async function doRecheck(p: PickedProduct) {
    setRecheckBusy(true);
    setRecheck(null);
    try {
      const res = (await guideApi({
        productId: p.id,
        stage: "recheck",
        expected: { price_cents: p.price_cents, stock_status: p.stock_status },
      })) as Recheck;
      setRecheck(res);
    } catch {
      setRecheck({ status: "error", product: null, changes: ["核对失败，请重试"] });
    }
    setRecheckBusy(false);
  }

  function confirmAdd() {
    if (!chosen) return;
    void track({ store: store.id, productId: chosen.id, type: "add_to_cart", payload: { simulated: true } });
    setStage("done");
  }

  /* ------------------------------ 渲染 ------------------------------ */

  const titles: Record<Stage, string> = {
    concern: store.entry_copy || "AI 帮我选",
    clarify: "先确认几件事",
    loading: "脑内董事会",
    board: "脑内董事会",
    decision: "决策卡",
    handoff: "确认规格",
    done: "已模拟加购",
    paid: "已模拟支付成功",
    declined: "先不买",
    support: "咨询商家客服",
  };
  const subtitles: Record<Stage, string> = {
    concern: "先说说你的顾虑，我只用有来源的商品信息回答",
    clarify: "最多三题，都可以跳过；修改条件后旧结论会立即失效",
    loading: "正在核对商品资料，请稍候",
    board: "三位董事各说一句，结论由规则核对",
    decision: "首选与备选都由规则比较得出，价格差由程序计算",
    handoff: "体验样店 · 不产生真实订单",
    done: "体验样店 · 不产生真实订单",
    paid: "体验样店 · 演示数据，不代表真实成交",
    declined: "不买也是一种合理的选择",
    support: "体验样店 · 不发送任何消息",
  };

  const result = board?.result;
  const pendingCurrent = result?.pending.find((c) => c.product.id === product.id) ?? result?.pending[0];

  return (
    <div className="fixed inset-0 z-50 flex justify-end max-md:items-end">
      <div className="absolute inset-0 bg-[#c9d5e6]/40 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-title"
        className="glass thin-scroll relative z-10 m-3 flex max-h-[calc(100dvh-1.5rem)] w-[min(480px,calc(100vw-1.5rem))] flex-col overflow-y-auto rounded-[32px] p-5 sm:p-6 max-md:m-0 max-md:max-h-[90dvh] max-md:w-full max-md:rounded-b-none max-md:rounded-t-[28px]"
      >
        <div className="mx-auto mb-3 hidden h-1 w-10 rounded-full bg-[#9fb0c5]/60 max-md:block" />

        {/* 头部 */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="guide-title" className="text-[22px] font-semibold tracking-wide text-[#1b2a3b]">
              {titles[stage]}
            </h2>
            <p className="mt-1 text-xs text-[#5c6f85]">{subtitles[stage]}</p>
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="收起导购面板"
            className="focus-ring grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/80 text-lg text-[#33475e] shadow-sm hover:bg-white"
          >
            ×
          </button>
        </div>

        {/* 当前商品摘要 */}
        {stage !== "done" && stage !== "paid" && stage !== "declined" && (
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-white/55 p-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={product.image} alt="" className="h-12 w-16 shrink-0 object-contain" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-[#1f2e3f]">{chosen?.name ?? product.name}</p>
              <p className="text-xs text-[#5c6f85]">{chosen?.spec_label || product.spec_label || category.name}</p>
            </div>
            <span className="shrink-0 text-sm font-semibold text-[#2f4c6e]">{yuan((chosen ?? product).price_cents)}</span>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/80 p-3 text-sm text-amber-900" role="alert">
            {error}
          </div>
        )}

        {/* ============ B02 说出顾虑 ============ */}
        {stage === "concern" && (
          <div className="mt-4 flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              {CONCERN_CHIPS.map((c) => (
                <button key={c.label} onClick={() => onChip(c)} className="chip focus-ring !px-4 !py-2 !text-[13px]" disabled={busy}>
                  {c.label}
                </button>
              ))}
            </div>

            {fact && (
              <div className="fade-up rounded-2xl bg-white/70 p-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#7a8ba0]">直接回答</p>
                <p className="mt-1 text-[15px] leading-relaxed text-[#1f2e3f]">{fact.answer}</p>
                <p className="mt-2 text-xs text-[#5c6f85]">依据：{fact.source}</p>
              </div>
            )}

            {showParams && (
              <div className="fade-up rounded-2xl bg-white/70 p-4">
                <p className="text-sm font-medium text-[#1f2e3f]">参数速读 · {product.name}</p>
                <ul className="mt-2 space-y-1.5 text-[13px]">
                  {(category.attrs.length ? category.attrs.map((d) => d.name) : Object.keys(product.attrs)).map((name) => {
                    const v = product.attrs[name];
                    return (
                      <li key={name} className="flex flex-wrap gap-x-2">
                        <span className="w-20 shrink-0 text-[#5c6f85]">{name}</span>
                        {v && v.source ? (
                          <span className="text-[#1f2e3f]">
                            {v.value}
                            {v.unit ?? ""}
                            <span className="ml-1.5 text-[11px] text-[#7a8ba0]">来源：{v.source}</span>
                          </span>
                        ) : v && v.value !== "" && v.value != null ? (
                          <span className="text-amber-800">
                            {v.value}
                            {v.unit ?? ""}（缺少来源，将列为待确认）
                          </span>
                        ) : (
                          <span className="text-amber-800">暂无资料</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <button className="btn-navy focus-ring mt-3 !py-2 !text-[13px]" onClick={() => startClarify(false)}>
                  还是帮我选 →
                </button>
              </div>
            )}

            {pendingComplex && (
              <div className="fade-up rounded-2xl bg-white/70 p-4">
                <p className="text-sm leading-relaxed text-[#33475e]">这需要比较几款才能回答，要不要召开脑内董事会？三位董事各说一句，再看结论。</p>
                <button className="btn-navy focus-ring mt-3" onClick={() => startClarify(false)}>
                  召开董事会
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void ask(input);
              }}
              className="mt-auto flex items-center gap-2"
            >
              <label htmlFor="concern-input" className="sr-only">
                输入你的顾虑或问题
              </label>
              <input
                id="concern-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="例如：黑色款多少钱？ / 值不值？"
                className="focus-ring h-11 min-w-0 flex-1 rounded-full border border-white/90 bg-white/75 px-4 text-sm text-[#1f2e3f] placeholder:text-[#8b9bb0]"
              />
              <button type="submit" className="btn-navy focus-ring h-11 shrink-0 !px-5" disabled={busy || !input.trim()}>
                {busy ? "…" : "发送"}
              </button>
            </form>
          </div>
        )}

        {/* ============ B03 澄清需求 ============ */}
        {stage === "clarify" && questions[qIndex] && (
          <div className="mt-5 flex flex-1 flex-col">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {questions.map((_, i) => (
                <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= qIndex ? "bg-[#2f4c6e]" : "bg-white/70"}`} />
              ))}
            </div>
            <p className="mt-2 text-xs text-[#5c6f85]">
              第 {qIndex + 1} / {questions.length} 题 · 都可以跳过
            </p>

            <div className="fade-up mt-4 rounded-2xl bg-white/65 p-4">
              {questions[qIndex].kind === "budget" && (
                <>
                  <p className="text-base font-medium text-[#1f2e3f]">{questions[qIndex].text}</p>
                  <p className="mt-1 text-xs text-[#5c6f85]">{(questions[qIndex] as Extract<ClarifyQuestion, { kind: "budget" }>).hint}</p>
                  <div className="mt-3 flex items-center gap-2 rounded-full bg-white px-4 shadow-inner">
                    <span className="text-[#5c6f85]">¥</span>
                    <label htmlFor="budget-input" className="sr-only">
                      预算上限（元）
                    </label>
                    <input
                      id="budget-input"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      value={budgetInput}
                      onChange={(e) => setBudgetInput(e.target.value)}
                      placeholder="例如 400"
                      className="focus-ring h-11 w-full bg-transparent text-base text-[#1f2e3f] outline-none placeholder:text-[#9aa9bc]"
                    />
                    <span className="whitespace-nowrap text-xs text-[#5c6f85]">元以内</span>
                  </div>
                </>
              )}

              {questions[qIndex].kind === "usage" && (
                <>
                  <p className="text-base font-medium text-[#1f2e3f]">{questions[qIndex].text}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(questions[qIndex] as Extract<ClarifyQuestion, { kind: "usage" }>).options.map((opt) => (
                      <button
                        key={opt}
                        onClick={() => setSelectedUsage(opt)}
                        aria-pressed={selectedUsage === opt}
                        className={`chip focus-ring !px-4 !py-2 !text-[13px] ${selectedUsage === opt ? "chip-active" : ""}`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {questions[qIndex].kind === "preferences" && (
                <>
                  <p className="text-base font-medium text-[#1f2e3f]">{questions[qIndex].text}</p>
                  <p className="mt-1 text-xs text-[#5c6f85]">可多选，选的是“更喜欢什么”，不会当成硬性条件</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(questions[qIndex] as Extract<ClarifyQuestion, { kind: "preferences" }>).options.map((opt) => (
                      <button
                        key={opt}
                        onClick={() => togglePref(opt)}
                        aria-pressed={prefs.includes(opt)}
                        className={`chip focus-ring !px-4 !py-2 !text-[13px] ${prefs.includes(opt) ? "chip-active" : ""}`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="mt-5 flex items-center gap-2">
              <button className="btn-ghost focus-ring flex-1" onClick={skipQuestion}>
                跳过
              </button>
              <button className="btn-navy focus-ring flex-[1.4]" onClick={goNext}>
                {qIndex + 1 < questions.length ? "下一步" : editing ? "重新召开董事会" : "召开董事会"}
              </button>
            </div>
            {editing && (
              <button
                className="focus-ring mt-3 text-center text-xs text-[#5c6f85] underline underline-offset-2"
                onClick={() => setStage(prevStage.current === "clarify" ? "board" : prevStage.current)}
              >
                取消修改
              </button>
            )}
          </div>
        )}

        {/* ============ 加载中 ============ */}
        {stage === "loading" && (
          <div className="mt-8 flex flex-1 flex-col gap-5" aria-live="polite">
            {(["li", "qian", "le"] as const).map((k) => (
              <div key={k} className="flex items-center gap-3">
                <span className="pulse-soft">
                  <PersonaAvatar k={k} size={44} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#1f2e3f]">{PERSONA_META[k].name}</p>
                  <p className="pulse-soft text-xs text-[#5c6f85]">{PERSONA_META[k].role}…</p>
                </div>
              </div>
            ))}
            <p className="mt-auto text-center text-xs text-[#7a8ba0]">超过 8 秒会自动显示参数对比与重试按钮</p>
          </div>
        )}

        {/* ============ B04 脑内董事会 ============ */}
        {stage === "board" && board && !specSheet && (
          <div className="mt-4 flex flex-1 flex-col">
            <div className="flex flex-wrap items-center gap-1.5">
              <CondChips cond={cond} />
              <button className="focus-ring ml-auto text-xs text-[#2f4c6e] underline underline-offset-2" onClick={() => startClarify(true)}>
                修改条件
              </button>
            </div>

            {board.degradedReason || !board.report ? (
              <div className="fade-up mt-4 flex flex-col gap-3">
                <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3 text-sm leading-relaxed text-amber-900">
                  {board.degradedMessage ?? "模型暂时不可用，已退回原始参数表。"}
                </div>
                <div className="rounded-2xl bg-white/60 p-3 text-sm text-[#1f2e3f]">
                  {result?.primary
                    ? `规则比较结果：首选「${result.primary.product.name}」${yuan(result.primary.product.price_cents)}（${result.primary.reason}）`
                    : result?.pending.length
                      ? `「${result.pending[0].product.name}」缺少${result.pending[0].missingAttrs.join("、") || "关键资料"}，列为待确认`
                      : "当前条件下没有符合的款"}
                </div>
                <ComparisonTable rows={board.comparison} highlight={result?.primary?.product.id} />
                <div className="flex flex-wrap gap-2">
                  <button className="btn-navy focus-ring" onClick={() => void runBoard(cond)}>
                    手动重试
                  </button>
                  <button className="btn-ghost focus-ring" onClick={() => startClarify(true)}>
                    修改条件
                  </button>
                </div>
                <FaultDrills onFault={(f) => void runBoard(cond, f)} />
              </div>
            ) : (
              <>
                <div className="mt-2">
                  {board.report.personas.map((p, idx) => (
                    <div key={p.key} className={`flex items-start gap-3 py-3.5 ${idx < 2 ? "border-b border-white/80" : ""}`}>
                      <span className="shrink-0 rounded-full shadow-[0_6px_14px_-8px_rgba(47,70,99,0.5)]">
                        <PersonaAvatar k={p.key} size={46} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2.5">
                          <span className="w-9 shrink-0 text-[15px] font-semibold text-[#1b2a3b]">{p.name}</span>
                          <span className="text-[15px] leading-relaxed text-[#22364d]">{p.line}</span>
                        </div>
                        {p.basis && <p className="mt-0.5 pl-[46px] text-[11px] text-[#7a8ba0]">依据：{p.basis}</p>}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-5">
                  <h3 className="text-xl font-medium tracking-wide text-[#1b2a3b]">{board.report.suggestionTitle}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#4a5d73]">{board.report.suggestionDetail}</p>
                  {result?.ties && <p className="mt-1.5 text-xs leading-relaxed text-[#55677c]">并列说明：{result.ties.note}</p>}
                </div>

                <div className="mt-5 grid grid-cols-2 gap-2">
                  {board.report.action?.kind === "spec_sheet" && (
                    <button className="btn-navy focus-ring" onClick={() => setSpecSheet(true)}>
                      {board.report.action.label}
                    </button>
                  )}
                  {board.report.action?.kind === "decision" && (
                    <button className="btn-navy focus-ring" onClick={() => setStage("decision")}>
                      {board.report.action.label}
                    </button>
                  )}
                  {!board.report.action && (
                    <button className="btn-navy focus-ring" onClick={() => setStage("decision")}>
                      查看决策卡
                    </button>
                  )}
                  <button className="btn-ghost focus-ring" onClick={onClose}>
                    再想想
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#2f4c6e]">
                  {board.report.action?.kind === "spec_sheet" && (
                    <button className="focus-ring underline underline-offset-2" onClick={() => setStage("decision")}>
                      查看决策卡 →
                    </button>
                  )}
                  <button className="focus-ring underline underline-offset-2" onClick={() => setShowCompare((v) => !v)}>
                    {showCompare ? "收起参数对比" : "完整参数对比"}
                  </button>
                </div>

                {showCompare && (
                  <div className="mt-3">
                    <ComparisonTable rows={board.comparison} highlight={result?.primary?.product.id} />
                  </div>
                )}

                <FaultDrills onFault={(f) => void runBoard(cond, f)} />
              </>
            )}
          </div>
        )}

        {/* ============ 尺寸表 ============ */}
        {stage === "board" && board && specSheet && (
          <div className="fade-up mt-4 flex flex-1 flex-col">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-medium text-[#2f4e3f] text-[#1f2e3f]">{(pendingCurrent?.product ?? product).name}</span>
              <span className="chip">尺寸与规格</span>
            </div>
            <div className="mt-3 rounded-2xl bg-white/65 p-3">
              <ul className="space-y-1.5 text-[13px]">
                {(category.attrs.length ? category.attrs : []).map((def) => {
                  const target = pendingCurrent?.product ?? product;
                  const v = target.attrs[def.name];
                  const missing = !v || v.value === "" || v.value == null;
                  return (
                    <li key={def.name} className="flex items-start gap-2 border-b border-white/70 pb-1.5 last:border-0 last:pb-0">
                      <span className="w-20 shrink-0 text-[#5c6f85]">{def.name}</span>
                      {missing ? (
                        <span className="flex-1 text-amber-800">
                          暂未提供{def.required ? " · 已列为待确认" : ""}
                        </span>
                      ) : !v.source ? (
                        <span className="flex-1 text-amber-800">
                          {v.value}
                          {v.unit ?? def.unit ?? ""} · 缺少来源，列为待确认
                        </span>
                      ) : (
                        <span className="flex-1 text-[#1f2e3f]">
                          {v.value}
                          {v.unit ?? def.unit ?? ""}
                          <span className="ml-1.5 text-[11px] text-[#7a8ba0]">来源：{v.source}</span>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
            {pendingCurrent && pendingCurrent.missingAttrs.length > 0 && (
              <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-3 text-sm leading-relaxed text-amber-900">
                「{pendingCurrent.product.name}」的{pendingCurrent.missingAttrs.join("、")}暂未提供，已记录为信息缺口；建议先咨询商家客服确认，再决定是否购买。
              </div>
            )}
            <div className="mt-4 flex gap-2">
              <button className="btn-navy focus-ring flex-1" onClick={() => setSpecSheet(false)}>
                知道了，返回董事会
              </button>
            </div>
            <button className="focus-ring mt-3 text-center text-xs text-[#2f4c6e] underline underline-offset-2" onClick={() => setStage("decision")}>
              查看决策卡 →
            </button>
          </div>
        )}

        {/* 董事会网络异常（无 board 数据） */}
        {stage === "board" && !board && !error && (
          <div className="mt-6 flex flex-1 flex-col items-center gap-3 text-center">
            <p className="text-sm text-[#55677c]">正在整理结果…</p>
          </div>
        )}
        {stage === "board" && !board && error && (
          <button className="btn-navy focus-ring mt-5" onClick={() => void runBoard(cond)}>
            重试
          </button>
        )}

        {/* ============ B05 决策卡 ============ */}
        {stage === "decision" && board && result && (
          <div className="mt-4 flex flex-1 flex-col">
            <div className="flex flex-wrap items-center gap-1.5">
              <CondChips cond={cond} />
              <button className="focus-ring ml-auto text-xs text-[#2f4c6e] underline underline-offset-2" onClick={() => startClarify(true)}>
                修改条件
              </button>
            </div>

            {board.degradedReason && (
              <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-3 text-xs leading-relaxed text-amber-900">
                {board.degradedMessage} 以下为规则比较结果。
              </div>
            )}

            {/* 有确定匹配：首选 + 备选 */}
            {result.status === "ok" && result.primary && (
              <div className="mt-3 flex flex-col gap-3">
                <DecisionCard
                  candidate={result.primary}
                  kind="primary"
                  isCurrent={result.primary.product.id === product.id}
                  priceDiffText={result.priceDiffs}
                  compareCurrentText={(() => {
                    if (result.primary!.product.id === product.id) return null;
                    const d = Math.round(result.primary!.product.price_cents - product.price_cents) / 100;
                    if (d > 0) return `比你在看的「${product.name}」贵 ¥${d}`;
                    if (d < 0) return `比你在看的「${product.name}」便宜 ¥${-d}`;
                    return null;
                  })()}
                  onPick={() => startHandoff(result.primary!.product)}
                />
                {result.alternatives.map((alt) => (
                  <DecisionCard
                    key={alt.product.id}
                    candidate={alt}
                    kind="alt"
                    isCurrent={alt.product.id === product.id}
                    priceDiffText={result.priceDiffs}
                    onPick={() => startHandoff(alt.product)}
                  />
                ))}
                {result.ties && <p className="text-xs leading-relaxed text-[#55677c]">并列说明：{result.ties.note}</p>}
              </div>
            )}

            {/* 仅有待确认款 */}
            {result.status === "pending" && (
              <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-3 text-sm leading-relaxed text-amber-900">
                资料不完整：以下款式缺少必要的资料或依据，确认前不能作为确定推荐。
              </div>
            )}

            {/* 无匹配 */}
            {result.status === "no_match" && (
              <div className="mt-3 rounded-2xl bg-white/65 p-4">
                <p className="text-base font-medium text-[#1f2e3f]">按现在的条件，没有合适的款</p>
                <p className="mt-1 text-xs leading-relaxed text-[#5c6f85]">下面是规则逐项核对后被排除的原因：</p>
                <ul className="mt-2 space-y-1.5 text-[13px] text-[#33475e]">
                  {result.excluded.map((e) => (
                    <li key={e.product.id} className="flex justify-between gap-3">
                      <span className="truncate">{e.product.name}</span>
                      <span className="shrink-0 text-[#8a5a22]">{e.reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* 待确认列表 */}
            {result.pending.length > 0 && result.status !== "pending" && (
              <div className="mt-1 flex flex-col gap-2">
                <p className="text-xs font-medium text-[#7a5a22]">待确认（不计入推荐）</p>
                {result.pending.map((pc) => (
                  <div key={pc.product.id} className="rounded-2xl border border-amber-200/80 bg-amber-50/60 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-[#1f2e3f]">
                        {pc.product.name}
                        {pc.product.id === product.id && <span className="ml-1.5 text-[11px] text-[#7a5a22]">你正在看的款</span>}
                      </span>
                      <span className="shrink-0 text-sm text-[#2f4c6e]">{yuan(pc.product.price_cents)}</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#7a5a22]">{pc.pendingReasons.join("；") || "资料待确认"}</p>
                  </div>
                ))}
              </div>
            )}

            {result.status === "pending" && result.pending.map((pc) => <PendingCard key={pc.product.id} candidate={pc} isCurrent={pc.product.id === product.id} />)}

            {/* 底部操作 */}
            <div className="mt-5 flex flex-wrap gap-2">
              <button className="btn-ghost focus-ring flex-1" onClick={() => startClarify(true)}>
                修改条件
              </button>
              {result.status === "no_match" || result.status === "pending" ? (
                <button className="btn-ghost focus-ring flex-1" onClick={() => setStage("support")}>
                  咨询客服
                </button>
              ) : null}
              <button className="btn-ghost focus-ring flex-1" onClick={() => setStage("declined")}>
                先不买
              </button>
            </div>

            <button className="focus-ring mt-3 text-center text-xs text-[#2f4c6e] underline underline-offset-2" onClick={() => setStage("board")}>
              ← 回到董事会
            </button>

            <FaultDrills onFault={(f) => void runBoard(cond, f)} />
          </div>
        )}

        {/* ============ B06 模拟交接 ============ */}
        {stage === "handoff" && chosen && (
          <div className="mt-4 flex flex-1 flex-col">
            <div className="rounded-2xl bg-white/65 p-4">
              <p className="text-sm font-medium text-[#1f2e3f]">{chosen.name}</p>
              <p className="mt-1 text-xs text-[#5c6f85]">
                规格：{chosen.spec_label || "标准规格"} · {chosen.stock_status === "in_stock" ? "有货" : "缺货"}
              </p>
              <p className="mt-1 text-base font-semibold text-[#2f4c6e]">{yuan(chosen.price_cents)}</p>
            </div>

            {recheckBusy && <p className="pulse-soft mt-4 text-sm text-[#55677c]">正在向店铺重新核对价格与库存…</p>}

            {recheck?.status === "ok" && (
              <div className="fade-up mt-4 flex flex-1 flex-col">
                <p className="text-sm leading-relaxed text-[#33475e]">已重新核对：价格与库存和刚才一致。确认后才交给原平台；在样店里只做模拟加购。</p>
                <button className="btn-navy focus-ring mt-4 w-full" onClick={confirmAdd}>
                  确认模拟加购
                </button>
                <button className="btn-ghost focus-ring mt-2 w-full" onClick={() => setStage("decision")}>
                  返回决策卡
                </button>
              </div>
            )}

            {(recheck?.status === "changed" || recheck?.status === "error") && (
              <div className="fade-up mt-4 rounded-2xl border border-amber-200 bg-amber-50/85 p-4" role="alert">
                <p className="text-sm font-semibold text-amber-900">{recheck.status === "changed" ? "价格或库存有变动，已暂停交接" : "核对失败"}</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px] text-amber-900">
                  {recheck.changes.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
                {recheck.product && (
                  <p className="mt-2 text-[13px] text-amber-900">
                    最新信息：{yuan(recheck.product.price_cents)} · {recheck.product.stock_status === "in_stock" ? "有货" : "缺货"}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {recheck.product && recheck.product.stock_status === "in_stock" && (
                    <button
                      className="btn-navy focus-ring"
                      onClick={() => {
                        const fresh = recheck.product!;
                        setChosen(fresh);
                        void doRecheck(fresh);
                      }}
                    >
                      重新核对并继续
                    </button>
                  )}
                  <button className="btn-ghost focus-ring" onClick={() => setStage("decision")}>
                    返回决策卡
                  </button>
                </div>
              </div>
            )}

            {recheck?.status === "missing" && (
              <div className="fade-up mt-4 rounded-2xl border border-amber-200 bg-amber-50/85 p-4">
                <p className="text-sm text-amber-900">商品已下架或不可购买，无法继续交接。</p>
                <button className="btn-ghost focus-ring mt-3" onClick={() => setStage("decision")}>
                  返回决策卡
                </button>
              </div>
            )}

            {!recheckBusy && recheck?.status === "ok" && (
              <p className="mt-3 text-center text-[11px] text-[#7a8ba0]">体验样店 · 不产生真实订单</p>
            )}
          </div>
        )}

        {/* ============ 完成 ============ */}
        {stage === "done" && chosen && (
          <div className="fade-up mt-8 flex flex-1 flex-col items-center text-center">
            <div className="grid h-16 w-16 place-items-center rounded-full bg-[#2f4c6e] text-3xl text-white shadow-[0_14px_30px_-12px_rgba(34,56,79,.8)]">✓</div>
            <h3 className="mt-4 text-xl font-semibold text-[#1b2a3b]">已模拟加入购物车</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#55677c]">体验样店 · 不产生真实订单。在正式接入后，这一步会把确认好的规格交回原平台。</p>
            <div className="mt-4 w-full rounded-2xl bg-white/65 p-3 text-left text-sm">
              <p className="font-medium text-[#1f2e3f]">{chosen.name}</p>
              <p className="mt-0.5 text-xs text-[#5c6f85]">{chosen.spec_label || "标准规格"}</p>
              <p className="mt-1 font-semibold text-[#2f4c6e]">{yuan(chosen.price_cents)}</p>
            </div>
            <div className="mt-5 flex w-full gap-2">
              <button
                className="btn-ghost focus-ring flex-1"
                onClick={() => router.push(`/store?store=${store.slug}`)}
              >
                继续逛逛
              </button>
              <button className="btn-ghost focus-ring flex-1" onClick={onClose}>
                关闭
              </button>
            </div>
            <button
              className="btn-navy focus-ring mt-2 w-full"
              onClick={() => {
                void track({ store: store.id, productId: chosen.id, type: "pay", payload: { simulated: true } });
                setStage("paid");
              }}
            >
              模拟支付成功（演示）
            </button>
            <p className="mt-1.5 text-center text-[11px] text-[#7a8ba0]">仅记录为演示数据，不会产生真实扣款</p>
          </div>
        )}

        {/* ============ 模拟支付完成 ============ */}
        {stage === "paid" && chosen && (
          <div className="fade-up mt-8 flex flex-1 flex-col items-center text-center">
            <div className="grid h-16 w-16 place-items-center rounded-full bg-emerald-600 text-3xl text-white shadow-[0_14px_30px_-12px_rgba(5,120,87,.7)]">✓</div>
            <h3 className="mt-4 text-xl font-semibold text-[#1b2a3b]">已模拟支付成功</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#55677c]">
              体验样店 · 不产生真实扣款。这笔“订单”只用于演示后台对“下单付款”环节的耗时与流失分析，不代表真实成交。
            </p>
            <div className="mt-4 w-full rounded-2xl bg-white/65 p-3 text-left text-sm">
              <p className="font-medium text-[#1f2e3f]">{chosen.name}</p>
              <p className="mt-0.5 text-xs text-[#5c6f85]">{chosen.spec_label || "标准规格"} · 模拟支付</p>
              <p className="mt-1 font-semibold text-[#2f4c6e]">{yuan(chosen.price_cents)}（未真实扣款）</p>
            </div>
            <div className="mt-5 flex w-full gap-2">
              <button className="btn-ghost focus-ring flex-1" onClick={() => router.push(`/store?store=${store.slug}`)}>
                继续逛逛
              </button>
              <button className="btn-navy focus-ring flex-1" onClick={onClose}>
                关闭
              </button>
            </div>
          </div>
        )}

        {/* ============ 先不买 ============ */}
        {stage === "declined" && (
          <div className="fade-up mt-6 flex flex-1 flex-col items-center text-center">
            <div className="grid h-14 w-14 place-items-center rounded-full bg-white/80 text-2xl text-[#2f4c6e]">☕</div>
            <h3 className="mt-4 text-xl font-semibold text-[#1b2a3b]">先不买也很好</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#55677c]">
              已为你记录这次咨询。不会产生任何订单，也不会触发加购；想好了随时可以回来看参数和结论。
            </p>
            <div className="mt-5 flex w-full gap-2">
              <button className="btn-ghost focus-ring flex-1" onClick={onClose}>
                继续逛逛
              </button>
              <button
                className="btn-navy focus-ring flex-1"
                onClick={() => {
                  const last = board?.result;
                  if (last) setStage("decision");
                  else setStage("board");
                }}
              >
                再看看结论
              </button>
            </div>
          </div>
        )}

        {/* ============ 咨询客服 ============ */}
        {stage === "support" && (
          <div className="fade-up mt-5 flex flex-1 flex-col">
            <div className="rounded-2xl bg-white/65 p-4 text-sm leading-relaxed text-[#33475e]">
              当前问题涉及缺少资料或需要专业判断，AI 导购不会替你猜测。
              <br />
              建议在商品页联系商家客服确认；体验样店里这个按钮不会发送任何消息。
            </div>
            <div className="mt-4 flex gap-2">
              <button className="btn-ghost focus-ring flex-1" onClick={() => setStage("decision")}>
                返回决策卡
              </button>
              <button className="btn-navy focus-ring flex-1" onClick={() => setStage("declined")}>
                先不买
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------ 子组件 ------------------------------ */

function DecisionCard({
  candidate,
  kind,
  isCurrent,
  priceDiffText,
  compareCurrentText,
  onPick,
}: {
  candidate: Candidate;
  kind: "primary" | "alt";
  isCurrent: boolean;
  priceDiffText: DecisionResult["priceDiffs"];
  compareCurrentText?: string | null;
  onPick: () => void;
}) {
  const p = candidate.product;
  const diff = priceDiffText.find((d) => d.productId === p.id);
  return (
    <div className={`fade-up rounded-3xl p-4 ${kind === "primary" ? "bg-white/80 shadow-[0_14px_30px_-18px_rgba(47,70,99,0.45)]" : "bg-white/55"}`}>
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.image} alt="" className="h-16 w-20 shrink-0 rounded-xl bg-white/60 object-contain" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${kind === "primary" ? "bg-[#2f4c6e] text-white" : "bg-white text-[#2f4c6e] shadow-sm"}`}>
              {kind === "primary" ? "首选" : "备选"}
            </span>
            {isCurrent && <span className="rounded-full bg-[#e8eef7] px-2 py-0.5 text-[11px] text-[#2f4c6e]">你正在看的款</span>}
          </div>
          <p className="mt-1 break-words text-[15px] font-semibold leading-snug text-[#1f2e3f]">{p.name}</p>
          <p className="text-xs text-[#5c6f85]">规格：{p.spec_label || "标准规格"}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-base font-semibold text-[#2f4c6e]">{yuan(p.price_cents)}</p>
          {diff && <p className="mt-0.5 text-[11px] text-[#5c6f85]">{diff.text}</p>}
          {!diff && compareCurrentText && <p className="mt-0.5 max-w-[140px] text-[11px] leading-snug text-[#5c6f85]">{compareCurrentText}</p>}
        </div>
      </div>

      <div className="mt-3 space-y-1 text-[13px] leading-relaxed">
        <p className="text-[#22364d]">
          <span className="font-medium text-[#2f4c6e]">理由：</span>
          {candidate.reason}
        </p>
        <p className="text-[#8a5a22]">
          <span className="font-medium">注意：</span>
          {candidate.drawback || "无明显短板"}
        </p>
      </div>

      <EvidenceDetails items={candidate.evidence} />

      <button className={`${kind === "primary" ? "btn-navy" : "btn-ghost"} focus-ring mt-3 w-full !py-2.5 !text-[13px]`} onClick={onPick}>
        选这个规格
      </button>
    </div>
  );
}

function PendingCard({ candidate, isCurrent }: { candidate: Candidate; isCurrent: boolean }) {
  const p = candidate.product;
  return (
    <div className="fade-up mt-3 rounded-3xl border border-amber-200/80 bg-white/70 p-4">
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.image} alt="" className="h-16 w-20 shrink-0 rounded-xl bg-white/60 object-contain" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">待确认</span>
            {isCurrent && <span className="rounded-full bg-[#e8eef7] px-2 py-0.5 text-[11px] text-[#2f4c6e]">你正在看的款</span>}
          </div>
          <p className="mt-1 break-words text-[15px] font-semibold leading-snug text-[#1f2e3f]">{p.name}</p>
          <p className="text-xs text-[#5c6f85]">规格：{p.spec_label || "标准规格"}</p>
        </div>
        <p className="shrink-0 text-base font-semibold text-[#2f4c6e]">{yuan(p.price_cents)}</p>
      </div>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-[#7a5a22]">
        {candidate.pendingReasons.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      <EvidenceDetails items={candidate.evidence} />
    </div>
  );
}

function FaultDrills({ onFault }: { onFault: (f: FaultKind) => void }) {
  return (
    <details className="mt-5 text-xs text-[#7a8ba0]">
      <summary className="focus-ring cursor-pointer select-none">故障演练（验收用，T05）</summary>
      <div className="mt-2 flex flex-wrap gap-2">
        <button className="chip focus-ring" onClick={() => onFault("timeout")}>
          模拟超时
        </button>
        <button className="chip focus-ring" onClick={() => onFault("invalid")}>
          模拟非法结果
        </button>
        <button className="chip focus-ring" onClick={() => onFault("budget")}>
          模拟预算耗尽
        </button>
      </div>
    </details>
  );
}
