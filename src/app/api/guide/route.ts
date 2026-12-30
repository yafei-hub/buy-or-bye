import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db/repo";
import { answerConcern, runBoard, recheckHandoff, type FaultKind } from "@/lib/guide/service";
import type { Condition } from "@/lib/decision/engine";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let body: {
    store?: string;
    productId?: string;
    stage?: "concern" | "board" | "recheck";
    message?: string;
    conditions?: Condition;
    sessionId?: string;
    fault?: FaultKind;
    preview?: boolean;
    expected?: { price_cents: number; stock_status: string };
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const store = body.store ? getStore(body.store) : undefined;
  if (!store) return NextResponse.json({ error: "store_not_found" }, { status: 404 });

  try {
    if (body.stage === "concern") {
      const res = answerConcern(store.id, body.productId ?? "", body.message ?? "");
      return NextResponse.json(res);
    }
    if (body.stage === "board") {
      if (!body.productId) return NextResponse.json({ error: "product_required" }, { status: 400 });
      const res = await runBoard({
        storeId: store.id,
        productId: body.productId,
        conditions: body.conditions ?? {},
        sessionId: body.sessionId,
        fault: body.fault,
        preview: !!body.preview,
      });
      return NextResponse.json(res);
    }
    if (body.stage === "recheck") {
      if (!body.productId || !body.expected) return NextResponse.json({ error: "bad_request" }, { status: 400 });
      return NextResponse.json(recheckHandoff(body.productId, body.expected));
    }
    return NextResponse.json({ error: "unknown_stage" }, { status: 400 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg === "NOT_FOUND") return NextResponse.json({ error: "product_not_found" }, { status: 404 });
    return NextResponse.json({ error: "server_error", message: msg }, { status: 500 });
  }
}
