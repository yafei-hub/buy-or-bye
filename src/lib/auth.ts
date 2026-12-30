import { cookies } from "next/headers";
import { getAccount } from "./db/repo";
import type { Role, Store } from "./types";

export type Actor = {
  accountId: string;
  name: string;
  role: Role;
  storeId: string;
  isDemo: boolean;
};

/** 当前访问者：读取 bb_account Cookie；默认是只会访问演示环境的访客 */
export async function getActor(): Promise<Actor> {
  const c = await cookies();
  const id = c.get("bb_account")?.value;
  const acc = id ? getAccount(id) : undefined;
  const a = acc && acc.demo === 1 ? acc : getAccount("acc-visitor")!;
  return { accountId: a.id, name: a.name, role: a.role as Role, storeId: a.store_id, isDemo: a.demo === 1 };
}

export function canAccessStore(actor: Actor, store: Store): boolean {
  if (actor.role === "visitor") return store.kind === "demo";
  return actor.storeId === store.id && actor.isDemo;
}

export function canEdit(actor: Actor, store: Store): boolean {
  return canAccessStore(actor, store) && (actor.role === "owner" || actor.role === "operator");
}

export function canPublish(actor: Actor, store: Store): boolean {
  return canAccessStore(actor, store) && actor.role === "owner";
}
