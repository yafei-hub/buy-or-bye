"use client";

import { useState } from "react";
import Link from "next/link";
import { track } from "@/lib/client/track";
import ShopTopBar from "./ShopTopBar";
import { yuan, type ShopProduct, type ShopStore } from "./types";

type Recheck = { status: "ok" | "changed" | "missing"; product: ShopProduct | null; changes: string[] };

export default function CheckoutClient({ store, product }: { store: ShopStore; product: ShopProduct }) {
  const [current, setCurrent] = useState(product);
  const [step, setStep] = useState<"confirm" | "done" | "paid">("confirm");
  const [busy, setBusy] = useState(false);
  const [warning, setWarning] = useState<{ changes: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    setWarning(null);
    try {
      const res = await fetch("/api/guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store: store.id,
          productId: current.id,
          stage: "recheck",
          expected: { price_cents: current.price_cents, stock_status: current.stock_status },
        }),
      });
      if (!res.ok) throw new Error("bad");
      const data = (await res.json()) as Recheck;
      if (data.status === "changed" && data.product) {
        // 价格或库存变动：暂停交接，刷新为最新信息，由用户再次确认
        setCurrent(data.product);
        setWarning({ changes: data.changes });
        return;
      }
      if (data.status === "missing") {
        setWarning({ changes: ["商品已下架或不可购买"] });
        return;
      }
      if (data.status === "ok") {
        void track({ store: store.id, productId: current.id, type: "select_spec", payload: { simulated: true } });
        void track({ store: store.id, productId: current.id, type: "add_to_cart", payload: { simulated: true } });
        setStep("done");
      }
    } catch {
      setError("核对失败，请重试。");
    }
    setBusy(false);
  }

  return (
    <main className="contour-bg flex min-h-screen w-full flex-col">
      <ShopTopBar storeSlug={store.slug} title={`${store.brand_name} · ${store.name}`} backHref={`/product/${product.id}?store=${store.slug}`} backLabel="返回商品" />
      <div className="flex flex-1 items-center justify-center px-4 py-8">
      <div className="glass w-full max-w-lg rounded-[32px] p-6 sm:p-8">
        <div className="flex items-center justify-between gap-2">
          <span className="chip">体验样店 · 不产生真实订单</span>
          <Link href={`/product/${product.id}?store=${store.slug}`} className="focus-ring text-xs text-[#2f4c6e] underline underline-offset-2">
            ← 返回商品
          </Link>
        </div>

        {step === "confirm" && (
          <>
            <h1 className="mt-5 text-2xl font-semibold text-[#1b2a3b]">确认规格（模拟）</h1>
            <p className="mt-1 text-sm text-[#55677c]">这是样店的规格确认流程，模拟原平台的“立即购买”。不会下单，也不会付款。</p>

            <div className="mt-5 flex items-center gap-4 rounded-3xl bg-white/65 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={current.image} alt={current.name} className="h-24 w-32 shrink-0 object-contain" />
              <div className="min-w-0">
                <p className="text-base font-semibold text-[#1f2e3f]">{current.name}</p>
                <p className="mt-1 text-xs text-[#5c6f85]">规格：{current.spec_label || "标准规格"}</p>
                <p className="mt-1 text-lg font-semibold text-[#2f4c6e]">{yuan(current.price_cents)}</p>
                <p className="mt-0.5 text-xs text-[#5c6f85]">{current.stock_status === "in_stock" ? "有货" : "暂时缺货"}</p>
              </div>
            </div>

            {warning && (
              <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/85 p-3 text-sm text-amber-900" role="alert">
                <p className="font-semibold">价格或库存有变动，已暂停交接</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[13px]">
                  {warning.changes.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
                <p className="mt-1.5 text-[13px]">以上已刷新为最新信息，请重新确认。</p>
              </div>
            )}
            {error && (
              <p className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/80 p-3 text-sm text-amber-900" role="alert">
                {error}
              </p>
            )}

            <div className="mt-5 flex gap-2">
              <Link href={`/product/${product.id}?store=${store.slug}`} className="btn-ghost focus-ring flex-1">
                再想想
              </Link>
              <button className="btn-navy focus-ring flex-1" onClick={confirm} disabled={busy || current.stock_status === "out_of_stock"}>
                {busy ? "核对中…" : warning ? "重新确认并模拟加购" : "确认规格并模拟加购"}
              </button>
            </div>
            {current.stock_status === "out_of_stock" && <p className="mt-3 text-center text-xs text-amber-800">暂时缺货，无法模拟加购。</p>}
          </>
        )}

        {step === "done" && (
          <div className="fade-up mt-6 flex flex-col items-center text-center">
            <div className="grid h-16 w-16 place-items-center rounded-full bg-[#2f4c6e] text-3xl text-white shadow-[0_14px_30px_-12px_rgba(34,56,79,.8)]">✓</div>
            <h1 className="mt-4 text-2xl font-semibold text-[#1b2a3b]">已模拟加入购物车</h1>
            <p className="mt-2 text-sm leading-relaxed text-[#55677c]">体验样店 · 不产生真实订单。费用为 ¥0，没有跳转支付。</p>
            <div className="mt-5 w-full rounded-2xl bg-white/65 p-4 text-left text-sm">
              <p className="font-medium text-[#1f2e3f]">{current.name}</p>
              <p className="mt-0.5 text-xs text-[#5c6f85]">{current.spec_label || "标准规格"}</p>
              <p className="mt-1 font-semibold text-[#2f4c6e]">{yuan(current.price_cents)}</p>
            </div>
            <div className="mt-5 flex w-full gap-2">
              <Link href={`/store?store=${store.slug}`} className="btn-ghost focus-ring flex-1">
                继续逛逛
              </Link>
              <Link href={`/product/${product.id}?store=${store.slug}`} className="btn-ghost focus-ring flex-1">
                返回商品
              </Link>
            </div>
            <button
              className="btn-navy focus-ring mt-2 w-full"
              onClick={() => {
                void track({ store: store.id, productId: current.id, type: "pay", payload: { simulated: true } });
                setStep("paid");
              }}
            >
              模拟支付成功（演示）
            </button>
            <p className="mt-1.5 text-center text-[11px] text-[#7a8ba0]">仅记录为演示数据，不会产生真实扣款</p>
          </div>
        )}

        {step === "paid" && (
          <div className="fade-up mt-6 flex flex-col items-center text-center">
            <div className="grid h-16 w-16 place-items-center rounded-full bg-emerald-600 text-3xl text-white shadow-[0_14px_30px_-12px_rgba(5,120,87,.7)]">✓</div>
            <h1 className="mt-4 text-2xl font-semibold text-[#1b2a3b]">已模拟支付成功</h1>
            <p className="mt-2 text-sm leading-relaxed text-[#55677c]">体验样店 · 不产生真实扣款。这笔“订单”只用于演示后台对下单付款环节的耗时分析，不代表真实成交。</p>
            <div className="mt-5 w-full rounded-2xl bg-white/65 p-4 text-left text-sm">
              <p className="font-medium text-[#1f2e3f]">{current.name}</p>
              <p className="mt-0.5 text-xs text-[#5c6f85]">{current.spec_label || "标准规格"} · 模拟支付</p>
              <p className="mt-1 font-semibold text-[#2f4c6e]">{yuan(current.price_cents)}（未真实扣款）</p>
            </div>
            <div className="mt-5 flex w-full gap-2">
              <Link href={`/store?store=${store.slug}`} className="btn-ghost focus-ring flex-1">
                继续逛逛
              </Link>
              <Link href={`/product/${product.id}?store=${store.slug}`} className="btn-navy focus-ring flex-1">
                返回商品
              </Link>
            </div>
          </div>
        )}
      </div>
      </div>
    </main>
  );
}
