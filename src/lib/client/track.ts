"use client";

const SESSION_TTL_MS = 30 * 60 * 1000;

/** 同一店铺、同一会话只计一次；连续 30 分钟无操作后新建会话 */
export function getSessionId(storeId: string): string {
  const key = `bb_session_${storeId}`;
  const now = Date.now();
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const o = JSON.parse(raw) as { id: string; last: number };
      if (o.id && now - o.last < SESSION_TTL_MS) {
        localStorage.setItem(key, JSON.stringify({ id: o.id, last: now }));
        return o.id;
      }
    }
  } catch {
    /* ignore */
  }
  const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().replace(/-/g, "") : `${now}-${Math.random().toString(36).slice(2)}`;
  try {
    localStorage.setItem(key, JSON.stringify({ id, last: now }));
  } catch {
    /* ignore */
  }
  return id;
}

function newEventId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** 发送行为事件；失败重试沿用同一个事件 ID，服务端按 ID 去重 */
export async function track(input: { store: string; productId?: string; type: string; payload?: Record<string, unknown> }): Promise<void> {
  if (typeof window === "undefined") return;
  const body = JSON.stringify({
    id: newEventId(),
    store: input.store,
    sessionId: getSessionId(input.store),
    productId: input.productId ?? "",
    type: input.type,
    payload: input.payload ?? {},
  });
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch("/api/events", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true });
      if (res.ok || res.status === 400 || res.status === 404) return;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
  }
}
