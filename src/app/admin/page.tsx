"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { SectionCard, yuanFmt, type MetricsData } from "@/components/admin/shared";
import TrendChart from "@/components/admin/TrendChart";

const DONUT_COLORS = ["#2f4c6e", "#6f8fb3", "#b9c8db", "#d6dfea"];

function pct(r: number | null): string {
  if (r === null || r === undefined) return "暂无数据";
  return `${Math.round(r * 100)}%`;
}

function num(n: number): string {
  return n.toLocaleString("zh-CN");
}

type Delta = { text: string; up: boolean } | null;

function deltaPct(cur: number | null, prev: number | null): Delta {
  if (cur === null || prev === null || !prev) return null;
  const d = ((cur - prev) / prev) * 100;
  return { text: `较上期 ${d >= 0 ? "+" : ""}${d.toFixed(0)}%`, up: d >= 0 };
}

function deltaPp(cur: number | null, prev: number | null): Delta {
  if (cur === null || prev === null) return null;
  const d = (cur - prev) * 100;
  return { text: `较上期 ${d >= 0 ? "+" : ""}${d.toFixed(1)}pp`, up: d >= 0 };
}

export default function AdminOverviewPage() {
  const sp = useSearchParams();
  const storeId = sp.get("store") ?? "store-bag";
  const [days, setDays] = useState(7);
  const [product, setProduct] = useState("");
  const [category, setCategory] = useState("");
  const [data, setData] = useState<MetricsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q = new URLSearchParams({ store: storeId, days: String(days) });
      if (product) q.set("product", product);
      if (category) q.set("category", category);
      const res = await fetch(`/api/metrics?${q.toString()}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(res.status === 403 ? "未接入：当前身份无权查看该店铺数据。" : (json.message as string) ?? "加载失败，请重试");
      } else {
        setData(json as MetricsData);
      }
    } catch {
      setError("网络异常，加载失败。筛选条件已保留，可以直接重试。");
    }
    setLoading(false);
  }, [storeId, days, product, category]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setProduct("");
    setCategory("");
  }, [storeId]);

  const m = data?.metrics;
  const prev = data?.previous;
  const maxFunnel = m?.funnel[0]?.sessions ?? 0;
  const topProducts = data?.byProduct.slice(0, 8) ?? [];
  const maxOpen = topProducts[0]?.open ?? 1;

  return (
    <div className="flex flex-col gap-4">
      {/* 标题与筛选 */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[26px] font-semibold tracking-wide text-[#1b2a3b]">导购效果</h1>
          {data?.store.kind === "demo" && <span className="rounded-full bg-white/70 px-3 py-1 text-xs text-[#55677c] shadow-sm">模拟数据</span>}
          {data && <span className="text-xs text-[#7a8ba0]">v{data.store.version} · {data.store.name}</span>}
          <Link href={`/admin/insights?store=${storeId}`} className="focus-ring text-xs font-medium text-[#2f4c6e] underline underline-offset-2">
            查看转化诊断（耗时 / 阻碍环节）→
          </Link>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="时间范围" value={days} onChange={(e) => setDays(Number(e.target.value))} className="focus-ring rounded-full border border-white/90 bg-white/80 px-3.5 py-2 text-[13px] text-[#1f2e3f] shadow-sm">
            <option value={7}>最近 7 天</option>
            <option value={30}>最近 30 天</option>
            <option value={60}>最近 60 天</option>
          </select>
          <select aria-label="品类筛选" value={category} onChange={(e) => { setCategory(e.target.value); setProduct(""); }} className="focus-ring rounded-full border border-white/90 bg-white/80 px-3.5 py-2 text-[13px] text-[#1f2e3f] shadow-sm">
            <option value="">全部品类</option>
            {(data?.categories ?? []).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select aria-label="商品筛选" value={product} onChange={(e) => setProduct(e.target.value)} className="focus-ring max-w-[220px] rounded-full border border-white/90 bg-white/80 px-3.5 py-2 text-[13px] text-[#1f2e3f] shadow-sm">
            <option value="">全部商品</option>
            {(data?.products ?? []).filter((p) => !category || p.category === category).map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <SectionCard>
          <p className="text-sm text-amber-900">{error}</p>
          <button className="btn-navy focus-ring mt-3 !py-2 !text-[13px]" onClick={() => void load()}>重试</button>
        </SectionCard>
      )}

      {!data && loading && <SectionCard><p className="pulse-soft text-sm text-[#55677c]">正在加载看板数据…</p></SectionCard>}

      {data && m && prev && (
        <>
          {/* 指标卡 */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              icon="eye"
              label="入口曝光"
              value={num(m.exposureSessions)}
              sub="曝光会话数（同一会话只计一次）"
              delta={deltaPct(m.exposureSessions, prev.exposureSessions)}
              expanded={expanded === "exposure"}
              onToggle={() => setExpanded(expanded === "exposure" ? null : "exposure")}
              detail="口径：入口曝光会话数。同一店铺、同一会话只计一次；连续 30 分钟无操作后视为新会话。环比为当前时间窗对比前一个等长窗口。"
            />
            <KpiCard
              icon="cursor"
              label="开启率"
              value={pct(m.openRate)}
              sub={m.exposureSessions ? `打开 ${num(m.openSessions)} ÷ 曝光 ${num(m.exposureSessions)}` : "暂无数据"}
              delta={deltaPp(m.openRate, prev.openRate)}
              expanded={expanded === "open"}
              onToggle={() => setExpanded(expanded === "open" ? null : "open")}
              detail="口径：入口开启率 = 打开会话数 ÷ 入口曝光会话数。分子、分母均按会话去重。"
            />
            <KpiCard
              icon="check"
              label="报告选择率"
              value={pct(m.reportSelectRate)}
              sub={m.reportSessions ? `选择规格会话 ÷ 查看报告 ${num(m.reportSessions)}` : "暂无数据"}
              delta={deltaPp(m.reportSelectRate, prev.reportSelectRate)}
              expanded={expanded === "report"}
              onToggle={() => setExpanded(expanded === "report" ? null : "report")}
              detail="口径：报告选择率 = 查看报告后选择推荐规格的会话数 ÷ 查看报告会话数。仅直接问答、未查看报告的用户不进入此分母。"
            />
            <KpiCard
              icon="lock"
              label="支付转化率"
              value="未接入"
              sub={data.orderPermission ? "" : "未取得订单回传权限，不用点击量代替"}
              delta={null}
              expanded={expanded === "pay"}
              onToggle={() => setExpanded(expanded === "pay" ? null : "pay")}
              detail="口径：取得订单授权后，按首次入组起 24 小时内同店支付买家数 ÷ 入组买家数。当前店铺未接入订单权限，因此只显示“未接入”。"
              muted
            />
          </div>

          {m.exposureSessions === 0 && (
            <SectionCard>
              <p className="text-sm font-medium text-[#1f2e3f]">暂无数据</p>
              <p className="mt-1 text-xs leading-relaxed text-[#55677c]">
                当前筛选条件下还没有样本。到体验样店里打开一次导购（或换一个时间范围 / 商品），这里就会出现统计；演示订单不会计入真实支付。
              </p>
              <Link href="/store" className="btn-ghost focus-ring mt-3 !py-2 !text-[13px]">去体验样店</Link>
            </SectionCard>
          )}

          {/* 每日趋势 */}
          <SectionCard>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[17px] font-semibold text-[#1b2a3b]">每日趋势</h2>
                <p className="mt-0.5 text-xs text-[#7a8ba0]">最近 {days} 天 · 每日曝光会话与开启率{days < 14 ? "（建议切到 30 / 60 天看长期走势）" : ""}</p>
              </div>
            </div>
            <div className="mt-3">
              <TrendChart data={data.daily} />
            </div>
          </SectionCard>

          {/* 漏斗 + 顾虑 */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.25fr_1fr]">
            <SectionCard>
              <h2 className="text-[17px] font-semibold text-[#1b2a3b]">导购转化漏斗</h2>
              <p className="mt-0.5 text-xs text-[#7a8ba0]">按会话去重；加购为样店模拟，不代表真实成交</p>
              <div className="mt-4 flex flex-col gap-3.5">
                {m.funnel.map((f, i) => (
                  <div key={f.key} className="flex items-center gap-3 text-[13px]">
                    <span className="w-[92px] shrink-0 text-[#33475e] sm:w-[110px]">{f.label}</span>
                    <div className="h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-white/60">
                      <div
                        className="h-full rounded-full transition-[width] duration-500"
                        style={{
                          width: `${maxFunnel ? Math.max(f.sessions ? 3 : 0, (f.sessions / maxFunnel) * 100) : 0}%`,
                          background: `linear-gradient(90deg, #2f4c6e 0%, ${["#2f4c6e", "#587598", "#7e99b8", "#a3b7ce", "#c3d1e1"][i] ?? "#c3d1e1"} 100%)`,
                        }}
                      />
                    </div>
                    <span className="w-14 shrink-0 text-right font-semibold tabular-nums text-[#1b2a3b]">{num(f.sessions)}</span>
                  </div>
                ))}
              </div>
              {m.exposureSessions === 0 && <p className="mt-3 text-xs text-[#7a8ba0]">暂无数据</p>}
            </SectionCard>

            <SectionCard>
              <h2 className="text-[17px] font-semibold text-[#1b2a3b]">用户顾虑</h2>
              <p className="mt-0.5 text-xs text-[#7a8ba0]">来自买家在顾虑面板主动选择的标签</p>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-5 sm:flex-nowrap">
                <Donut items={m.concerns} total={m.concernTotal} />
                <ul className="flex w-full max-w-[200px] flex-col gap-2.5 text-sm">
                  {m.concerns.length === 0 && <li className="text-xs text-[#7a8ba0]">暂无数据</li>}
                  {m.concerns.map((c, i) => (
                    <li key={c.label} className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: DONUT_COLORS[i % DONUT_COLORS.length] }} />
                      <span className="flex-1 text-[#33475e]">{c.label}</span>
                      <span className="font-semibold tabular-nums text-[#1b2a3b]">{c.pct}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            </SectionCard>
          </div>

          {/* 商品排行 + 品类对比 */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.35fr_1fr]">
            <SectionCard>
              <h2 className="text-[17px] font-semibold text-[#1b2a3b]">商品表现排行</h2>
              <p className="mt-0.5 text-xs text-[#7a8ba0]">按打开导购的会话数排序 · 前 8 名（{data.byProduct.length} 款有曝光）</p>
              <div className="thin-scroll mt-3 overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="text-xs text-[#7a8ba0]">
                    <tr className="border-b border-white/80">
                      <th className="py-2 pr-3 font-medium">#</th>
                      <th className="py-2 pr-3 font-medium">商品</th>
                      <th className="py-2 pr-3 font-medium">打开会话</th>
                      <th className="py-2 pr-3 font-medium">报告选择率</th>
                      <th className="py-2 font-medium">选择规格</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topProducts.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-xs text-[#7a8ba0]">暂无数据</td>
                      </tr>
                    )}
                    {topProducts.map((p, i) => (
                      <tr key={p.productId} className="border-b border-white/60 last:border-0">
                        <td className="w-6 py-2.5 pr-3 tabular-nums text-[#7a8ba0]">{i + 1}</td>
                        <td className="py-2.5 pr-3">
                          <p className="max-w-[190px] truncate font-medium text-[#1f2e3f]" title={p.name}>{p.name}</p>
                          <p className="text-[11px] text-[#7a8ba0]">{p.category} · 曝光 {p.exposure}</p>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-white/70 sm:w-24">
                              <div className="h-full rounded-full bg-[#2f4c6e]" style={{ width: `${Math.max(3, (p.open / maxOpen) * 100)}%` }} />
                            </div>
                            <span className="tabular-nums text-[#33475e]">{p.open}</span>
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 tabular-nums text-[#33475e]">{pct(p.reportSelectRate)}</td>
                        <td className="py-2.5 tabular-nums text-[#33475e]">{p.selectSpec}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>

            <SectionCard>
              <h2 className="text-[17px] font-semibold text-[#1b2a3b]">品类对比</h2>
              <p className="mt-0.5 text-xs text-[#7a8ba0]">深色 = 开启率，浅色 = 报告选择率</p>
              {data.byCategory.length === 0 ? (
                <p className="mt-4 text-xs text-[#7a8ba0]">暂无数据</p>
              ) : (
                <div className="mt-4 flex flex-col gap-3.5">
                  {data.byCategory.map((c) => (
                    <div key={c.category} className="text-[13px]">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[#33475e]">{c.category}</span>
                        <span className="text-[11px] text-[#7a8ba0]">曝光 {c.exposure}</span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <span className="h-2 w-10 shrink-0 text-[10px] text-[#7a8ba0]">开启</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/65">
                          <div className="h-full rounded-full bg-[#2f4c6e]" style={{ width: `${Math.round((c.openRate ?? 0) * 100)}%` }} />
                        </div>
                        <span className="w-9 shrink-0 text-right text-[11px] tabular-nums text-[#33475e]">{pct(c.openRate)}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="h-2 w-10 shrink-0 text-[10px] text-[#7a8ba0]">选规格</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/65">
                          <div className="h-full rounded-full bg-[#8fa9c6]" style={{ width: `${Math.round((c.reportSelectRate ?? 0) * 100)}%` }} />
                        </div>
                        <span className="w-9 shrink-0 text-right text-[11px] tabular-nums text-[#33475e]">{pct(c.reportSelectRate)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          </div>

          {/* 信息缺口 */}
          <SectionCard>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[17px] font-semibold text-[#1b2a3b]">信息缺口</h2>
                <p className="mt-0.5 text-xs text-[#7a8ba0]">买家咨询时因资料缺失被列为“待确认”或无法引用的字段</p>
              </div>
              <Link href={`/admin/gaps?store=${storeId}&days=${days}`} className="focus-ring text-xs text-[#2f4c6e] underline underline-offset-2">查看全部缺口 →</Link>
            </div>
            <div className="thin-scroll mt-3 overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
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
                  {data.gaps.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-5 text-center text-xs text-[#7a8ba0]">暂无信息缺口</td>
                    </tr>
                  )}
                  {data.gaps.slice(0, 5).map((g) => (
                    <tr key={`${g.productId}-${g.field}`} className="border-b border-white/60 last:border-0">
                      <td className="py-3 pr-4 font-medium text-[#1f2e3f]">{g.productName}</td>
                      <td className="py-3 pr-4 text-[#33475e]">{g.field}</td>
                      <td className="py-3 pr-4 tabular-nums text-[#33475e]">{g.count} 次</td>
                      <td className="py-3 pr-4 text-xs text-[#7a8ba0]">{new Date(g.lastAt).toLocaleDateString("zh-CN")}</td>
                      <td className="py-3 text-right">
                        <Link href={`/admin/products?store=${storeId}&product=${g.productId}&field=${encodeURIComponent(g.field)}&from=gaps&days=${days}`} className="btn-navy focus-ring !px-4 !py-1.5 !text-xs">
                          补充资料
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>

          <p className="px-1 text-[11px] text-[#7a8ba0]">
            本月模型预算：{yuanFmt(data.usage.cost_cents)} / {yuanFmt(data.usage.limit_cents)} · 已调用 {data.usage.calls} 次 · 报告记录 {data.reportCount} 条 · 演示流量与正式流量分开统计
          </p>
        </>
      )}
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  sub,
  delta,
  detail,
  expanded,
  onToggle,
  muted,
}: {
  icon: "eye" | "cursor" | "check" | "lock";
  label: string;
  value: string;
  sub: string;
  delta: Delta;
  detail: string;
  expanded: boolean;
  onToggle: () => void;
  muted?: boolean;
}) {
  return (
    <div className="glass rounded-[26px] p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/85 text-[#2f4c6e] shadow-sm">
          <KpiIcon name={icon} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-[#5c6f85]">{label}</p>
          <p className={`truncate text-[26px] font-semibold leading-tight tabular-nums ${muted ? "text-[#5c6f85]" : "text-[#1b2a3b]"}`}>{value}</p>
        </div>
      </div>
      <div className="mt-2.5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] leading-relaxed text-[#7a8ba0]">{sub}</p>
          {delta && (
            <p className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${delta.up ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`}>
              <span aria-hidden="true">{delta.up ? "↑" : "↓"}</span>
              {delta.text}
            </p>
          )}
        </div>
        <button className="focus-ring shrink-0 text-[11px] text-[#2f4c6e] underline underline-offset-2" onClick={onToggle} aria-expanded={expanded}>
          {expanded ? "收起" : "查看口径"}
        </button>
      </div>
      {expanded && <p className="mt-2 rounded-xl bg-white/65 p-2.5 text-[11px] leading-relaxed text-[#4a5d73]">{detail}</p>}
    </div>
  );
}

function KpiIcon({ name }: { name: "eye" | "cursor" | "check" | "lock" }) {
  const c = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (name === "eye")
    return (
      <svg {...c} aria-hidden="true">
        <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
        <circle cx="12" cy="12" r="2.8" />
      </svg>
    );
  if (name === "cursor")
    return (
      <svg {...c} aria-hidden="true">
        <path d="M5 4.5 19 11l-6 1.6L10.5 19z" />
        <path d="M13.5 13.5 19 19" />
      </svg>
    );
  if (name === "check")
    return (
      <svg {...c} aria-hidden="true">
        <path d="m5 12.5 4.5 4.5L19 7.5" />
      </svg>
    );
  return (
    <svg {...c} aria-hidden="true">
      <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </svg>
  );
}

function Donut({ items, total }: { items: { label: string; count: number; pct: number }[]; total: number }) {
  const R = 15.9155;
  let offset = 0;
  return (
    <svg width="156" height="156" viewBox="42 42 42 42" role="img" aria-label="顾虑分布环形图" className="shrink-0">
      <circle cx="50" cy="50" r={R} fill="none" stroke="#e3e9f1" strokeWidth="8" />
      {total > 0 &&
        items.map((it, i) => {
          const p = total ? (it.count / total) * 100 : 0;
          const el = (
            <circle
              key={it.label}
              cx="50"
              cy="50"
              r={R}
              fill="none"
              stroke={DONUT_COLORS[i % DONUT_COLORS.length]}
              strokeWidth="8"
              strokeDasharray={`${Math.max(0, p - 0.6)} ${100 - Math.max(0, p - 0.6)}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 50 50)"
            />
          );
          offset += p;
          return el;
        })}
      <text x="50" y="50.5" textAnchor="middle" dominantBaseline="middle" fontSize="4.6" fill="#33475e">
        顾虑分布
      </text>
    </svg>
  );
}
