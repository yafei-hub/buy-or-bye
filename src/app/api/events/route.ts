import { NextRequest, NextResponse } from "next/server";
import { getStore, insertEvent } from "@/lib/db/repo";
import { EVENT_TYPES } from "@/lib/types";

export const runtime = "nodejs";

/**
 * 接收行为事件：按事件 ID 去重（失败重试沿用原 ID）。
 * 演示样店环境不接收真实支付事件。
 */
export async function POST(req: NextRequest) {
  let body: {
    id?: string;
    store?: string;
    sessionId?: string;
    productId?: string;
    type?: string;
    payload?: Record<string, unknown>;
    createdAt?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ status: "rejected", reason: "invalid_json" }, { status: 400 });
  }
  if (!body.id || typeof body.id !== "string" || body.id.length > 80) {
    return NextResponse.json({ status: "rejected", reason: "event id required" }, { status: 400 });
  }
  if (!body.type || !(EVENT_TYPES as readonly string[]).includes(body.type)) {
    return NextResponse.json({ status: "rejected", reason: "unknown event type" }, { status: 400 });
  }
  const store = body.store ? getStore(body.store) : undefined;
  if (!store) return NextResponse.json({ status: "rejected", reason: "store not found" }, { status: 404 });
  if (!body.sessionId) return NextResponse.json({ status: "rejected", reason: "session id required" }, { status: 400 });
  // 支付事件：仅接受体验样店的“模拟支付”（payload.simulated === true），并原样记录为演示数据；
  // 非模拟的真实支付事件一律拒绝，避免把点击/模拟当成真实成交。
  if (body.type === "pay") {
    const simulated = (body.payload ?? {}).simulated === true;
    if (store.kind !== "demo" || !simulated) {
      return NextResponse.json({ status: "rejected", reason: "体验样店不产生真实支付；仅接收 simulated=true 的模拟支付演示事件" }, { status: 400 });
    }
  }

  const result = insertEvent({
    id: body.id,
    store_id: store.id,
    session_id: String(body.sessionId).slice(0, 80),
    product_id: body.productId ?? "",
    type: body.type,
    env: store.kind === "demo" ? "demo" : "formal",
    config_version: store.version,
    experiment_group: "demo",
    payload: JSON.stringify(body.payload ?? {}),
    created_at: body.createdAt ?? new Date().toISOString(),
  });
  return NextResponse.json({ status: result });
}
