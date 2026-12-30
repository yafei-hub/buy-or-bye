"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { SectionCard, type MetricsData, type ProductDiagnosis } from "@/components/admin/shared";

function fmtSec(sec: number | null | undefined): string {
  if (sec === null || sec === undefined) return "暂无数据";
  if (sec < 60) return `${sec} 秒`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s ? `${m} 分 ${s} 秒` : `${m} 分钟`;
}

function pctText(r: number | null | undefined): string {
  if (r === null || r === undefined) return "暂无数据";
  return `${Math.round(r * 100)}%`;
}

const KIND_META: Record<ProductDiagnosis["reason"]["kind"], { label: string; cls: string }> = {
  price: { label: "价格犹豫", cls: "bg-amber-100 text-amber-800" },
  info: { label: "信息不足", cls: "bg-sky-100 text-sky-800" },
  choice: { label: "选择困难", cls: "bg-violet-100 text-violet-800" },
  weak: { label: "转化偏弱", cls: "bg-rose-100 text-rose-700" },
  smooth: { label: "转化顺畅", cls: "bg-emerald-100 text-emerald-800" },
};

export default function AdminInsightsPage() {
  const sp = useSearchParams();
  const storeId = sp.get("store") ?? "store-bag";
  const [days, setDays] = useState(7);
  const [data, setData] = useState<MetricsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/metrics?store=${encodeURIComponent(storeId)}&days=${days}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(res.status === 403 ? "未接入：当前身份无权查看该店铺数据。" : (json.message as string) ?? "加载失败，请重试");
      else setData(json as MetricsData);
    } catch {
      setError("网络异常，加载失败。筛选条件已保留，可直接重试。");
    }
    setLoading(false);
  }, [storeId, days]);

  useEffect(() => {
    void load();
  }, [load]);

  const d = data;
  const steps = d?.durations.steps ?? [];
  const payStep = steps.find((s) => s.step === "pay");
  const funnels = d?.metrics.funnel ?? [];
  const exposure = d?.metrics.exposureSessions ?? 0;
  const chain = [
    { label: "入口曝光", sessions: exposure },
    ...funnels.slice(1).map((f) => ({ label: f.label.replace("（模拟）", ""), sessions: f.sessions })),
    { label: "模拟支付", sessions: payStep?.toSessions ?? 0 },
  ];
  const diagnostics = d?.diagnostics ?? [];
  const issues = diagnostics.filter((x) => x.needsAttention);
  const shown = onlyIssues ? issues : diagnostics;
  const kindCounts = (Object.keys(KIND_META) as ProductDiagnosis["reason"]["kind"][]).map((k) => ({ k, n: diagnostics.filter((x) => x.reason.kind === k).length }));
  const toCartTotal = d?.durations.totals.find((t) => t.key === "to_cart");
  const toPayTotal = d?.durations.totals.find((t) => t.key === "to_pay");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[26px] font-semibold tracking-wide text-[#1b2a3b]">转化诊断</h1>
          <span className="rounded-full bg-white/70 px-3 py-1 text-xs text-[#55677c] shadow-sm">全链路耗时 · 逐商品阻碍分析</span>
          {d && <span className="text-xs text-[#7a8ba0]">v{d.store.version} · {d.store.name}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="时间范围" value={days} onChange={(e) => setDays(Number(e.target.value))} className="focus-ring rounded-full border border-white/90 bg-white/80 px-3.5 py-2 text-[13px] text-[#1f2e3f] shadow-sm">
            <option value={7}>最近 7 天</option>
            <option value={30}>最近 30 天</option>
            <option value={60}>最近 60 天</option>
          </select>
          <Link href={`/admin?store=${storeId}`} className="btn-ghost focus-ring !py-2 !text-[13px]">
            ← 返回概览
          </Link>
        </div>
      </div>

      {error && (
        <SectionCard>
          <p className="text-sm text-amber-900">{error}</p>
          <button className="btn-navy focus-ring mt-3 !py-2 !text-[13px]" onClick={() => void load()}>重试</button>
        </SectionCard>
      )}
      {!d && loading && <SectionCard><p className="pulse-soft text-sm text-[#55677c]">正在计算转化耗时与商品诊断…</p></SectionCard>}

      {d && (
        <>
          {/* 全链路耗时 */}
          <SectionCard>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-[17px] font-semibold text-[#1b2a3b]">全链路耗时（最近 {days} 天）</h2>
                <p className="mt-0.5 text-xs text-[#7a8ba0]">从用户看到入口到模拟支付，每一步之间的平均 / 中位停留时间（同一会话内配对计算）</p>
              </div>
              <div className="text-xs text-[#55677c]">
                曝光 → 加入购物车：<strong className="text-[#1b2a3b]">{fmtSec(toCartTotal?.avgSec)}</strong>
                <span className="mx-1.5 text-[#c3cedd]">|</span>
                曝光 → 模拟支付：<strong className="text-[#1b2a3b]">{fmtSec(toPayTotal?.avgSec)}</strong>
              </div>
            </div>

            {exposure === 0 ? (
              <p className="mt-4 rounded-2xl bg-white/55 p-4 text-xs text-[#7a8ba0]">暂无数据：当前筛选条件下还没有样本。</p>
            ) : (
              <>
                <ol className="mt-4 flex flex-col gap-2 lg:flex-row lg:items-stretch lg:gap-1.5">
                  {chain.map((node, i) => {
                    const dur = i === 0 ? null : steps[i - 1];
                    const prev = i === 0 ? null : chain[i - 1];
                    const rate = prev && prev.sessions ? node.sessions / prev.sessions : null;
                    return (
                      <li key={node.label} className="flex flex-1 flex-col items-stretch">
                        {dur && (
                          <div className="mb-1.5 rounded-xl bg-white/70 px-2 py-1.5 text-center text-[11px] leading-snug text-[#33475e] shadow-sm">
                            <div className="font-medium text-[#2f4c6e]">
                              {dur.avgSec === null ? "暂无数据" : `平均 ${fmtSec(dur.avgSec)}`}
                            </div>
                            <div className="text-[#7a8ba0]">
                              {dur.medianSec === null ? "—" : `中位 ${fmtSec(dur.medianSec)}`}
                              {dur.samples ? ` · ${dur.samples} 人` : ""}
                            </div>
                          </div>
                        )}
                        <div className={`flex-1 rounded-2xl p-3 text-center ${i === 0 ? "bg-[#2f4c6e] text-white" : i === chain.length - 1 ? "bg-emerald-700 text-white" : "bg-white/70 text-[#1f2e3f]"}`}>
                          <p className="text-[11px] opacity-80">{i === 0 ? "起点" : `第 ${i} 步`}</p>
                          <p className="mt-0.5 text-[13px] font-semibold">{node.label}</p>
                          <p className="mt-1 text-lg font-semibold tabular-nums">{node.sessions.toLocaleString("zh-CN")}</p>
                          {rate !== null && <p className="text-[11px] opacity-85">环节转化 {pctText(rate)}</p>}
                        </div>
                      </li>
                    );
                  })}
                </ol>

                {/* 步骤流失 */}
                <div className="mt-4 rounded-2xl bg-white/55 p-3.5">
                  <p className="text-xs font-medium text-[#55677c]">各步骤流失（与上一步相比）</p>
                  <div className="mt-2.5 flex flex-col gap-2.5">
                    {steps.map((s, i) => {
                      const from = chain[i];
                      const to = chain[i + 1];
                      const r = from && from.sessions ? (to?.sessions ?? 0) / from.sessions : null;
                      return (
                        <div key={s.step} className="flex items-center gap-3 text-[13px]">
                          <span className="w-[168px] shrink-0 text-[#33475e] sm:w-[210px]">{s.label}</span>
                          <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-white/70">
                            <div className="h-full rounded-full bg-[#2f4c6e]" style={{ width: `${Math.max(2, Math.round((r ?? 0) * 100))}%` }} />
                          </div>
                          <span className="w-12 shrink-0 text-right font-semibold tabular-nums text-[#1b2a3b]">{pctText(r)}</span>
                          <span className="hidden w-24 shrink-0 text-right text-[11px] tabular-nums text-[#7a8ba0] sm:inline">
                            {to?.sessions ?? 0} / {from?.sessions ?? 0}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-[11px] text-[#7a8ba0]">“模拟支付”为体验样店演示数据，不代表真实成交；真实支付转化率仍显示「未接入」。</p>
                </div>
              </>
            )}
          </SectionCard>

          {/* 商品诊断 */}
          <SectionCard>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[17px] font-semibold text-[#1b2a3b]">商品转化诊断（{diagnostics.length} 款有曝光）</h2>
                <p className="mt-0.5 text-xs text-[#7a8ba0]">
                  找出每款商品最大的阻碍环节、主要顾虑与平均决策耗时，并给出针对性建议。模拟支付为演示数据，不代表真实成交。
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => setOnlyIssues(false)} aria-pressed={!onlyIssues} className={`chip focus-ring !px-3.5 !py-1.5 !text-xs ${!onlyIssues ? "chip-active" : ""}`}>
                  全部商品 {diagnostics.length}
                </button>
                <button onClick={() => setOnlyIssues(true)} aria-pressed={onlyIssues} className={`chip focus-ring !px-3.5 !py-1.5 !text-xs ${onlyIssues ? "chip-active" : ""}`}>
                  仅看需优化 {issues.length}
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {kindCounts.map(({ k, n }) => (
                <span key={k} className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${KIND_META[k].cls}`}>
                  {KIND_META[k].label} {n}
                </span>
              ))}
            </div>

            <div className="mt-3 flex flex-col gap-2">
              {shown.length === 0 && (
                <p className="rounded-2xl bg-white/55 p-4 text-xs text-[#7a8ba0]">
                  {onlyIssues ? "当前没有需要优化的商品：各商品转化顺畅。" : "暂无数据：当前条件下还没有商品曝光。"}
                </p>
              )}
              {shown.map((p) => {
                const open = openId === p.productId;
                const dur = d.durationsByProduct[p.productId];
                const km = KIND_META[p.reason.kind];
                return (
                  <div key={p.productId} className="rounded-2xl bg-white/60">
                    <button
                      onClick={() => setOpenId(open ? null : p.productId)}
                      aria-expanded={open}
                      className="focus-ring flex w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl p-3.5 text-left transition hover:bg-white/80"
                    >
                      <div className="min-w-[180px] flex-1">
                        <p className="text-sm font-medium text-[#1f2e3f]">{p.name}</p>
                        <p className="mt-0.5 text-[11px] text-[#7a8ba0]">
                          {p.category} · 曝光 {p.sessions.exposure} · 打开 {p.sessions.open} · 加购 {p.sessions.addToCart} · 模拟支付 {p.sessions.pay}
                        </p>
                      </div>
                      <div className="w-[150px] shrink-0">
                        <p className="text-[11px] text-[#7a8ba0]">最大阻碍环节</p>
                        {p.bottleneck ? (
                          <p className="text-[13px] font-medium text-[#1f2e3f]">
                            {p.bottleneck.label.replace(" → ", "→")}
                            <span className="ml-1 text-rose-700">{pctText(p.bottleneck.rate)}</span>
                          </p>
                        ) : (
                          <p className="text-[13px] text-[#7a8ba0]">样本不足</p>
                        )}
                      </div>
                      <div className="w-[120px] shrink-0">
                        <p className="text-[11px] text-[#7a8ba0]">主要顾虑</p>
                        {p.mainConcern ? (
                          <p className="text-[13px] font-medium text-[#1f2e3f]">
                            {p.mainConcern.label} <span className="text-[#5c6f85]">{pctText(p.mainConcern.pct)}</span>
                          </p>
                        ) : (
                          <p className="text-[13px] text-[#7a8ba0]">—</p>
                        )}
                      </div>
                      <div className="w-[150px] shrink-0">
                        <p className="text-[11px] text-[#7a8ba0]">平均决策耗时</p>
                        <p className="text-[13px] font-medium text-[#1f2e3f]">
                          加购 {fmtSec(p.avgSeconds.toCart)}
                          <span className="mx-1 text-[#c3cedd]">/</span>支付 {fmtSec(p.avgSeconds.toPay)}
                        </p>
                      </div>
                      <div className="min-w-[200px] flex-[1.3]">
                        <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium ${km.cls}`}>{km.label}</span>
                        <p className="mt-1 text-xs leading-relaxed text-[#33475e]">{p.reason.text}</p>
                      </div>
                      <span className="shrink-0 text-xs text-[#2f4c6e]" aria-hidden="true">{open ? "收起 ▲" : "展开 ▼"}</span>
                    </button>

                    {open && (
                      <div className="fade-up border-t border-white/70 p-3.5">
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                          <div>
                            <p className="text-xs font-medium text-[#55677c]">各步骤转化率</p>
                            <div className="mt-2 flex flex-col gap-2">
                              {p.steps.map((s) => (
                                <div key={s.step} className="flex items-center gap-2 text-xs">
                                  <span className="w-[176px] shrink-0 text-[#33475e]">{s.label}</span>
                                  <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-white/75">
                                    <div className={`h-full rounded-full ${p.bottleneck?.step === s.step ? "bg-rose-500" : "bg-[#2f4c6e]"}`} style={{ width: `${Math.max(2, Math.round((s.rate ?? 0) * 100))}%` }} />
                                  </div>
                                  <span className="w-10 shrink-0 text-right font-medium tabular-nums text-[#1f2e3f]">{pctText(s.rate)}</span>
                                  <span className="w-14 shrink-0 text-right text-[11px] tabular-nums text-[#7a8ba0]">{s.toSessions}/{s.fromSessions}</span>
                                </div>
                              ))}
                            </div>

                            <p className="mt-3 text-xs font-medium text-[#55677c]">每步平均 / 中位停留耗时</p>
                            <div className="mt-1.5 grid grid-cols-1 gap-1 text-xs text-[#33475e] sm:grid-cols-2">
                              {(dur?.steps ?? []).map((s) => (
                                <p key={s.step} className="rounded-lg bg-white/70 px-2.5 py-1.5">
                                  <span className="text-[#5c6f85]">{s.label.replace(" → ", "→")}：</span>
                                  {s.avgSec === null ? "暂无数据" : `平均 ${fmtSec(s.avgSec)} · 中位 ${fmtSec(s.medianSec)}`}
                                </p>
                              ))}
                            </div>
                          </div>

                          <div>
                            <p className="text-xs font-medium text-[#55677c]">用户顾虑分布（该商品会话）</p>
                            {p.concerns.length === 0 ? (
                              <p className="mt-1.5 text-xs text-[#7a8ba0]">暂无顾虑标签记录</p>
                            ) : (
                              <div className="mt-2 flex flex-col gap-1.5">
                                {p.concerns.map((c) => (
                                  <div key={c.label} className="flex items-center gap-2 text-xs">
                                    <span className="w-16 shrink-0 text-[#33475e]">{c.label}</span>
                                    <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-white/75">
                                      <div className="h-full rounded-full bg-[#6f8fb3]" style={{ width: `${Math.max(2, Math.round(c.pct * 100))}%` }} />
                                    </div>
                                    <span className="w-24 shrink-0 text-right tabular-nums text-[#33475e]">
                                      {pctText(c.pct)}（{c.count} 次）
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}

                            <p className="mt-3 text-xs font-medium text-[#55677c]">诊断建议</p>
                            <p className="mt-1 rounded-xl bg-white/75 p-2.5 text-xs leading-relaxed text-[#33475e]">{p.suggestion}</p>

                            {p.gapFields.length > 0 && (
                              <>
                                <p className="mt-3 text-xs font-medium text-[#55677c]">当前缺口字段</p>
                                <div className="mt-1.5 flex flex-wrap gap-2">
                                  {p.gapFields.map((f) => (
                                    <Link
                                      key={f}
                                      href={`/admin/products?store=${storeId}&product=${p.productId}&field=${encodeURIComponent(f)}&from=gaps&days=${days}`}
                                      className="chip focus-ring !text-xs"
                                    >
                                      {f} · 去补资料 →
                                    </Link>
                                  ))}
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </SectionCard>

          <p className="px-1 text-[11px] leading-relaxed text-[#7a8ba0]">
            口径说明：步骤转化要求前后两步在同一会话内都发生；最大阻碍环节取「前一步会话数 ≥ 8」的步骤中转化率最低的一步；顾虑占比来自买家在顾虑面板主动选择的标签；耗时按同一会话内相邻事件的时间差取平均与中位数。
            模拟支付为体验样店演示数据，不代表真实成交；真实支付转化率仍为「未接入」。
          </p>
        </>
      )}
    </div>
  );
}
