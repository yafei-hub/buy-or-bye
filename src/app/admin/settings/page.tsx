"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { adminAction, DraftBadge, SectionCard, useAdminState, VersionHistory, yuanFmt, type AdminState } from "@/components/admin/shared";
import type { Product } from "@/lib/types";

type Msg = { kind: "ok" | "err"; text: string } | null;

export default function AdminSettingsPage() {
  const sp = useSearchParams();
  const storeId = sp.get("store") ?? "store-bag";
  const { state, setState, error, loading, reload } = useAdminState(storeId);
  const [settings, setSettings] = useState({ brand_name: "", tone: "", entry_copy: "", entry_enabled: 1 });
  const [products, setProducts] = useState<Product[]>([]);
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (state) {
      setSettings({ ...state.snapshot.settings });
      setProducts(state.snapshot.products.map((p) => ({ ...p })));
    }
  }, [state]);

  const dirty = useMemo(() => {
    if (!state) return false;
    return JSON.stringify(settings) !== JSON.stringify(state.snapshot.settings) || JSON.stringify(products) !== JSON.stringify(state.snapshot.products);
  }, [settings, products, state]);

  if (loading && !state) return <SectionCard><p className="pulse-soft text-sm text-[#55677c]">正在加载店铺设置…</p></SectionCard>;
  if (error || !state) {
    return (
      <SectionCard>
        <p className="text-sm text-amber-900">{error ?? "加载失败"}</p>
        <button className="btn-navy focus-ring mt-3 !py-2 !text-[13px]" onClick={() => void reload()}>重试</button>
      </SectionCard>
    );
  }

  const s: AdminState = state;
  const canEdit = s.permissions.canEdit;
  const canPublish = s.permissions.canPublish;
  const previewProduct = s.snapshot.products.find((p) => p.enabled) ?? s.snapshot.products[0];

  async function saveDraft() {
    setBusy(true);
    setMsg(null);
    const res = await adminAction(storeId, "saveDraft", { patch: { settings, products } });
    setBusy(false);
    if (res.ok) {
      setState(res.state);
      setMsg({ kind: "ok", text: "草稿已保存（尚未发布）。" });
    } else setMsg({ kind: "err", text: res.message });
  }

  async function discardDraft() {
    if (!window.confirm("确定放弃所有未发布的草稿改动吗？")) return;
    setBusy(true);
    const res = await adminAction(storeId, "discardDraft");
    setBusy(false);
    if (res.ok) {
      setState(res.state);
      setMsg({ kind: "ok", text: "已放弃草稿，恢复到当前线上版本。" });
    } else setMsg({ kind: "err", text: res.message });
  }

  async function publish() {
    setBusy(true);
    setMsg(null);
    const res = await adminAction(storeId, "publish", { note: "更新店铺设置" });
    setBusy(false);
    if (res.ok) {
      setState(res.state);
      setMsg({ kind: "ok", text: `已发布为 v${res.state.store.version}。${settings.entry_enabled ? "导购入口已开启。" : "导购入口已停用：新访问不再展示入口。"}` });
    } else setMsg({ kind: "err", text: res.message });
  }

  function toggleProduct(id: string) {
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, enabled: p.enabled ? 0 : 1 } : p)));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[26px] font-semibold tracking-wide text-[#1b2a3b]">店铺设置</h1>
          <span className="rounded-full bg-white/70 px-3 py-1 text-xs text-[#55677c] shadow-sm">{s.store.name} · 线上 v{s.store.version}</span>
          <DraftBadge hasDraft={s.hasDraft || dirty} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn-ghost focus-ring !py-2 !text-[13px]" onClick={() => void saveDraft()} disabled={busy || !canEdit || !dirty}>保存草稿</button>
          <button className="btn-ghost focus-ring !py-2 !text-[13px]" onClick={() => void discardDraft()} disabled={busy || !canEdit || !s.hasDraft}>放弃草稿</button>
          <button className="btn-navy focus-ring !py-2 !text-[13px]" onClick={() => void publish()} disabled={busy || !canPublish || !s.hasDraft}>发布配置</button>
        </div>
      </div>

      {!canPublish && (
        <p className="rounded-2xl bg-white/60 px-4 py-2.5 text-xs text-[#7a5a22]">
          {canEdit ? "当前身份是运营：可以编辑并保存草稿，发布配置需要切换到“店主”。" : "访客只读：切换到“运营”或“店主”后才能编辑。"}
        </p>
      )}

      {msg && (
        <div className={`rounded-2xl px-4 py-3 text-sm ${msg.kind === "ok" ? "bg-emerald-50/85 text-emerald-900" : "bg-amber-50/85 text-amber-900"}`} role="status">
          {msg.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.3fr_1fr]">
        {/* 表单 */}
        <SectionCard>
          <h2 className="text-[17px] font-semibold text-[#1b2a3b]">导购入口与品牌</h2>
          <div className="mt-3 flex flex-col gap-3">
            <label className="text-xs text-[#55677c]">
              品牌名（显示在样店与导购面板）
              <input className="adm-input mt-1" value={settings.brand_name} onChange={(e) => setSettings({ ...settings, brand_name: e.target.value })} disabled={!canEdit} />
            </label>
            <label className="text-xs text-[#55677c]">
              导购语气（写进提示词约束，例如：专业、简洁、不夸张）
              <input className="adm-input mt-1" value={settings.tone} onChange={(e) => setSettings({ ...settings, tone: e.target.value })} disabled={!canEdit} />
            </label>
            <label className="text-xs text-[#55677c]">
              入口文案（商品页按钮文字）
              <input className="adm-input mt-1" value={settings.entry_copy} onChange={(e) => setSettings({ ...settings, entry_copy: e.target.value })} disabled={!canEdit} maxLength={12} />
            </label>
            <div className="flex items-center justify-between rounded-2xl bg-white/60 px-4 py-3">
              <div>
                <p className="text-sm font-medium text-[#1f2e3f]">导购入口启停</p>
                <p className="mt-0.5 text-xs text-[#7a8ba0]">{settings.entry_enabled ? "开启：买家可以在商品页打开导购" : "停用：新访问的商品页不再展示入口"}</p>
              </div>
              <button
                role="switch"
                aria-checked={!!settings.entry_enabled}
                aria-label="导购入口启停"
                onClick={() => canEdit && setSettings({ ...settings, entry_enabled: settings.entry_enabled ? 0 : 1 })}
                disabled={!canEdit}
                className={`focus-ring relative h-7 w-12 rounded-full transition ${settings.entry_enabled ? "bg-[#2f4c6e]" : "bg-slate-300"}`}
              >
                <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${settings.entry_enabled ? "left-[22px]" : "left-0.5"}`} />
              </button>
            </div>

            <div>
              <p className="text-xs text-[#55677c]">适用商品（停用的商品不出现在导购候选里）</p>
              <div className="mt-2 flex flex-col gap-1.5">
                {products.map((p) => (
                  <label key={p.id} className="flex items-center justify-between gap-2 rounded-xl bg-white/60 px-3 py-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <input type="checkbox" checked={!!p.enabled} onChange={() => toggleProduct(p.id)} disabled={!canEdit} />
                      <span className="truncate text-[#1f2e3f]">{p.name}</span>
                    </span>
                    <span className="shrink-0 text-xs text-[#7a8ba0]">{yuanFmt(p.price_cents)} · {p.category}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
          <p className="mt-4 text-[11px] leading-relaxed text-[#7a8ba0]">
            “预览”使用当前草稿内容实时显示；确认无误后先“保存草稿”，再由店主“发布配置”。停用后新访问不展示入口，已打开的面板不受影响。
          </p>
        </SectionCard>

        {/* 手机预览 */}
        <SectionCard>
          <h2 className="text-[17px] font-semibold text-[#1b2a3b]">手机预览</h2>
          <div className="mt-4 flex justify-center">
            <div className="w-[248px] rounded-[36px] border-[6px] border-white/90 bg-[#e9edf3] p-3 shadow-[0_24px_50px_-24px_rgba(47,70,99,.5)]">
              <div className="mx-auto mb-2 h-1.5 w-14 rounded-full bg-[#c3cedd]" />
              <div className="contour-bg relative overflow-hidden rounded-[24px] p-3">
                <div className="flex items-center justify-between text-[10px] text-[#7a8ba0]">
                  <span>{settings.brand_name || "品牌名"}</span>
                  <span>体验样店</span>
                </div>
                {previewProduct ? (
                  <>
                    <div className="mt-2 flex h-28 items-center justify-center rounded-2xl bg-white/50">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={previewProduct.image} alt="" className="max-h-[85%] max-w-[85%] object-contain" />
                    </div>
                    <p className="mt-2 truncate text-xs font-medium text-[#1f2e3f]">{previewProduct.name}</p>
                    <p className="text-[11px] text-[#2f4c6e]">{yuanFmt(previewProduct.price_cents)}</p>
                  </>
                ) : (
                  <p className="mt-6 text-center text-[11px] text-[#7a8ba0]">没有可用商品</p>
                )}
                <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                  <span className="rounded-full bg-gradient-to-b from-[#46658b] to-[#243d59] px-3 py-1.5 text-[11px] font-semibold text-white">立即购买</span>
                  {settings.entry_enabled ? (
                    <span className="rounded-full border border-white bg-white/80 px-3 py-1.5 text-[11px] font-semibold text-[#24384f]">✦ {settings.entry_copy || "AI 帮我选"}</span>
                  ) : (
                    <span className="rounded-full bg-white/60 px-3 py-1.5 text-[11px] text-[#7a8ba0]">入口已停用</span>
                  )}
                </div>
                <p className="mt-2 text-center text-[9px] text-[#7a8ba0]">体验样店 · 不产生真实订单</p>
              </div>
            </div>
          </div>
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SectionCard>
          <h2 className="text-[17px] font-semibold text-[#1b2a3b]">角色权限与数据隔离</h2>
          <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#4a5d73]">
            <li>· 店主：可发布配置、回滚版本；运营：可编辑并保存草稿、查看汇总；访客：只读，且只能访问隔离样店。</li>
            <li>· 服务端按登录身份校验店铺权限；用甲店身份请求乙店资料或统计会被拒绝，不返回乙店任何字段。</li>
            <li>· 默认只记录匿名会话、顾虑标签与行为事件，不保存聊天原文或收货信息。</li>
            <li>· 演示流量与正式流量分开统计；首版未接入订单权限，支付指标只显示“未接入”。</li>
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            {s.accounts.map((a) => (
              <span key={a.id} className={`chip ${a.role === s.actor.role ? "chip-active" : ""}`}>{a.title}</span>
            ))}
          </div>
        </SectionCard>

        <SectionCard>
          <h2 className="text-[17px] font-semibold text-[#1b2a3b]">版本历史与回滚</h2>
          <p className="mt-0.5 mb-3 text-xs text-[#7a8ba0]">回滚会恢复该版本的整店配置快照并记为新的版本号，历史记录保留。</p>
          <VersionHistory state={s} onState={(ns) => setState(ns)} onError={(m) => setMsg({ kind: "err", text: m })} />
          <p className="mt-4 text-[11px] text-[#7a8ba0]">
            本月模型预算：{yuanFmt(s.usage.cost_cents)} / {yuanFmt(s.usage.limit_cents)} · 已调用 {s.usage.calls} 次。达到限额后停用生成并保留规则比较。
          </p>
        </SectionCard>
      </div>
    </div>
  );
}
