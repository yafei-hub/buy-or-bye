import { NextRequest, NextResponse } from "next/server";
import { getActor } from "@/lib/auth";
import { getStore } from "@/lib/db/repo";
import { buildAdminState } from "@/lib/admin/state";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const storeRef = req.nextUrl.searchParams.get("store") ?? "store-bag";
  const actor = await getActor();
  const store = getStore(storeRef);
  if (!store) return NextResponse.json({ error: "store_not_found" }, { status: 404 });
  const state = buildAdminState(store.id, actor);
  if (!state) {
    return NextResponse.json({ error: "forbidden", message: "当前身份无权访问该店铺" }, { status: 403 });
  }
  return NextResponse.json(state);
}
