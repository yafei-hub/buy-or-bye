"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { adminAction, DraftBadge, SectionCard, useAdminState, VersionHistory } from "@/components/admin/shared";
import type { Category, CategoryAttrDef } from "@/lib/types";

type Msg = { kind: "ok" | "err"; text: string } | null;

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export default function AdminCategoriesPage() {
  const sp = useSearchParams();
  const storeId = sp.get("store") ?? "store-bag";
  const { state, setState, error, loading, reload } = useAdminState(storeId);
  const [cats, setCats] = useState<Category[]>([]);
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const [newName, setNewName] = useState("");
  const [tplKey, setTplKey] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);

  useEffect(() => {
    if (state) {
      setCats(clone(state.snapshot.categories));
      setTplKey((k) => k || state.templates[0]?.key || "");
    }
  }, [state]);

  const dirty = useMemo(() => (state ? JSON.stringify(cats) !== JSON.stringify(state.snapshot.categories) : false), [cats, state]);

  if (loading && !state) return <SectionCard><p className="pulse-soft text-sm text-[#55677c]">正在加载品类配置…</p></SectionCard>;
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
  const products = state.snapshot.products;

  function updateCat(id: string, fn: (c: Category) => Category) {
    setCats((prev) => prev.map((c) => (c.id === id ? fn(c) : c)));
  }

  function patchAttr(catId: string, idx: number, patch: Partial<CategoryAttrDef>) {
    updateCat(catId, (c) => ({ ...c, attrs: c.attrs.map((a, i) => (i === idx ? { ...a, ...patch } : a)) }));
  }

  function addAttr(catId: string) {
    updateCat(catId, (c) => ({
      ...c,
      attrs: [...c.attrs, { name: "新属性", unit: "", type: "text", required: false, compare: true, priority: c.attrs.length + 1 }],
    }));
  }

  function removeAttr(catId: string, idx: number) {
    updateCat(catId, (c) => ({ ...c, attrs: c.attrs.filter((_, i) => i !== idx) }));
  }

  function addCategory() {
    const name = newName.trim();
    if (!name) {
      setMsg({ kind: "err", text: "请填写新品类名称，例如“背包”。" });
      return;
    }
    if (cats.some((c) => c.name === name)) {
      setMsg({ kind: "err", text: `品类「${name}」已经存在。` });
      return;
    }
    const tpl = state!.templates.find((t) => t.key === tplKey);
    const cat: Category = {
      id: `cat-${Date.now()}`,
      store_id: storeId,
      name,
      attrs: tpl ? clone(tpl.attrs) : [],
      guide: tpl ? clone(tpl.guide) : { usageOptions: [], preferenceOptions: [] },
      updated_at: new Date().toISOString(),
    };
    setCats((prev) => [...prev, cat]);
    setNewName("");
    setMsg({ kind: "ok", text: `已新增品类「${name}」（来自模板：${tpl?.name ?? "空白"}）。保存草稿并发布后生效，无需修改页面代码。` });
  }

  function confirmDelete() {
    if (!deleteTarget) return;
    const used = products.filter((p) => p.category === deleteTarget.name).length;
    if (used > 0) {
      setMsg({ kind: "err", text: `无法删除「${deleteTarget.name}」：仍有 ${used} 个商品属于该品类。请先调整这些商品的品类。` });
      setDeleteTarget(null);
      return;
    }
    setCats((prev) => prev.filter((c) => c.id !== deleteTarget.id));
    setDeleteTarget(null);
    setMsg({ kind: "ok", text: "品类已从草稿中移除，保存草稿并发布后生效。" });
  }

  async function saveDraft() {
    setBusy(true);
    setMsg(null);
    const res = await adminAction(storeId, "saveDraft", { patch: { categories: cats } });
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
    const res = await adminAction(storeId, "publish", { note: "更新品类配置" });
    setBusy(false);
    if (res.ok) {
      setState(res.state);
      setMsg({ kind: "ok", text: `已发布为 v${res.state.store.version}。` });
    } else setMsg({ kind: "err", text: res.message });
  }

  function missingPreview(cat: Category): { productName: string; fields: string[] }[] {
    const required = cat.attrs.filter((a) => a.required);
    const out: { productName: string; fields: string[] }[] = [];
    for (const p of products.filter((x) => x.category === cat.name)) {
      const fields: string[] = [];
      for (const def of required) {
        const v = p.attrs?.[def.name];
        if (!v || v.value === "" || v.value == null) fields.push(`${def.name}（缺失）`);
        else if (!v.source) fields.push(`${def.name}（缺少来源）`);
      }
      if (fields.length) out.push({ productName: p.name, fields });
    }
    return out;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[26px] font-semibold tracking-wide text-[#1b2a3b]">品类配置</h1>
          <span className="rounded-full bg-white/70 px-3 py-1 text-xs text-[#55677c] shadow-sm">线上 v{state.store.version}</span>
          <DraftBadge hasDraft={state.hasDraft || dirty} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn-ghost focus-ring !py-2 !text-[13px]" onClick={() => void saveDraft()} disabled={busy || !canEdit || !dirty}>保存草稿</button>
          <button className="btn-ghost focus-ring !py-2 !text-[13px]" onClick={() => void discardDraft()} disabled={busy || !canEdit || !state.hasDraft}>放弃草稿</button>
          <button className="btn-navy focus-ring !py-2 !text-[13px]" onClick={() => void publish()} disabled={busy || !canPublish || !state.hasDraft}>发布配置</button>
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

      {/* 新增品类 */}
      <SectionCard>
        <h2 className="text-[17px] font-semibold text-[#1b2a3b]">新增品类（无需改页面代码）</h2>
        <p className="mt-0.5 text-xs text-[#7a8ba0]">从模板库选择一个起点，再按需要改属性、单位、优先提问项与比较字段。</p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="text-xs text-[#55677c]">
            品类名称
            <input className="adm-input mt-1" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="例如：背包 / 雨伞" disabled={!canEdit} aria-label="新品类名称" />
          </label>
          <label className="text-xs text-[#55677c]">
            起始模板
            <select className="adm-input mt-1" value={tplKey} onChange={(e) => setTplKey(e.target.value)} disabled={!canEdit} aria-label="选择模板">
              <option value="">空白模板</option>
              {state.templates.map((t) => (
                <option key={t.key} value={t.key}>{t.name}</option>
              ))}
            </select>
          </label>
          <button className="btn-navy focus-ring !py-2.5 !text-[13px]" onClick={addCategory} disabled={!canEdit}>新增品类</button>
        </div>
        <p className="mt-2 text-[11px] text-[#7a8ba0]">模板库：{state.templates.map((t) => t.name).join(" / ") || "空"}。单位统一换算（如 300 毫米 = 30 厘米）；单位不明的字段不参与比较。</p>
      </SectionCard>

      {/* 已有品类 */}
      {cats.map((cat) => {
        const missing = missingPreview(cat);
        return (
          <SectionCard key={cat.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-[18px] font-semibold text-[#1b2a3b]">{cat.name}</h2>
                <span className="chip">{products.filter((p) => p.category === cat.name).length} 个商品</span>
              </div>
              <button className="chip focus-ring !text-amber-800" onClick={() => setDeleteTarget(cat)} disabled={!canEdit}>删除品类</button>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-xs text-[#55677c]">
                用途选项（用顿号或逗号分隔，作为第二题）
                <input
                  className="adm-input mt-1"
                  value={cat.guide.usageOptions.join("、")}
                  onChange={(e) => updateCat(cat.id, (c) => ({ ...c, guide: { ...c.guide, usageOptions: e.target.value.split(/[、,，]/).map((s) => s.trim()).filter(Boolean) } }))}
                  disabled={!canEdit}
                />
              </label>
              <label className="text-xs text-[#55677c]">
                偏好选项（用顿号或逗号分隔，作为第三题）
                <input
                  className="adm-input mt-1"
                  value={cat.guide.preferenceOptions.join("、")}
                  onChange={(e) => updateCat(cat.id, (c) => ({ ...c, guide: { ...c.guide, preferenceOptions: e.target.value.split(/[、,，]/).map((s) => s.trim()).filter(Boolean) } }))}
                  disabled={!canEdit}
                />
              </label>
            </div>
            {cat.guide.usageRules && Object.keys(cat.guide.usageRules).length > 0 && (
              <p className="mt-2 text-[11px] text-[#7a8ba0]">
                用途隐含硬性条件：{Object.entries(cat.guide.usageRules).map(([k, v]) => `“${k}” → ${v.attr} ≥ ${v.value}${v.unit ?? ""}`).join("；")}
              </p>
            )}

            <div className="thin-scroll mt-4 overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="text-[#7a8ba0]">
                  <tr className="border-b border-white/80">
                    <th className="py-2 pr-2 font-medium">属性名</th>
                    <th className="py-2 pr-2 font-medium">类型</th>
                    <th className="py-2 pr-2 font-medium">单位</th>
                    <th className="py-2 pr-2 font-medium">必填</th>
                    <th className="py-2 pr-2 font-medium">参与比较</th>
                    <th className="py-2 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {cat.attrs.map((a, i) => (
                    <tr key={i} className="border-b border-white/60 last:border-0">
                      <td className="py-1.5 pr-2">
                        <input className="adm-input !h-8 !text-xs" value={a.name} onChange={(e) => patchAttr(cat.id, i, { name: e.target.value })} disabled={!canEdit} aria-label="属性名" />
                      </td>
                      <td className="py-1.5 pr-2">
                        <select className="adm-input !h-8 !text-xs" value={a.type} onChange={(e) => patchAttr(cat.id, i, { type: e.target.value as CategoryAttrDef["type"] })} disabled={!canEdit} aria-label="属性类型">
                          <option value="number">数值</option>
                          <option value="text">文本</option>
                          <option value="option">选项</option>
                        </select>
                      </td>
                      <td className="w-24 py-1.5 pr-2">
                        <input className="adm-input !h-8 !text-xs" value={a.unit ?? ""} onChange={(e) => patchAttr(cat.id, i, { unit: e.target.value })} placeholder="如 mm / g" disabled={!canEdit} aria-label="单位" />
                      </td>
                      <td className="py-1.5 pr-2 text-center">
                        <input type="checkbox" checked={a.required} onChange={(e) => patchAttr(cat.id, i, { required: e.target.checked })} disabled={!canEdit} aria-label="必填" />
                      </td>
                      <td className="py-1.5 pr-2 text-center">
                        <input type="checkbox" checked={a.compare} onChange={(e) => patchAttr(cat.id, i, { compare: e.target.checked })} disabled={!canEdit} aria-label="参与比较" />
                      </td>
                      <td className="py-1.5 text-right">
                        <button className="focus-ring text-[11px] text-amber-800 underline underline-offset-2" onClick={() => removeAttr(cat.id, i)} disabled={!canEdit}>删除</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button className="btn-ghost focus-ring mt-3 !py-1.5 !text-xs" onClick={() => addAttr(cat.id)} disabled={!canEdit}>+ 添加属性</button>

            <div className="mt-4 rounded-2xl bg-white/55 p-3">
              <p className="text-xs font-medium text-[#55677c]">缺失字段预览</p>
              {missing.length === 0 ? (
                <p className="mt-1 text-xs text-emerald-800">所有商品的必填属性齐全且有来源。</p>
              ) : (
                <ul className="mt-1 space-y-1 text-xs text-[#7a5a22]">
                  {missing.map((m) => (
                    <li key={m.productName}>
                      {m.productName}：{m.fields.join("、")}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </SectionCard>
        );
      })}

      {/* 删除确认 */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[#c9d5e6]/50 p-4 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-label="删除品类确认">
          <div className="glass w-full max-w-sm rounded-3xl p-5">
            <p className="text-base font-semibold text-[#1b2a3b]">删除品类「{deleteTarget.name}」？</p>
            <p className="mt-1.5 text-sm text-[#55677c]">该操作只作用于草稿，发布后才会在买家端生效。</p>
            <div className="mt-4 flex gap-2">
              <button className="btn-ghost focus-ring flex-1" onClick={() => setDeleteTarget(null)}>取消</button>
              <button className="btn-navy focus-ring flex-1" onClick={confirmDelete}>确认删除</button>
            </div>
          </div>
        </div>
      )}

      <SectionCard>
        <h2 className="text-[17px] font-semibold text-[#1b2a3b]">版本历史与回滚</h2>
        <p className="mt-0.5 mb-3 text-xs text-[#7a8ba0]">回滚会恢复该版本的整店配置快照，并记为新的版本号；历史记录保留。</p>
        <VersionHistory state={state} onState={(s) => setState(s)} onError={(m) => setMsg({ kind: "err", text: m })} />
      </SectionCard>
    </div>
  );
}
