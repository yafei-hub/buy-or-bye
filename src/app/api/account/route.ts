import { NextRequest, NextResponse } from "next/server";
import { getActor } from "@/lib/auth";
import { getAccount, listAccounts, listStores } from "@/lib/db/repo";

export const runtime = "nodejs";

/** 演示环境角色切换：只允许在 demo 账号之间切换，无法进入正式店铺 */
export async function GET() {
  const actor = await getActor();
  const accounts = listAccounts().filter((a) => a.demo === 1);
  const stores = listStores()
    .filter((s) => s.kind === "demo")
    .map((s) => ({ id: s.id, name: s.name, slug: s.slug }));
  return NextResponse.json({ actor, accounts, stores });
}

export async function POST(req: NextRequest) {
  let body: { accountId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const acc = body.accountId ? getAccount(body.accountId) : undefined;
  if (!acc || acc.demo !== 1) {
    return NextResponse.json({ error: "forbidden", message: "公开访客只能在演示账号之间切换，无法进入正式店铺。" }, { status: 403 });
  }
  const res = NextResponse.json({ ok: true, actor: { accountId: acc.id, name: acc.name, role: acc.role, storeId: acc.store_id } });
  res.cookies.set("bb_account", acc.id, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 30 });
  return res;
}
