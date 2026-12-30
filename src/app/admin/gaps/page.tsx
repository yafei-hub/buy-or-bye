"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { SectionCard, fmtTime, type GapItem, type MetricsData } from "@/components/admin/shared";
import type { ComparisonRow, DecisionResult } from "@/lib/decision/engine";
import type { BoardReport } from "@/lib/ai/types";
import { PersonaAvatar } from "@/components/shop/avatars";

type PreviewState =
  | { status: "closed" }
  | { status: "loading"; gap: { productId: string; productName: string; field: string; sampleConditions: Record<string, unknown> } }
  | {
      status: "done";
      gap: { productId: string; productName: string; field: string; sampleConditions: Record<string, unknown> };
      result: DecisionResult;
      report: BoardReport | null;
      degradedReason?: string;
      comparison: ComparisonRow[];
    }
  | { status: "error"; gap: { productId: string; productName: string; field: string; sampleConditions: Record<string, unknown> }; message: string };

type PreviewTarget = { productId: string; productName: string; field: string; sampleConditions: Record<string, unknown> };

function ratioText(x: { missing: number; total: number; ratio: number | null }): string {
  if (x.total === 0 || x.ratio === null) return "暂无数据（该时间窗内没有报告）";
  return `未回答 ${x.missing} / ${x.total} 条 · ${Math.round(x.ratio * 100)}%`;
}

function condText(cond: Record<string, unknown>): string {
  const parts: string[] = [];
  if (cond.budgetMax !== undefined && cond.budgetMax !== null) parts.push(`预算 ¥${cond.budgetMax}`);
  if (typeof cond.usage === "string" && cond.usage) parts.push(cond.usage);
  if (Array.isArray(cond.preferences)) cond.preferences.forEach((p) => parts.push(String(p)));
  return parts.join(" · ") || "未记录条件";
}

export default function AdminGapsPage() {
  const sp = useSearchParams();
  const storeId = sp.get("store") ?? "store-bag";
  const [days, setDays] = useState(Number(sp.get("days") ?? 7) || 7);
  const [data, setData] = useState<MetricsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<PreviewState>({ status: "closed" });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/metrics?store=${encodeURIComponent(storeId)}&days=${days}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError((json.message as string) ?? "加载失败");
      else setData(json as MetricsData);
    } catch {
      setError("网络异常，加载失败。筛选条件已保留，可直接重试。");
    }
    setLoading(false);
  }, [storeId, days]);

  useEffect(() => {
    void load();
  }, [load]);

  async function openPreview(target: PreviewTarget) {
    setPreview({ status: "loading", gap: target });
    try {
      const res = await fetch("/api/guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ store: storeId, productId: target.productId, stage: "board", conditions: target.sampleConditions ?? {}, preview: true }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPreview({ status: "error", gap: target, message: (json.error as string) ?? "预览失败" });
        return;
      }
      setPreview({
        status: "done",
        gap: target,
        result: json.result as DecisionResult,
        report: json.report as BoardReport | null,
        degradedReason: json.degradedReason as string | undefined,
        comparison: (json.comparison as ComparisonRow[]) ?? [],
      });
    } catch {
      setPreview({ status: "error", gap: target, message: "网络异常" });
    }
  }

  const gaps: GapItem[] = data?.gaps ?? [];
  const comparisons = data?.fillComparisons ?? [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[26px] font-semibold tracking-wide text-[#1b2a3b]">信息缺口</h1>
          <span className="rounded-full bg-white/70 px-3 py-1 text-xs text-[#55677c] shadow-sm">按商品聚合 · 来自导购报告</span>
        </div>
        <select aria-label="时间范围" value={days} onChange={(e) => setDays(Number(e.target.value))} className="focus-ring rounded-full border border-white/90 bg-white/80 px-3.5 py-2 text-[13px] text-[#1f2e3f] shadow-sm">
          <option value={7}>最近 7 天</option>
          <option value={30}>最近 30 天</option>
        </select>
      </div>

      <p className="px-1 text-xs text-[#7a8ba0]">返回本页时会保留日期与筛选条件；点“补充资料”会跳到商品资料并聚焦缺失字段。</p>

      {error && (
        <SectionCard>
          <p className="text-sm text-amber-900">{error}</p>
          <button className="btn-navy focus-ring mt-3 !py-2 !text-[13px]" onClick={() => void load()}>重试</button>
        </SectionCard>
      )}
      {loading && !data && <SectionCard><p className="pulse-soft text-sm text-[#55677c]">正在加载信息缺口…</p></SectionCard>}

      {data && (
        <>
          <SectionCard>
            <h2 className="text-[17px] font-semibold text-[#1b2a3b]">当前缺失字段</h2>
            <div className="thin-scroll mt-3 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="text-xs text-[#7a8ba0]">
                  <tr className="border-b border-white/80">
                    <th className="py-2.5 pr-4 font-medium">商品</th>
                    <th className="py-2.5 pr-4 font-medium">缺失信息</th>
                    <th className="py-2.5 pr-4 font-medium">用户提问次数</th>
                    <th className="py-2.5 pr-4 font-medium">最近出现</th>
                    <th className="py-2.5 text-right font-medium">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {gaps.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-xs text-[#7a8ba0]">暂无信息缺口</td>
                    </tr>
                  )}
                  {gaps.map((g) => (
                    <tr key={`${g.productId}-${g.field}`} className="border-b border-white/60 last:border-0">
                      <td className="py-3 pr-4 font-medium text-[#1f2e3f]">{g.productName}</td>
                      <td className="py-3 pr-4 text-[#33475e]">{g.field}</td>
                      <td className="py-3 pr-4 tabular-nums text-[#33475e]">{g.count} 次</td>
                      <td className="py-3 pr-4 text-xs text-[#7a8ba0]">{fmtTime(g.lastAt)}</td>
                      <td className="py-3 text-right">
                        <Link
                          href={`/admin/products?store=${storeId}&product=${g.productId}&field=${encodeURIComponent(g.field)}&from=gaps&days=${days}`}
                          className="btn-navy focus-ring !px-4 !py-1.5 !text-xs"
                        >
                          补充资料
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>

          <SectionCard>
            <h2 className="text-[17px] font-semibold text-[#1b2a3b]">补录前后对比</h2>
            <p className="mt-0.5 text-xs text-[#7a8ba0]">以补录时刻为中心，前后各取相同长度（7 天）的时间窗口，比较同一字段的“未回答比例”。</p>
            {comparisons.length === 0 ? (
              <p className="mt-4 rounded-2xl bg-white/55 p-4 text-xs leading-relaxed text-[#7a8ba0]">
                还没有补录记录。在“商品资料”里补上缺失字段并发布后，这里会出现前后对比，并可“重新预览原问题”。
              </p>
            ) : (
              <div className="mt-3 flex flex-col gap-3">
                {comparisons.map((c) => {
                  const target: PreviewTarget = { productId: c.productId, productName: c.productName, field: c.field, sampleConditions: c.sampleConditions ?? {} };
                  return (
                    <div key={`${c.productId}-${c.field}-${c.filledAt}`} className="rounded-2xl bg-white/60 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-[#1f2e3f]">
                            {c.productName} · {c.field}
                          </p>
                          <p className="text-[11px] text-[#7a8ba0]">补录并发布于 {fmtTime(c.filledAt)}</p>
                        </div>
                        <button className="btn-ghost focus-ring !px-4 !py-1.5 !text-xs" onClick={() => void openPreview(target)}>
                          重新预览原问题
                        </button>
                      </div>
                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                        <div className="rounded-xl bg-white/70 px-3 py-2 text-xs text-[#33475e]">
                          <span className="text-[#7a8ba0]">补录前 7 天：</span>
                          {ratioText(c.before)}
                        </div>
                        <span className="hidden text-center text-[#7a8ba0] sm:block">→</span>
                        <div className="rounded-xl bg-white/70 px-3 py-2 text-xs text-[#33475e]">
                          <span className="text-[#7a8ba0]">补录后 7 天：</span>
                          {ratioText(c.after)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>
        </>
      )}

      {/* 重新预览原问题 */}
      {preview.status !== "closed" && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#c9d5e6]/45 p-3 backdrop-blur-[2px] sm:items-center" role="dialog" aria-modal="true" aria-label="重新预览原问题">
          <div className="glass thin-scroll max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-[28px] p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[20px] font-semibold text-[#1b2a3b]">重新预览原问题</h2>
                <p className="mt-1 text-xs text-[#5c6f85]">
                  {preview.gap.productName} · 原问题条件：{condText(preview.gap.sampleConditions ?? {})}
                </p>
              </div>
              <button className="focus-ring grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/80 text-lg text-[#33475e]" onClick={() => setPreview({ status: "closed" })} aria-label="关闭预览">
                ×
              </button>
            </div>

            {preview.status === "loading" && <p className="pulse-soft mt-6 text-sm text-[#55677c]">正在按原条件重新生成报告…</p>}

            {preview.status === "error" && (
              <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/85 p-3 text-sm text-amber-900">{preview.message}</div>
            )}

            {preview.status === "done" && (
              <div className="mt-4 flex flex-col gap-3">
                {(() => {
                  const g = preview.gap;
                  const primary = preview.result.primary;
                  const hasGap =
                    preview.result.gaps.some((x) => x.productId === g.productId && x.field === g.field) ||
                    preview.result.pending.some((p) => p.product.id === g.productId && p.missingAttrs.includes(g.field)) ||
                    (primary?.product.id === g.productId && primary.missingAttrs.includes(g.field));
                  return (
                    <div className={`rounded-2xl p-3.5 text-sm leading-relaxed ${hasGap ? "border border-amber-200 bg-amber-50/85 text-amber-900" : "bg-emerald-50/85 text-emerald-900"}`}>
                      {hasGap
                        ? `新报告仍把「${g.field}」列为缺口或待确认：可能是该商品未被推荐为首选，或字段还没有填完整（值和来源都需要）。`
                        : `已解决：新报告不再把「${g.field}」列为缺口。历史报告仍保留各自的原版本号，不会被改动。`}
                    </div>
                  );
                })()}

                <div className="rounded-2xl bg-white/65 p-4">
                  <p className="text-xs font-medium text-[#55677c]">规则结论</p>
                  <p className="mt-1 text-sm text-[#1f2e3f]">
                    {preview.result.primary
                      ? `首选「${preview.result.primary.product.name}」¥${preview.result.primary.product.price_cents / 100}（${preview.result.primary.reason}）`
                      : preview.result.pending.length
                        ? `「${preview.result.pending[0].product.name}」待确认：${preview.result.pending[0].pendingReasons.join("；")}`
                        : "当前条件下没有符合的款"}
                  </p>
                </div>

                {preview.report && (
                  <div className="rounded-2xl bg-white/65 p-4">
                    <p className="text-xs font-medium text-[#55677c]">新报告 · 三位董事</p>
                    <div className="mt-2 flex flex-col gap-2.5">
                      {preview.report.personas.map((p) => (
                        <div key={p.key} className="flex items-start gap-2.5">
                          <PersonaAvatar k={p.key} size={34} />
                          <div className="min-w-0 text-[13px]">
                            <span className="mr-2 font-semibold text-[#1f2e3f]">{p.name}</span>
                            <span className="text-[#22364d]">{p.line}</span>
                            {p.basis && <span className="block text-[11px] text-[#7a8ba0]">依据：{p.basis}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="mt-3 text-sm font-medium text-[#1b2a3b]">{preview.report.suggestionTitle}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#4a5d73]">{preview.report.suggestionDetail}</p>
                  </div>
                )}

                {preview.report?.recommendedId && preview.report.recommendedId !== preview.gap.productId && (
                  <p className="text-xs leading-relaxed text-[#7a5a22]">
                    提示：本次首选是「{preview.result.primary?.product.name ?? preview.report.recommendedId}」，不是「{preview.gap.productName}」。把该商品设为首选时才会直接引用它的「{preview.gap.field}」。
                  </p>
                )}

                <div className="rounded-2xl bg-white/55 p-3.5 text-xs text-[#33475e]">
                  <p className="font-medium text-[#55677c]">新报告引用的字段</p>
                  <p className="mt-1">{(preview.result.primary?.evidence ?? []).map((e) => `${e.field} ${e.value}（${e.source}）`).join("；") || "—"}</p>
                  {preview.result.gaps.length > 0 && (
                    <>
                      <p className="mt-2 font-medium text-[#55677c]">当前缺口</p>
                      <p className="mt-1 text-amber-900">{preview.result.gaps.map((g) => `${g.productName}：${g.field}`).join("；")}</p>
                    </>
                  )}
                </div>
                {preview.degradedReason && <p className="text-[11px] text-[#7a8ba0]">（模型降级原因：{preview.degradedReason}；以上为规则结果）</p>}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
