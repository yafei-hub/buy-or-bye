"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { adminAction, DraftBadge, SectionCard, useAdminState, yuanFmt } from "@/components/admin/shared";
import { parseImportCsv, IMPORT_SAMPLE, type ImportResult } from "@/lib/admin/import";
import type { CategoryAttrDef, Product, ProductAttrs } from "@/lib/types";

type Msg = { kind: "ok" | "err"; text: string } | null;

function attrOf(p: Product, name: string): { value: string; unit: string; source: string } {
  const v = p.attrs?.[name];
  if (!v || v.value === null || v.value === undefined) return { value: "", unit: "", source: "" };
  return { value: String(v.value), unit: v.unit ?? "", source: v.source ?? "" };
}

export default function AdminProductsPage() {
  const sp = useSearchParams();
  const storeId = sp.get("store") ?? "store-bag";
  const focusProduct = sp.get("product") ?? "";
  const focusField = sp.get("field") ?? "";
  const from = sp.get("from") ?? "";
  const days = sp.get("days") ?? "7";

  const { state, setState, error, loading, reload } = useAdminState(storeId);
  const [products, setProducts] = useState<Product[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Product | null>(null);
  const [priceText, setPriceText] = useState("");
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState(IMPORT_SAMPLE);
  const [preview, setPreview] = useState<ImportResult | null>(null);

  const focusedRef = useRef<HTMLDivElement | null>(null);
  const appliedFocus = useRef(false);

  useEffect(() => {
    if (state) setProducts(state.snapshot.products);
  }, [state]);

  // 从信息缺口跳转过来：自动打开对应商品并聚焦缺失字段
  useEffect(() => {
    if (!state || appliedFocus.current || !focusProduct) return;
    const p = state.snapshot.products.find((x) => x.id === focusProduct);
    if (!p) return;
    appliedFocus.current = true;
    setEditingId(p.id);
    setForm(JSON.parse(JSON.stringify(p)));
    setPriceText(String(p.price_cents / 100));
  }, [state, focusProduct]);

  useEffect(() => {
    if (editingId && focusedRef.current) {
      focusedRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [editingId]);

  const categoryNames = useMemo(() => (state?.snapshot.categories ?? []).map((c) => c.name), [state]);
  const dirty = useMemo(() => {
    if (!state) return false;
    return JSON.stringify(products) !== JSON.stringify(state.snapshot.products);
  }, [products, state]);

  if (loading && !state) return <SectionCard><p className="pulse-soft text-sm text-[#55677c]">正在加载商品资料…</p></SectionCard>;
  if (error || !state) {
    return (
      <SectionCard>
        <p className="text-sm text-amber-900">{error ?? "加载失败"}</p>
        <button className="btn-navy focus-ring mt-3 !py-2 !text-[13px]" onClick={() => void reload()}>重试</button>
      </SectionCard>
    );
  }

  const canEdit = state.permissions.canEdit;
  const canPublish = state.permissions.canPublish;

  function openEditor(p: Product) {
    setMsg(null);
    setEditingId(p.id);
    setForm(JSON.parse(JSON.stringify(p)));
    setPriceText(String(p.price_cents / 100));
  }

  function closeEditor() {
    setEditingId(null);
    setForm(null);
  }

  function setAttr(name: string, patch: Partial<{ value: string; unit: string; source: string }>) {
    setForm((f) => {
      if (!f) return f;
      const cur = attrOf(f, name);
      const next = { ...cur, ...patch };
      const attrs: ProductAttrs = { ...f.attrs };
      if (next.value.trim() === "" && next.source.trim() === "") {
        delete attrs[name];
      } else {
        attrs[name] = { value: next.value, unit: next.unit.trim() || undefined, source: next.source.trim() || undefined };
      }
      return { ...f, attrs };
    });
  }

  function saveEditor() {
    if (!form) return;
    const name = form.name.trim();
    const priceNum = Number(priceText);
    const errors: string[] = [];
    if (!name) errors.push("商品名称不能为空");
    if (!Number.isFinite(priceNum) || priceNum <= 0) errors.push("价格必须为大于 0 的数字");
    if (errors.length) {
      setMsg({ kind: "err", text: errors.join("；") });
      return;
    }
    const defs = state!.snapshot.categories.find((c) => c.name === form.category)?.attrs ?? [];
    const attrs: ProductAttrs = {};
    for (const d of defs) {
      const a = attrOf(form, d.name);
      if (a.value.trim() === "" && a.source.trim() === "") continue;
      const num = Number(a.value);
      const value: number | string = d.type === "number" && a.value.trim() !== "" && Number.isFinite(num) ? num : a.value.trim();
      attrs[d.name] = {
        value,
        unit: a.unit.trim() || (d.unit || undefined),
        source: a.source.trim() || undefined,
      };
    }
    const updated: Product = {
      ...form,
      name,
      price_cents: Math.round(priceNum * 100),
      spec_label: form.spec_label.trim(),
      style: form.style.trim(),
      attrs,
      description: form.description.trim(),
      highlights: form.highlights.map((h) => h.trim()).filter(Boolean),
      updated_at: new Date().toISOString(),
    };
    setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    closeEditor();
    setMsg({ kind: "ok", text: `已更新「${updated.name}」到草稿，保存草稿并发布后生效。` });
  }

  async function saveDraft() {
    if (!canEdit) return;
    setBusy(true);
    setMsg(null);
    const res = await adminAction(storeId, "saveDraft", { patch: { products } });
    setBusy(false);
    if (res.ok) {
      setState(res.state);
      setMsg({ kind: "ok", text: "草稿已保存（尚未发布，买家端仍看到上一发布版本）。" });
    } else setMsg({ kind: "err", text: res.message });
  }

  async function discardDraft() {
    if (!canEdit) return;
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
    const res = await adminAction(storeId, "publish", { note: "更新商品资料" });
    setBusy(false);
    if (res.ok) {
      setState(res.state);
      setMsg({ kind: "ok", text: `已发布为 v${res.state.store.version}，买家端导购已使用新资料。` });
    } else setMsg({ kind: "err", text: res.message });
  }

  function runPreview() {
    const res = parseImportCsv(importText, products, categoryNames);
    setPreview(res);
  }

  function applyImport() {
    if (!preview) return;
    const okRows = preview.rows.filter((r) => r.action !== "failed" && r.product);
    const map = new Map(products.map((p) => [p.id, p]));
    for (const r of okRows) {
      const np = { ...r.product! , store_id: storeId, updated_at: new Date().toISOString() };
      map.set(np.id, np);
    }
    setProducts([...map.values()].sort((a, b) => a.price_cents - b.price_cents || a.id.localeCompare(b.id)));
    setPreview(null);
    setMsg({ kind: "ok", text: `已将 ${okRows.length} 行应用到草稿（失败行未覆盖旧数据）。请点击“保存草稿”；发布需店主身份。` });
  }

  const formDefs: CategoryAttrDef[] = form ? state.snapshot.categories.find((c) => c.name === form.category)?.attrs ?? [] : [];
  const unpubGaps = products.reduce((acc, p) => {
    const defs = state.snapshot.categories.find((c) => c.name === p.category)?.attrs ?? [];
    for (const d of defs) {
      const v = p.attrs?.[d.name];
      if (!v || v.value === "" || v.value == null || !v.source) acc++;
    }
    return acc;
  }, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[26px] font-semibold tracking-wide text-[#1b2a3b]">商品资料</h1>
          <span className="rounded-full bg-white/70 px-3 py-1 text-xs text-[#55677c] shadow-sm">线上 v{state.store.version}</span>
          <DraftBadge hasDraft={state.hasDraft || dirty} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn-ghost focus-ring !py-2 !text-[13px]" onClick={() => setImportOpen((v) => !v)}>
            {importOpen ? "收起表格导入" : "表格导入"}
          </button>
          <button className="btn-ghost focus-ring !py-2 !text-[13px]" onClick={() => void saveDraft()} disabled={busy || !canEdit || !dirty}>
            保存草稿
          </button>
          <button className="btn-ghost focus-ring !py-2 !text-[13px]" onClick={() => void discardDraft()} disabled={busy || !canEdit || !state.hasDraft}>
            放弃草稿
          </button>
          <button className="btn-navy focus-ring !py-2 !text-[13px]" onClick={() => void publish()} disabled={busy || !canPublish || !state.hasDraft}>
            发布配置
          </button>
        </div>
      </div>

      {from === "gaps" && (
        <div className="px-1">
          <Link href={`/admin/gaps?store=${storeId}&days=${days}`} className="focus-ring text-xs text-[#2f4c6e] underline underline-offset-2">
            ← 返回信息缺口（保留日期筛选：最近 {days} 天）
          </Link>
        </div>
      )}

      {!canEdit ? (
        <p className="rounded-2xl bg-white/60 px-4 py-2.5 text-xs text-[#7a5a22]">访客只读：切换到“运营”或“店主”后才能编辑；发布配置需要“店主”。</p>
      ) : !canPublish ? (
        <p className="rounded-2xl bg-white/60 px-4 py-2.5 text-xs text-[#7a5a22]">当前身份是运营：可以编辑并保存草稿，发布配置需要切换到“店主”。</p>
      ) : null}

      {msg && (
        <div className={`rounded-2xl px-4 py-3 text-sm ${msg.kind === "ok" ? "bg-emerald-50/85 text-emerald-900" : "bg-amber-50/85 text-amber-900"}`} role="status">
          {msg.text}
          {msg.kind === "ok" && /已发布为/.test(msg.text) && from === "gaps" && focusProduct && (
            <>
              {" "}
              <Link href={`/admin/gaps?store=${storeId}&days=${days}`} className="font-medium underline underline-offset-2">
                去信息缺口页重新预览原问题 →
              </Link>
            </>
          )}
        </div>
      )}

      {/* 表格导入 */}
      {importOpen && (
        <SectionCard>
          <h2 className="text-[17px] font-semibold text-[#1b2a3b]">表格导入（CSV，一行一个规格）</h2>
          <p className="mt-1 text-xs leading-relaxed text-[#5c6f85]">
            表头：<code className="rounded bg-white/70 px-1">id,name,category,price,spec_label,style,tags,stock_status,attrs</code>；attrs 格式 <code className="rounded bg-white/70 px-1">字段=值:单位:来源</code>，多个用 | 分隔。校验失败的行会定位到行号，不会覆盖旧数据。
          </p>
          <textarea
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            rows={5}
            spellCheck={false}
            aria-label="粘贴导入表格"
            className="thin-scroll focus-ring mt-3 w-full rounded-2xl border border-white/90 bg-white/75 p-3 font-mono text-xs leading-relaxed text-[#1f2e3f]"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn-navy focus-ring !py-2 !text-[13px]" onClick={runPreview} disabled={!canEdit}>校验预览</button>
            <button className="btn-ghost focus-ring !py-2 !text-[13px]" onClick={applyImport} disabled={!canEdit || !preview || preview.summary.add + preview.summary.update === 0}>
              应用到草稿
            </button>
          </div>
          {preview && (
            <div className="mt-4">
              {preview.headerError ? (
                <p className="rounded-2xl bg-amber-50/85 px-4 py-3 text-sm text-amber-900">表头错误：{preview.headerError}</p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2 text-sm">
                    <span className="chip">共 {preview.summary.total} 行</span>
                    <span className="chip">新增 {preview.summary.add}</span>
                    <span className="chip">更新 {preview.summary.update}</span>
                    <span className="chip !text-amber-800">失败 {preview.summary.failed}</span>
                  </div>
                  <div className="thin-scroll mt-3 overflow-x-auto">
                    <table className="w-full min-w-[620px] text-left text-xs">
                      <thead className="text-[#7a8ba0]">
                        <tr className="border-b border-white/80">
                          <th className="py-2 pr-3 font-medium">行号</th>
                          <th className="py-2 pr-3 font-medium">结果</th>
                          <th className="py-2 pr-3 font-medium">内容 / 错误</th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.rows.map((r) => (
                          <tr key={r.line} className="border-b border-white/60 align-top last:border-0">
                            <td className="py-2 pr-3 tabular-nums text-[#5c6f85]">第 {r.line} 行</td>
                            <td className="py-2 pr-3">
                              <span className={`rounded-full px-2 py-0.5 text-[11px] ${r.action === "failed" ? "bg-amber-100 text-amber-800" : r.action === "add" ? "bg-emerald-100 text-emerald-800" : "bg-sky-100 text-sky-800"}`}>
                                {r.action === "failed" ? "失败" : r.action === "add" ? "新增" : "更新"}
                              </span>
                            </td>
                            <td className="py-2 pr-3 text-[#33475e]">
                              {r.action === "failed" ? (
                                <ul className="list-disc space-y-0.5 pl-4 text-amber-900">
                                  {r.errors.map((e) => (
                                    <li key={e}>{e}</li>
                                  ))}
                                </ul>
                              ) : (
                                <span>
                                  {r.product?.name} · {yuanFmt(r.product?.price_cents ?? 0)} · {r.product?.category}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}
        </SectionCard>
      )}

      {/* 商品列表 */}
      <SectionCard>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[17px] font-semibold text-[#1b2a3b]">商品与规格（{products.length}）</h2>
            <p className="mt-0.5 text-xs text-[#7a8ba0]">按规格校验重复 ID、价格与单位；资料不全的字段会被导购列为“待确认”</p>
          </div>
          {unpubGaps > 0 && <span className="chip !text-amber-800">当前有 {unpubGaps} 处字段缺失或缺少来源</span>}
        </div>

        <div className="mt-3 flex flex-col gap-2.5">
          {products.map((p) => {
            const isEditing = editingId === p.id;
            return (
              <div key={p.id} id={`product-${p.id}`} className="rounded-2xl bg-white/55 p-3">
                <div className="flex flex-wrap items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.image || "/products/bag-299.svg"} alt="" className="h-12 w-16 shrink-0 rounded-xl bg-white/70 object-contain" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[#1f2e3f]">
                      {p.name}
                      {!p.enabled && <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] text-slate-600">未启用</span>}
                      {p.stock_status === "out_of_stock" && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] text-amber-800">缺货</span>}
                    </p>
                    <p className="truncate text-xs text-[#7a8ba0]">
                      {p.id} · {p.category} · {p.spec_label || "标准规格"} · 标签：{p.tags.join("、") || "—"}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-[#2f4c6e]">{yuanFmt(p.price_cents)}</span>
                  <button className="btn-ghost focus-ring !px-4 !py-1.5 !text-xs" onClick={() => (isEditing ? closeEditor() : openEditor(p))} disabled={!canEdit && !isEditing} aria-expanded={isEditing}>
                    {isEditing ? "收起" : canEdit ? "编辑" : "查看"}
                  </button>
                </div>

                {isEditing && form && (
                  <div ref={focusedRef} className="fade-up mt-3 rounded-2xl border border-white/90 bg-white/70 p-4">
                    {focusField && from === "gaps" && (
                      <p className="mb-3 rounded-xl bg-amber-50/90 px-3 py-2 text-xs text-amber-900">
                        来自信息缺口的待补字段：<strong>{focusField}</strong>。补录数值与来源后，点击“应用到草稿”→“保存草稿”→“发布配置”（需店主）。
                      </p>
                    )}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field label="商品名称">
                        <input className="adm-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} disabled={!canEdit} />
                      </Field>
                      <Field label="价格（元）">
                        <input className="adm-input" type="number" min={0} step="0.01" value={priceText} onChange={(e) => setPriceText(e.target.value)} disabled={!canEdit} />
                      </Field>
                      <Field label="规格名称">
                        <input className="adm-input" value={form.spec_label} onChange={(e) => setForm({ ...form, spec_label: e.target.value })} disabled={!canEdit} />
                      </Field>
                      <Field label="库存状态">
                        <select className="adm-input" value={form.stock_status} onChange={(e) => setForm({ ...form, stock_status: e.target.value as Product["stock_status"] })} disabled={!canEdit}>
                          <option value="in_stock">有货</option>
                          <option value="out_of_stock">缺货</option>
                        </select>
                      </Field>
                      <Field label="风格 / 版型">
                        <input className="adm-input" value={form.style} onChange={(e) => setForm({ ...form, style: e.target.value })} disabled={!canEdit} />
                      </Field>
                      <Field label="标签（用顿号或逗号分隔）">
                        <input className="adm-input" value={form.tags.join("、")} onChange={(e) => setForm({ ...form, tags: e.target.value.split(/[、,，|]/).map((t) => t.trim()).filter(Boolean) })} disabled={!canEdit} />
                      </Field>
                      <Field label="型号介绍（显示在商品详情里）">
                        <textarea className="adm-input" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} disabled={!canEdit} placeholder="写几句面向买家的介绍：设计、材质、适合谁…" />
                      </Field>
                      <Field label="卖点（每行一条）">
                        <textarea className="adm-input" rows={4} value={form.highlights.join("\n")} onChange={(e) => setForm({ ...form, highlights: e.target.value.split("\n") })} disabled={!canEdit} placeholder={"例如：\n经典方框，修饰圆脸\n醋酸纤维板材"} />
                      </Field>
                    </div>

                    <div className="mt-4">
                      <p className="text-xs font-medium text-[#55677c]">属性（{form.category}）—— 值 / 单位 / 来源</p>
                      <div className="mt-2 flex flex-col gap-2">
                        {formDefs.map((d) => {
                          const a = attrOf(form, d.name);
                          const highlight = focusField === d.name;
                          return (
                            <div key={d.name} className={`grid grid-cols-1 gap-2 rounded-xl p-2 sm:grid-cols-[120px_1fr_84px_1fr] sm:items-center ${highlight ? "bg-amber-50 ring-1 ring-amber-300" : ""}`}>
                              <span className="text-[13px] text-[#33475e]">
                                {d.name}
                                {d.required && <span className="ml-1 text-[11px] text-amber-700">必填</span>}
                              </span>
                              <input className="adm-input" placeholder={d.type === "number" ? "数值" : "值"} value={a.value} onChange={(e) => setAttr(d.name, { value: e.target.value })} disabled={!canEdit} aria-label={`${d.name} 值`} />
                              <input className="adm-input" placeholder={d.unit ? `单位 ${d.unit}` : "单位"} value={a.unit} onChange={(e) => setAttr(d.name, { unit: e.target.value })} disabled={!canEdit} aria-label={`${d.name} 单位`} />
                              <input className="adm-input" placeholder="来源，如 尺码表 / 质检单" value={a.source} onChange={(e) => setAttr(d.name, { source: e.target.value })} disabled={!canEdit} aria-label={`${d.name} 来源`} />
                            </div>
                          );
                        })}
                      </div>
                      <p className="mt-2 text-[11px] text-[#7a8ba0]">留空的值与来源会被视为“缺失”；只填值不填来源，导购会把它列为待确认。</p>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <button className="btn-navy focus-ring !py-2 !text-[13px]" onClick={saveEditor} disabled={!canEdit}>应用到草稿</button>
                      <button className="btn-ghost focus-ring !py-2 !text-[13px]" onClick={closeEditor}>取消</button>
                      <label className="ml-auto flex items-center gap-1.5 text-xs text-[#55677c]">
                        <input type="checkbox" checked={!!form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked ? 1 : 0 })} disabled={!canEdit} />
                        启用（停用后不参与导购）
                      </label>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </SectionCard>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs text-[#55677c]">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}
