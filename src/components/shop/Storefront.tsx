"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { track } from "@/lib/client/track";
import ShopTopBar from "./ShopTopBar";
import type { ShopProduct, ShopStore } from "./types";
import { yuan } from "./types";

type Props = {
  store: ShopStore;
  products: ShopProduct[];
  storeOptions: { slug: string; name: string }[];
};

const GOLDEN_ANGLE = 2.399963229728653;

/** 球体优先展示的主推款（每个款式至少一位代表） */
const FEATURED_IDS = [
  "sq-obsidian",
  "sq-black-classic",
  "round-gold",
  "aviator-silver",
  "cat-black",
  "oversize-demi",
  "oval-tortoise",
  "geo-gold",
  "wrap-sport",
  "bag-299",
  "bag-219",
  "edifier-w820nb",
  "thermos-jnl-503",
  "mijia-lamp-pro",
  "xiaomi-pb-20000",
  "jiaoxia-auto",
  "logitech-k380",
];
const featuredRank = (id: string) => {
  const i = FEATURED_IDS.indexOf(id);
  return i === -1 ? 999 : i;
};

export default function Storefront({ store, products, storeOptions }: Props) {
  const router = useRouter();
  const [filter, setFilter] = useState("全部");
  const [rot, setRot] = useState({ rx: -0.08, ry: 0.4 });
  const rotRef = useRef(rot);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; startRx: number; startRy: number; moved: number }>({
    active: false,
    startX: 0,
    startY: 0,
    startRx: 0,
    startRy: 0,
    moved: 0,
  });
  const [dragging, setDragging] = useState(false);
  const reducedMotion = useRef(false);
  const restored = useRef(false);

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => p.category && set.add(p.category));
    return [...set];
  }, [products]);
  // 多品类店铺按品类筛选（演示店铺）；单品类店铺按款式/风格筛选（太阳镜店）
  const multiCategory = categories.length > 1;
  const filterKey = multiCategory ? "category" : "style";

  const styles = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      const v = multiCategory ? p.category : p.style;
      if (v) set.add(v);
    });
    return ["全部", ...set];
  }, [products, multiCategory]);

  const visible = useMemo(() => (filter === "全部" ? products : products.filter((p) => (multiCategory ? p.category : p.style) === filter)), [products, filter, multiCategory]);
  // 球体上最多展示 30 款：按款式/品类轮流挑选，保证每个款式都能在球上看到
  const sphereItems = useMemo(() => {
    if (visible.length <= 30) return visible;
    const groups = new Map<string, ShopProduct[]>();
    for (const p of visible) {
      const key = multiCategory ? p.category : p.style || "其他";
      const list = groups.get(key);
      if (list) list.push(p);
      else groups.set(key, [p]);
    }
    const buckets = [...groups.values()].map((list) => [...list].sort((a, b) => featuredRank(a.id) - featuredRank(b.id) || a.price_cents - b.price_cents));
    const out: ShopProduct[] = [];
    let idx = 0;
    while (out.length < 30) {
      let added = false;
      for (const b of buckets) {
        if (idx < b.length && out.length < 30) {
          out.push(b[idx]);
          added = true;
        }
      }
      if (!added) break;
      idx++;
    }
    return out;
  }, [visible, multiCategory]);

  // 恢复上次的筛选与滚动位置（从商品页返回时）
  useEffect(() => {
    try {
      const savedFilter = sessionStorage.getItem(`bb_store_filter_${store.slug}`);
      if (savedFilter && styles.includes(savedFilter)) setFilter(savedFilter);
      sessionStorage.removeItem(`bb_store_filter_${store.slug}`);
    } catch {
      /* ignore */
    }
    track({ store: store.id, type: "exposure" });
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      reducedMotion.current = true;
    }
  }, [store.id, store.slug, styles]);

  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    try {
      const y = sessionStorage.getItem("bb_store_scroll");
      if (y) {
        sessionStorage.removeItem("bb_store_scroll");
        requestAnimationFrame(() => window.scrollTo(0, Number(y) || 0));
      }
    } catch {
      /* ignore */
    }
  }, []);

  // 球体旋转：缓慢自转（拖拽时由窗口级指针事件接管）
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      if (!dragRef.current.active && !reducedMotion.current) {
        const next = { rx: rotRef.current.rx, ry: rotRef.current.ry + dt * 0.1 };
        rotRef.current = next;
        setRot(next);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // 拖拽：在窗口级别跟踪指针，不用 pointer capture，避免拦截商品按钮的点击
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d.active) return;
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      d.moved = Math.max(d.moved, Math.abs(dx) + Math.abs(dy));
      if (d.moved > 5) setDragging(true);
      if (d.moved > 3) {
        const next = { rx: Math.max(-0.7, Math.min(0.7, d.startRx + dy * 0.004)), ry: d.startRy + dx * 0.006 };
        rotRef.current = next;
        setRot(next);
      }
    };
    const up = () => {
      if (!dragRef.current.active) return;
      dragRef.current.active = false;
      setDragging(false);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);

  const items = useMemo(() => {
    const n = Math.max(sphereItems.length, 1);
    return sphereItems.map((p, i) => {
      const y = 1 - (2 * (i + 0.5)) / n;
      const lat = Math.asin(y);
      const lon = i * GOLDEN_ANGLE;
      const x0 = Math.cos(lat) * Math.sin(lon);
      const y0 = Math.sin(lat) * 0.86;
      const z0 = Math.cos(lat) * Math.cos(lon);
      // 绕 Y 轴旋转
      const x1 = x0 * Math.cos(rot.ry) + z0 * Math.sin(rot.ry);
      const z1 = -x0 * Math.sin(rot.ry) + z0 * Math.cos(rot.ry);
      // 绕 X 轴旋转
      const y2 = y0 * Math.cos(rot.rx) - z1 * Math.sin(rot.rx);
      const z2 = y0 * Math.sin(rot.rx) + z1 * Math.cos(rot.rx);
      return { p, x: x1, y: y2, z: z2 };
    });
  }, [sphereItems, rot]);

  const selectProduct = useCallback(
    (id: string) => {
      try {
        sessionStorage.setItem("bb_store_scroll", String(window.scrollY));
        sessionStorage.setItem(`bb_store_filter_${store.slug}`, filter);
      } catch {
        /* ignore */
      }
      router.push(`/product/${id}?store=${store.slug}`);
    },
    [filter, router, store.slug],
  );

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("[data-nodrag]")) return;
    dragRef.current = { active: true, startX: e.clientX, startY: e.clientY, startRx: rotRef.current.rx, startRy: rotRef.current.ry, moved: 0 };
  };

  return (
    <main className="contour-bg relative min-h-screen w-full overflow-x-hidden">
      <ShopTopBar storeSlug={store.slug} title={`${store.brand_name} · ${store.name}`} />

      {/* 顶部：款式 / 品类筛选 */}
      <div className="relative z-30 mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-end gap-1.5 px-3 pt-3 sm:px-6">
        <div className="glass-soft flex max-w-full flex-wrap items-center justify-end gap-1 rounded-[24px] p-1.5 sm:rounded-full">
          {styles.map((s) => (
            <button
              key={s}
              data-nodrag
              onClick={() => setFilter(s)}
              aria-pressed={filter === s}
              className={`focus-ring rounded-full px-3.5 py-1.5 text-[13px] font-medium transition sm:px-4 sm:text-sm ${
                filter === s ? "bg-[#2f4c6e] text-white shadow-[0_6px_14px_-6px_rgba(34,56,79,.7)]" : "text-[#33475e] hover:bg-white/80"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* 球形商品阵列（太阳镜样店：透明插画/裁切图适合球体；演示店铺为实拍图，改用下方平面网格） */}
      {!multiCategory && (
      <section
        aria-label="商品探索"
        className="relative flex h-[74vh] min-h-[480px] w-full select-none items-center justify-center sm:h-[80vh]"
        style={{ touchAction: "pan-y", cursor: dragging ? "grabbing" : "grab" }}
        onPointerDown={onPointerDown}
      >
        {/* 底部投影 */}
        <div className="pointer-events-none absolute bottom-[13%] left-1/2 h-10 w-[46%] -translate-x-1/2 rounded-[50%] bg-[#8fa0b6]/30 blur-2xl" />

        {items.map(({ p, x, y, z }) => {
          const scale = 0.86 + (z + 1) * 0.2;
          const opacity = 0.38 + ((z + 1) / 2) * 0.62;
          return (
            <button
              key={p.id}
              data-item
              aria-label={`${p.name}，${yuan(p.price_cents)}`}
              onClick={(e) => {
                e.stopPropagation();
                if (dragRef.current.moved > 8) {
                  dragRef.current.moved = 0;
                  return;
                }
                selectProduct(p.id);
              }}
              className="focus-ring absolute left-1/2 top-1/2 transition-opacity duration-200"
              style={{
                transform: `translate(-50%, -50%) translate(calc(${x.toFixed(4)} * min(33vw, 340px)), calc(${y.toFixed(4)} * min(33vw, 340px))) scale(${scale.toFixed(3)})`,
                opacity,
                zIndex: Math.round((z + 1) * 100),
              }}
              title={`${p.name} · ${yuan(p.price_cents)}`}
            >
              <span className="block w-[clamp(86px,13vw,168px)] transition-transform duration-200 hover:scale-110">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.image} alt={p.name} draggable={false} className="product-img product-fade h-auto w-full rounded-xl object-contain" />
              </span>
            </button>
          );
        })}

        {/* 中央商品（当筛选后商品较少时也保持聚焦） */}
        <div className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 text-center">
          <p className="text-[13px] tracking-wide text-[#5c6f85]">拖动查看不同款式 · 点击选中 · 向下滚动展开全部</p>
        </div>
      </section>
      )}

      {/* 平面网格：太阳镜样店在球体下方展开；演示店铺（实拍图）直接以网格作为首页主展示 */}
      <section className={`relative z-10 mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6 ${multiCategory ? "pt-6" : "pt-2"}`}>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h2 className="text-xl font-semibold text-[#1f2e3f] sm:text-2xl">{store.brand_name} · {multiCategory ? "全部好物" : "全部款式"}</h2>
            <p className="mt-1 text-xs text-[#5c6f85] sm:text-sm">
              体验样店 · 不产生真实订单 · 共 {visible.length} 款{multiCategory ? " · 真实品牌 · 免费图库实拍示意图" : ""}
            </p>
          </div>
          {!store.entry_enabled && (
            <span className="rounded-full bg-white/70 px-3 py-1 text-xs text-[#6b7c90]">导购入口已停用</span>
          )}
        </div>
        <div className={`grid grid-cols-2 gap-3 sm:grid-cols-3 ${multiCategory ? "lg:grid-cols-4" : "lg:grid-cols-5"}`}>
          {visible.map((p) => (
            <button
              key={p.id}
              onClick={() => selectProduct(p.id)}
              className="glass-soft focus-ring group rounded-3xl p-3 text-left transition hover:-translate-y-0.5 hover:bg-white/70"
            >
              {multiCategory ? (
                <span className="block overflow-hidden rounded-2xl bg-white/45">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.image} alt={p.name} className="aspect-[4/3] w-full object-cover transition-transform duration-200 group-hover:scale-105" />
                </span>
              ) : (
                <span className="flex h-24 items-center justify-center rounded-2xl bg-white/45 sm:h-28">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.image} alt={p.name} className="product-img max-h-[85%] max-w-[88%] object-contain transition-transform duration-200 group-hover:scale-105" />
                </span>
              )}
              <span className="mt-3 block truncate text-sm font-medium text-[#1f2e3f]">{p.name}</span>
              <span className="mt-1 flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#2f4c6e]">{yuan(p.price_cents)}</span>
                <span className="truncate text-[11px] text-[#6b7c90]">{multiCategory ? p.category : p.style}</span>
              </span>
            </button>
          ))}
        </div>
        <p className="mt-8 text-center text-xs text-[#7a8ba0]">
          Buy or Bye · 脑内董事会 — 体验样店 · 不产生真实订单
          <br />
          演示数据：品牌、型号、参数与价格为公开资料整理，图片来自免费图库示意图（<Link href="/credits" className="underline underline-offset-2 hover:text-[#2f4c6e]">素材来源</Link>），可能与实物略有差异。
        </p>
      </section>
    </main>
  );
}
