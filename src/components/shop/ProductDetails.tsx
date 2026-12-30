"use client";

import { useEffect, useState } from "react";
import { yuan, type ShopCategory, type ShopProduct } from "./types";

type Credit = { file: string; source: string; title: string; author: string; license: string; sourceUrl: string };

export default function ProductDetails({ product, category, siblings }: { product: ShopProduct; category: ShopCategory; siblings: ShopProduct[] }) {
  const [credit, setCredit] = useState<Credit | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/credits.json", { cache: "force-cache" })
      .then((r) => (r.ok ? r.json() : []))
      .then((list: Credit[]) => {
        if (!alive) return;
        setCredit(list.find((c) => c.file === product.image) ?? null);
      })
      .catch(() => {
        /* 没有署名文件时忽略 */
      });
    return () => {
      alive = false;
    };
  }, [product.image]);
  const family = [product, ...siblings];
  const prices = family.map((p) => p.price_cents);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const rank = [...prices].sort((a, b) => a - b).indexOf(product.price_cents);
  const tier = prices.length <= 1 ? "" : rank === 0 ? "同品类最低价" : rank === prices.length - 1 ? "同品类最高价" : rank <= Math.floor(prices.length / 3) ? "同品类偏低价位" : rank >= Math.ceil((prices.length * 2) / 3) - 1 ? "同品类偏高价位" : "同品类中位价位";

  const attrRows = category.attrs.length
    ? category.attrs.map((d) => ({ name: d.name, def: d, v: product.attrs[d.name] }))
    : Object.keys(product.attrs).map((name) => ({ name, def: undefined, v: product.attrs[name] }));

  return (
    <section className="glass fade-up w-full max-w-3xl rounded-[28px] p-5 text-left sm:p-6" aria-label="商品详情">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[1.05fr_1fr]">
        <div>
          <h2 className="text-[17px] font-semibold text-[#1b2a3b]">型号介绍</h2>
          <p className="mt-2 text-[13px] leading-relaxed text-[#33475e]">{product.description || "商家暂未填写型号介绍。"}</p>

          {product.highlights.length > 0 && (
            <ul className="mt-3 grid grid-cols-1 gap-1.5">
              {product.highlights.map((h) => (
                <li key={h} className="flex items-start gap-2 text-[13px] leading-snug text-[#22364d]">
                  <span className="mt-[1px] text-[#2f4c6e]" aria-hidden="true">✓</span>
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          )}

          {product.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {product.tags.map((t) => (
                <span key={t} className="chip !px-3 !py-1 !text-xs">
                  {t}
                </span>
              ))}
            </div>
          )}

          <div className="mt-4 rounded-2xl bg-white/60 p-3 text-xs leading-relaxed text-[#4a5d73]">
            同店「{category.name}」共 {family.length} 款，价格区间 {yuan(min)}–{yuan(max)}；本款 {yuan(product.price_cents)}
            {tier ? `，属于${tier}` : ""}。
            {product.spec_label ? ` 规格：${product.spec_label}。` : ""}
          </div>
        </div>

        <div>
          <h2 className="text-[17px] font-semibold text-[#1b2a3b]">规格参数</h2>
          <p className="mt-0.5 text-[11px] text-[#7a8ba0]">每个参数都标注来源；缺少来源的参数会被列为“待确认”</p>
          <div className="thin-scroll mt-2 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <tbody>
                {attrRows.map(({ name, def, v }) => {
                  const missing = !v || v.value === "" || v.value == null;
                  const noSource = !missing && !v.source;
                  return (
                    <tr key={name} className="border-b border-white/70 last:border-0">
                      <td className="w-[88px] whitespace-nowrap py-2 pr-2 text-[#5c6f85]">{name}</td>
                      <td className="py-2 pr-2">
                        {missing ? (
                          <span className="text-amber-800">暂未提供{def?.required ? "（必填，待确认）" : ""}</span>
                        ) : (
                          <span className={noSource ? "text-amber-800" : "font-medium text-[#1f2e3f]"}>
                            {v.value}
                            {v.unit ?? def?.unit ?? ""}
                            {noSource && "（缺少来源）"}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-2 text-[11px] text-[#7a8ba0]">{missing ? "—" : v.source ? `来源：${v.source}` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="mt-4 border-t border-white/70 pt-3 text-[11px] leading-relaxed text-[#7a8ba0]">
        <p>演示数据：品牌、型号、参数与价格为公开资料整理，仅供参考；体验样店 · 不产生真实订单。</p>
        {credit && (
          <p className="mt-1">
            图片为免费授权示意图：{credit.source} · {credit.title}
            {credit.author ? ` · 作者 ${credit.author}` : ""} · {credit.license}
            {credit.sourceUrl ? (
              <>
                {" · "}
                <a href={credit.sourceUrl} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-[#2f4c6e]">
                  原始页面
                </a>
              </>
            ) : null}
            （可能与实物略有差异）
          </p>
        )}
      </div>
    </section>
  );
}
