import { NextRequest, NextResponse } from "next/server";
import { getActor, canEdit, canPublish } from "@/lib/auth";
import { getStore } from "@/lib/db/repo";
import { buildAdminState } from "@/lib/admin/state";
import { saveDraft, discardDraft, publish, rollback, type PartialDraft } from "@/lib/admin/service";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let body: { store?: string; action?: string; patch?: PartialDraft; note?: string; version?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const actor = await getActor();
  const store = body.store ? getStore(body.store) : undefined;
  if (!store) return NextResponse.json({ error: "store_not_found" }, { status: 404 });

  const actorInfo = { accountId: actor.accountId, name: actor.name, role: actor.role };
  const fail = (status: number, error: string, message: string) => NextResponse.json({ error, message, actor: actorInfo }, { status });

  try {
    switch (body.action) {
      case "saveDraft": {
        if (!canEdit(actor, store)) return fail(403, "forbidden", "访客不能修改配置，请切换为运营或店主。");
        if (!body.patch) return fail(400, "bad_request", "缺少草稿内容");
        saveDraft(store.id, body.patch);
        break;
      }
      case "discardDraft": {
        if (!canEdit(actor, store)) return fail(403, "forbidden", "访客不能修改配置");
        discardDraft(store.id);
        break;
      }
      case "publish": {
        if (!canPublish(actor, store)) return fail(403, "forbidden", "只有店主可以发布配置；运营可编辑并保存草稿。");
        publish(store.id, body.note ?? "", actor.name);
        break;
      }
      case "rollback": {
        if (!canPublish(actor, store)) return fail(403, "forbidden", "只有店主可以回滚版本");
        if (!body.version) return fail(400, "bad_request", "缺少版本号");
        rollback(store.id, body.version, actor.name);
        break;
      }
      default:
        return fail(400, "unknown_action", "未知操作");
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return fail(400, "action_failed", msg);
  }

  const state = buildAdminState(store.id, actor);
  return NextResponse.json({ ok: true, actor: actorInfo, state });
}
