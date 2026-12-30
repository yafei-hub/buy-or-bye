import { NextResponse } from "next/server";
import { getStore, listStores } from "@/lib/db/repo";

export const runtime = "nodejs";

/** 健康检查：部署平台的探活地址，同时会触发首次建库与写入种子数据 */
export function GET() {
  try {
    const stores = listStores();
    const bag = getStore("store-bag");
    return NextResponse.json({
      ok: true,
      stores: stores.length,
      demoStore: bag?.name ?? null,
      time: new Date().toISOString(),
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
