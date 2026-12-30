"use client";

import { useCallback, useEffect, useState } from "react";
import type { Category, Product } from "@/lib/types";

export type AdminState = {
  store: { id: string; name: string; brand_name: string; slug: string; kind: "demo" | "formal"; version: number };
  actor: { accountId: string; name: string; role: string };
  permissions: { canEdit: boolean; canPublish: boolean };
  snapshot: {
    settings: { brand_name: string; tone: string; entry_copy: string; entry_enabled: number };
    products: Product[];
    categories: Category[];
  };
  hasDraft: boolean;
  versions: { version: number; note: string; published_by: string; created_at: string; initial: boolean }[];
  accounts: { id: string; name: string; role: string; title: string }[];
  templates: { key: string; name: string; attrs: Category["attrs"]; guide: Category["guide"] }[];
  usage: { cost_cents: number; calls: number; limit_cents: number };
};

export type GapItem = {
  productId: string;
  productName: string;
  field: string;
  count: number;
  lastAt: string;
  sampleConditions: Record<string, unknown>;
};

export type DailyPoint = {
  date: string;
  exposure: number;
  open: number;
  viewReport: number;
  selectSpec: number;
  openRate: number | null;
};

export type ProductStat = {
  productId: string;
  name: string;
  category: string;
  exposure: number;
  open: number;
  viewReport: number;
  selectSpec: number;
  openRate: number | null;
  reportSelectRate: number | null;
};

export type CategoryStat = {
  category: string;
  exposure: number;
  open: number;
  openRate: number | null;
  viewReport: number;
  selectSpec: number;
  reportSelectRate: number | null;
};

export type StepDuration = { step: string; label: string; from: string; to: string; samples: number; toSessions: number; avgSec: number | null; medianSec: number | null };
export type DurationSummary = {
  steps: StepDuration[];
  totals: { key: string; label: string; samples: number; avgSec: number | null; medianSec: number | null }[];
};
export type ProductDiagnosis = {
  productId: string;
  name: string;
  category: string;
  sessions: { exposure: number; open: number; viewReport: number; selectSpec: number; addToCart: number; pay: number };
  steps: { step: string; label: string; fromLabel: string; fromSessions: number; toSessions: number; rate: number | null }[];
  bottleneck: { step: string; label: string; rate: number; categoryAvgRate: number | null } | null;
  mainConcern: { label: string; count: number; pct: number } | null;
  concerns: { label: string; count: number; pct: number }[];
  avgSeconds: { toCart: number | null; toPay: number | null; medianToPay: number | null };
  gapFields: string[];
  reason: { kind: "price" | "info" | "choice" | "weak" | "smooth"; text: string };
  suggestion: string;
  needsAttention: boolean;
};

export type MetricsData = {
  store: { id: string; name: string; brand_name: string; kind: string; version: number; entry_enabled: number };
  env: string;
  role: string;
  permissions: { canEdit: boolean; canPublish: boolean };
  metrics: {
    exposureSessions: number;
    openSessions: number;
    reportSessions: number;
    selectSessions: number;
    addToCartSessions: number;
    openRate: number | null;
    reportSelectRate: number | null;
    funnel: { key: string; label: string; sessions: number }[];
    concerns: { label: string; count: number; pct: number }[];
    concernTotal: number;
  };
  daily: DailyPoint[];
  byProduct: ProductStat[];
  byCategory: CategoryStat[];
  durations: DurationSummary;
  durationsByProduct: Record<string, DurationSummary>;
  diagnostics: ProductDiagnosis[];
  previous: {
    exposureSessions: number;
    openSessions: number;
    openRate: number | null;
    reportSessions: number;
    reportSelectRate: number | null;
    selectSessions: number;
    addToCartSessions: number;
  };
  gaps: GapItem[];
  fills: { product_id: string; field: string; filled_at: string }[];
  fillComparisons: {
    productId: string;
    productName: string;
    field: string;
    filledAt: string;
    sampleConditions: Record<string, unknown>;
    before: { missing: number; total: number; ratio: number | null };
    after: { missing: number; total: number; ratio: number | null };
  }[];
  reportCount: number;
  usage: { cost_cents: number; calls: number; limit_cents: number };
  orderPermission: boolean;
  products: { id: string; name: string; category: string }[];
  categories: string[];
  stores: { id: string; name: string }[];
};

export async function adminAction(store: string, action: string, extra: Record<string, unknown> = {}) {
  const res = await fetch("/api/admin/action", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ store, action, ...extra }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false as const, message: (json.message as string) ?? "操作失败" };
  return { ok: true as const, state: json.state as AdminState };
}

export function useAdminState(storeId: string) {
  const [state, setState] = useState<AdminState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/state?store=${encodeURIComponent(storeId)}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setState(null);
        setError((json.message as string) ?? "加载失败");
      } else {
        setState(json as AdminState);
      }
    } catch {
      setError("网络异常，加载失败");
    }
    setLoading(false);
  }, [storeId]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { state, setState, error, loading, reload };
}

export function SectionCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`glass rounded-[28px] p-4 sm:p-5 ${className}`}>{children}</section>;
}

export function DraftBadge({ hasDraft }: { hasDraft: boolean }) {
  if (!hasDraft) return null;
  return <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-medium text-amber-800">草稿未发布</span>;
}

export function fmtTime(iso: string): string {
  try {
    const d = new Date(iso);
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  } catch {
    return iso;
  }
}

export function yuanFmt(cents: number): string {
  return `¥${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

export { VersionHistory } from "./VersionHistory";
