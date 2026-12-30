"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

type AccountInfo = { id: string; name: string; role: string; store_id: string; title: string };
type Payload = {
  actor: { accountId: string; name: string; role: string; storeId: string };
  accounts: AccountInfo[];
  stores: { id: string; name: string; slug: string }[];
};

const NAV: { href: string; label: string; icon: string }[] = [
  { href: "/admin", label: "概览", icon: "home" },
  { href: "/admin/insights", label: "转化诊断", icon: "trend" },
  { href: "/admin/products", label: "商品资料", icon: "bag" },
  { href: "/admin/categories", label: "品类配置", icon: "layers" },
  { href: "/admin/gaps", label: "信息缺口", icon: "alert" },
  { href: "/admin/settings", label: "店铺设置", icon: "sliders" },
];

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (name === "home")
    return (
      <svg {...common} aria-hidden="true">
        <path d="M4 11.5 12 5l8 6.5" />
        <path d="M6.5 10v9h11v-9" />
        <path d="M10 19v-5h4v5" />
      </svg>
    );
  if (name === "bag")
    return (
      <svg {...common} aria-hidden="true">
        <path d="M5.5 8.5h13l1 11h-15z" />
        <path d="M9 8.5V7a3 3 0 0 1 6 0v1.5" />
      </svg>
    );
  if (name === "layers")
    return (
      <svg {...common} aria-hidden="true">
        <path d="M12 4 4 8.5 12 13l8-4.5z" />
        <path d="m5 12.5 7 4 7-4" />
        <path d="m5 16.5 7 4 7-4" />
      </svg>
    );
  if (name === "alert")
    return (
      <svg {...common} aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.5v5.5" />
        <circle cx="12" cy="16.2" r="0.6" fill="currentColor" stroke="none" />
      </svg>
    );
  if (name === "trend")
    return (
      <svg {...common} aria-hidden="true">
        <path d="M4 19h16" />
        <path d="m5 15 4.5-4.5 3.5 3.5L19 8" />
        <path d="M15 8h4v4" />
      </svg>
    );
  return (
    <svg {...common} aria-hidden="true">
      <path d="M4 7h10M18 7h2M4 12h2M10 12h10M4 17h12M20 17h0" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="12" r="2" />
      <circle cx="18" cy="17" r="2" />
    </svg>
  );
}

function ShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const sp = useSearchParams();
  const storeId = sp.get("store") ?? "store-bag";
  const [payload, setPayload] = useState<Payload | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/account", { cache: "no-store" });
      if (res.ok) setPayload(await res.json());
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function switchAccount(accountId: string) {
    try {
      const res = await fetch("/api/account", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accountId }) });
      if (res.ok) window.location.reload();
      else {
        const j = await res.json().catch(() => ({}));
        window.alert(j.message ?? "无法切换到该身份");
      }
    } catch {
      window.alert("切换失败，请重试");
    }
  }

  const accounts = (payload?.accounts ?? []).filter((a) => a.role === "visitor" || a.store_id === storeId);
  const stores = payload?.stores ?? [];

  const linkFor = (href: string) => (storeId && storeId !== "store-bag" ? `${href}?store=${storeId}` : href);

  return (
    <div className="contour-bg min-h-screen w-full">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 px-3 py-4 lg:flex-row lg:gap-5 lg:px-6 lg:py-6">
        {/* 侧栏 */}
        <aside className="glass flex w-full shrink-0 flex-col rounded-[28px] p-3.5 lg:sticky lg:top-6 lg:h-[calc(100dvh-3rem)] lg:w-[216px] lg:p-4">
          <div className="flex items-center justify-between gap-2 px-1.5">
            <Link href={linkFor("/admin")} className="focus-ring flex items-center gap-2 text-[15px] font-semibold tracking-wide text-[#1b2a3b]">
              <span className="grid h-6 w-6 place-items-center rounded-full border-2 border-[#2f4c6e] text-[10px] text-[#2f4c6e]">◎</span>
              脑内董事会
            </Link>
            <Link href="/store" className="btn-navy focus-ring !px-3.5 !py-1.5 !text-xs lg:hidden">
              查看体验样店 →
            </Link>
          </div>

          <label className="mt-3 block px-1.5 text-[11px] text-[#7a8ba0] lg:mt-4">
            当前店铺
            <select
              value={storeId}
              onChange={(e) => router.push(`${pathname}?store=${e.target.value}`)}
              className="focus-ring mt-1 w-full rounded-full border border-white/90 bg-white/80 px-3 py-2 text-[13px] font-medium text-[#1f2e3f] shadow-sm"
              aria-label="切换店铺"
            >
              {stores.length === 0 && <option value={storeId}>演示店铺</option>}
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>

          <nav className="thin-scroll mt-3 flex gap-1.5 overflow-x-auto pb-1 lg:mt-4 lg:flex-col lg:overflow-visible">
            {NAV.map((n) => {
              const active = pathname === n.href;
              return (
                <Link
                  key={n.href}
                  href={linkFor(n.href)}
                  aria-current={active ? "page" : undefined}
                  className={`focus-ring flex shrink-0 items-center gap-2.5 rounded-full px-3.5 py-2.5 text-[14px] transition ${
                    active ? "bg-[#2f4c6e] font-medium text-white shadow-[0_10px_20px_-12px_rgba(34,56,79,.8)]" : "text-[#33475e] hover:bg-white/70"
                  }`}
                >
                  <Icon name={n.icon} />
                  {n.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto hidden pt-4 lg:block">
            <Link href="/store" className="btn-navy focus-ring block w-full !py-2.5 !text-[13px]">
              ← 返回体验样店
            </Link>
            <p className="mt-2 flex items-center gap-1.5 px-2 text-[11px] text-[#7a8ba0]">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#5c6f85]" />
              商家工作台 · 演示环境
            </p>
          </div>
        </aside>

        {/* 主区 */}
        <div className="min-w-0 flex-1">
          <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
            <span className="chip">演示环境 · 仅演示数据</span>
            <label className="flex items-center gap-2 text-xs text-[#5c6f85]">
              当前身份
              <select
                value={payload?.actor.accountId ?? "acc-visitor"}
                onChange={(e) => switchAccount(e.target.value)}
                className="focus-ring rounded-full border border-white/90 bg-white/80 px-3 py-1.5 text-xs font-medium text-[#1f2e3f] shadow-sm"
                aria-label="切换演示身份"
              >
                {accounts.length === 0 && <option value="acc-visitor">访客</option>}
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}（{a.role === "owner" ? "店主" : a.role === "operator" ? "运营" : "访客"}）
                  </option>
                ))}
              </select>
            </label>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

export default function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="contour-bg min-h-screen" />}>
      <ShellInner>{children}</ShellInner>
    </Suspense>
  );
}
