"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { track } from "@/lib/client/track";
import GuidePanel from "./GuidePanel";
import ProductDetails from "./ProductDetails";
import ShopTopBar from "./ShopTopBar";
import { yuan, type ShopCategory, type ShopProduct, type ShopStore } from "./types";

const Sunglasses3D = dynamic(() => import("./Sunglasses3D"), {
  ssr: false,
  loading: () => <div className="pulse-soft grid h-[300px] w-full place-items-center text-xs text-[#7a8ba0] sm:h-[380px]">正在加载 3D 模型…</div>,
});

type Props = {
  store: ShopStore;
  product: ShopProduct;
  siblings: ShopProduct[];
  category: ShopCategory;
};

type MediaTab = "image" | "3d";

export default function ProductFocus({ store, product, siblings, category }: Props) {
  const router = useRouter();
  const [guideOpen, setGuideOpen] = useState(false);
  const [bgFilter, setBgFilter] = useState("全部");
  const [tab, setTab] = useState<MediaTab>("image");

  const has3d = product.model?.kind === "sunglasses" && !!product.model?.shape;

  const styles = useMemo(() => {
    const set = new Set<string>();
    [product, ...siblings].forEach((p) => p.style && set.add(p.style));
    return ["全部", ...set];
  }, [product, siblings]);

  const bgItems = useMemo(() => {
    const list = siblings.filter((s) => bgFilter === "全部" || s.style === bgFilter);
    const pool = list.length ? list : siblings;
    const out: ShopProduct[] = [];
    for (let i = 0; i < 15 && pool.length; i++) out.push(pool[i % pool.length]);
    return out;
  }, [siblings, bgFilter]);

  const backToStore = () => router.push(`/store?store=${store.slug}`);
  const tabs: { key: MediaTab; label: string }[] = has3d
    ? [
        { key: "image", label: "图片" },
        { key: "3d", label: "3D 旋转" },
      ]
    : [{ key: "image", label: "图片" }];

  return (
    <main className="contour-bg relative min-h-screen w-full overflow-x-hidden">
      <ShopTopBar storeSlug={store.slug} title={`${store.brand_name} · ${store.name}`} backHref={`/store?store=${store.slug}`} />

      {/* 右上：款式筛选（作用于背景商品） */}
      <div className="relative z-30 mx-auto flex w-full max-w-[1440px] justify-end px-3 pt-3 sm:px-6">
        <div className="glass-soft flex max-w-full flex-wrap items-center justify-end gap-1 rounded-[24px] p-1.5 sm:rounded-full">
          {styles.map((s) => (
            <button
              key={s}
              onClick={() => setBgFilter(s)}
              aria-pressed={bgFilter === s}
              className={`focus-ring rounded-full px-3 py-1.5 text-xs font-medium transition sm:px-3.5 sm:text-[13px] ${
                bgFilter === s ? "bg-[#2f4c6e] text-white" : "text-[#33475e] hover:bg-white/80"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* 背景：淡化并排的其他款式，可点击切换 */}
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0 grid grid-cols-3 content-center gap-4 px-3 py-24 opacity-[0.30] sm:grid-cols-5 sm:gap-10 sm:px-10">
        {bgItems.map((s, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`${s.id}-${i}`}
            src={s.image}
            alt=""
            draggable={false}
            onClick={() => router.push(`/product/${s.id}?store=${store.slug}`)}
            className="product-img product-fade pointer-events-auto h-auto w-full max-w-[170px] cursor-pointer justify-self-center object-contain opacity-80 saturate-[.12] transition hover:opacity-100"
          />
        ))}
      </div>

      {/* 前景 */}
      <section className="relative z-10 mx-auto flex min-h-screen w-full max-w-5xl flex-col items-center justify-start px-4 pb-14 pt-6 sm:pt-8">
        {/* 媒体页签 */}
        <div className="glass-soft mb-4 flex items-center gap-1 rounded-full p-1.5" role="tablist" aria-label="商品展示方式">
          {tabs.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`focus-ring rounded-full px-4 py-1.5 text-[13px] font-medium transition ${
                tab === t.key ? "bg-[#2f4c6e] text-white shadow-[0_8px_16px_-10px_rgba(34,56,79,.8)]" : "text-[#33475e] hover:bg-white/80"
              }`}
            >
              {t.key === "3d" ? "◎ 3D 旋转" : t.label}
            </button>
          ))}
        </div>

        {/* 媒体区 */}
        <div className="flex w-full items-center justify-center">
          {tab === "image" && (
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={product.image}
                alt={product.name}
                className="product-img product-fade fade-up h-auto max-h-[38vh] w-auto max-w-[84vw] object-contain sm:max-w-[520px]"
              />
              {product.stock_status === "out_of_stock" && (
                <span className="chip absolute left-1/2 top-2 -translate-x-1/2 !bg-white/90">暂时缺货</span>
              )}
            </div>
          )}
          {tab === "3d" && has3d && (
            <div className="fade-up w-full max-w-2xl">
              <Sunglasses3D model={product.model} image={product.image} name={product.name} />
            </div>
          )}
        </div>

        {/* 名称 / 价格 / 操作 */}
        <div className="mt-5 flex w-full flex-wrap items-center justify-center gap-x-4 gap-y-3 sm:mt-7">
          <h1 className="text-xl font-medium tracking-wide text-[#1f2e3f] sm:text-2xl">{product.name}</h1>
          <span className="text-lg font-semibold text-[#2f4c6e] sm:text-xl">{yuan(product.price_cents)}</span>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button className="btn-navy focus-ring" onClick={() => router.push(`/checkout/${product.id}?store=${store.slug}`)}>
              立即购买
            </button>
            {store.entry_enabled ? (
              <button
                className="btn-ghost focus-ring"
                onClick={() => {
                  setGuideOpen(true);
                  track({ store: store.id, productId: product.id, type: "open" });
                }}
              >
                ✦ {store.entry_copy}
              </button>
            ) : (
              <span className="chip">导购入口已停用</span>
            )}
            <button aria-label="关闭，返回列表" className="btn-ghost focus-ring !px-3.5" onClick={backToStore}>
              ×
            </button>
          </div>
        </div>
        <p className="mt-3 text-center text-xs text-[#6b7c90]">体验样店 · 不产生真实订单 · 打开助手不会触发加购或下单</p>

        {/* 商品详情 */}
        <div className="mt-8 flex w-full justify-center">
          <ProductDetails product={product} category={category} siblings={siblings} />
        </div>
      </section>

      {guideOpen && <GuidePanel store={store} product={product} category={category} onClose={() => setGuideOpen(false)} />}
    </main>
  );
}
