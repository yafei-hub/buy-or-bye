import { canAccessStore, canEdit, canPublish, type Actor } from "../auth";
import { getStore, getTemplates, listAccounts, getUsage, monthlyBudgetCents } from "../db/repo";
import { effectiveSnapshot, listVersions } from "./service";

export function buildAdminState(storeId: string, actor: Actor) {
  const store = getStore(storeId);
  if (!store) return null;
  if (!canAccessStore(actor, store)) return null;
  const { snapshot, hasDraft } = effectiveSnapshot(store.id);
  const versions = listVersions(store.id).map((v) => {
    let initial = false;
    try {
      initial = !!(JSON.parse(v.snapshot) as { initial?: boolean }).initial;
    } catch {
      /* ignore */
    }
    return { version: v.version, note: v.note, published_by: v.published_by, created_at: v.created_at, initial };
  });
  const accounts = listAccounts()
    .filter((a) => a.demo === 1 && (a.role === "visitor" || a.store_id === store.id))
    .map((a) => ({ id: a.id, name: a.name, role: a.role, title: a.title }));
  return {
    store: {
      id: store.id,
      name: store.name,
      brand_name: store.brand_name,
      slug: store.slug,
      kind: store.kind,
      version: store.version,
    },
    actor: { accountId: actor.accountId, name: actor.name, role: actor.role },
    permissions: { canEdit: canEdit(actor, store), canPublish: canPublish(actor, store) },
    snapshot,
    hasDraft,
    versions,
    accounts,
    templates: getTemplates(),
    usage: { ...getUsage(store.id), limit_cents: monthlyBudgetCents() },
  };
}
