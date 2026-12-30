"use client";

import type { DailyPoint } from "./shared";

function niceMax(v: number): number {
  if (v <= 0) return 10;
  const pow = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / pow;
  const m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return m * pow;
}

/** 每日趋势：曝光会话柱状 + 开启率折线（零依赖 SVG 自绘） */
export default function TrendChart({ data }: { data: DailyPoint[] }) {
  const W = 760;
  const H = 230;
  const padL = 44;
  const padR = 42;
  const padT = 16;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const hasData = data.some((d) => d.exposure > 0);
  const maxExposure = niceMax(Math.max(...data.map((d) => d.exposure), 0));
  const n = Math.max(data.length, 1);
  const step = plotW / n;
  const barW = Math.max(2, Math.min(26, step * 0.56));
  const x = (i: number) => padL + step * i + step / 2;
  const yExp = (v: number) => padT + plotH - (v / maxExposure) * plotH;
  const yRate = (r: number) => padT + plotH - r * plotH;

  // 开启率折线：只在有曝光的日期上描点
  const ratePts = data
    .map((d, i) => ({ i, r: d.openRate }))
    .filter((p): p is { i: number; r: number } => p.r !== null && p.r !== undefined);
  const linePath = ratePts.map((p, k) => `${k === 0 ? "M" : "L"} ${x(p.i).toFixed(1)} ${yRate(p.r).toFixed(1)}`).join(" ");
  const labelEvery = Math.max(1, Math.ceil(n / 8));
  const showDots = n <= 14;

  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="每日曝光会话与开启率趋势图">
        {/* 横向网格线 */}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - padR} y1={padT + plotH * (1 - t)} y2={padT + plotH * (1 - t)} stroke="#ffffff" strokeOpacity="0.85" strokeWidth="1" />
            <text x={padL - 6} y={padT + plotH * (1 - t) + 3.5} textAnchor="end" fontSize="10" fill="#8b9bb0">
              {Math.round(maxExposure * t)}
            </text>
            <text x={W - padR + 6} y={padT + plotH * (1 - t) + 3.5} textAnchor="start" fontSize="10" fill="#8b9bb0">
              {Math.round(t * 100)}%
            </text>
          </g>
        ))}

        {!hasData && (
          <text x={W / 2} y={padT + plotH / 2} textAnchor="middle" fontSize="12" fill="#8b9bb0">
            暂无数据：当前筛选条件下还没有曝光会话
          </text>
        )}

        {/* 曝光柱 */}
        {data.map((d, i) => {
          const h = (d.exposure / maxExposure) * plotH;
          return (
            <g key={d.date}>
              <rect x={x(i) - barW / 2} y={padT + plotH - h} width={barW} height={Math.max(h, d.exposure ? 1.5 : 0)} rx={Math.min(3, barW / 2)} fill="#6f8fb3" opacity="0.55">
                <title>{`${d.date}：曝光 ${d.exposure} · 打开 ${d.open} · 查看报告 ${d.viewReport}`}</title>
              </rect>
              {i % labelEvery === 0 && (
                <text x={x(i)} y={H - 10} textAnchor="middle" fontSize="10" fill="#7a8ba0">
                  {d.date.slice(5)}
                </text>
              )}
            </g>
          );
        })}

        {/* 开启率折线 */}
        {linePath && <path d={linePath} fill="none" stroke="#2f4c6e" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />}
        {showDots &&
          ratePts.map((p) => (
            <circle key={p.i} cx={x(p.i)} cy={yRate(p.r)} r="3" fill="#ffffff" stroke="#2f4c6e" strokeWidth="2">
              <title>{`${data[p.i].date}：开启率 ${Math.round(p.r * 100)}%`}</title>
            </circle>
          ))}
      </svg>
      <div className="mt-1 flex flex-wrap items-center justify-center gap-4 text-[11px] text-[#55677c]">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#6f8fb3] opacity-70" /> 曝光会话（左轴）
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 rounded bg-[#2f4c6e]" /> 开启率（右轴）
        </span>
        <span className="text-[#8b9bb0]">今日数据为实时累计</span>
      </div>
    </div>
  );
}
