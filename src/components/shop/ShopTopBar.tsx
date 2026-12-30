"use client";

import Link from "next/link";

/**
 * 样店顶部导航：醒目的店铺切换（太阳镜样店 / 演示店铺）与“商家后台”入口。
 * 手机端自动折为两行：第一行品牌 + 商家后台，第二行整行店铺切换。
 */
export default function ShopTopBar({
  storeSlug,
  title,
  backHref,
  backLabel = "返回列表",
}: {
  storeSlug: string;
  /** 当前店铺说明，例如“NIMO 视界 · 太阳镜样店” */
  title?: string;
  backHref?: string;
  backLabel?: string;
}) {
  const isBag = storeSlug === "bag";
  const tabCls = (active: boolean) =>
    `focus-ring flex-1 whitespace-nowrap rounded-full px-3.5 py-1.5 text-center text-[13px] font-medium transition sm:flex-none ${
      active ? "bg-[#2f4c6e] text-white shadow-[0_8px_16px_-10px_rgba(34,56,79,.85)]" : "text-[#33475e] hover:bg-white/85"
    }`;

  return (
    <header className="sticky top-0 z-40 w-full">
      <div className="border-b border-white/60 bg-[#e9edf3]/75 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2.5 sm:px-5">
          {/* 品牌与返回 */}
          <div className="flex min-w-0 items-center gap-2">
            <Link href="/store" className="glass-soft focus-ring flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold tracking-wide text-[#1b2a3b]">
              <span className="grid h-5 w-5 place-items-center rounded-full border-2 border-[#2f4c6e] text-[9px] text-[#2f4c6e]">◎</span>
              脑内董事会
            </Link>
            {title && <span className="hidden truncate text-xs text-[#5c6f85] xl:inline">{title}</span>}
            {backHref && (
              <Link href={backHref} className="glass-soft focus-ring shrink-0 rounded-full px-3 py-1.5 text-xs text-[#33475e] hover:bg-white/90">
                ← {backLabel}
              </Link>
            )}
          </div>

          {/* 店铺切换（手机端占满第二行） */}
          <nav aria-label="切换体验店铺" className="glass-soft order-3 flex w-full items-center gap-1 rounded-full p-1 sm:order-none sm:w-auto">
            <Link href="/store" aria-current={!isBag ? "page" : undefined} className={tabCls(!isBag)}>
              太阳镜样店
            </Link>
            <Link href="/store?store=bag" aria-current={isBag ? "page" : undefined} className={tabCls(isBag)}>
              演示店铺 · 品牌好物
            </Link>
          </nav>

          {/* 商家后台入口 */}
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden text-[11px] text-[#7a8ba0] lg:inline">体验样店 · 不产生真实订单</span>
            <Link href="/admin" className="btn-navy focus-ring !px-4 !py-2 !text-[13px]">
              商家后台 →
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
