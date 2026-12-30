"use client";

import { useState } from "react";
import { adminAction, fmtTime, type AdminState } from "./shared";

export function VersionHistory({ state, onState, onError }: { state: AdminState; onState: (s: AdminState) => void; onError: (m: string) => void }) {
  const [busy, setBusy] = useState<number | null>(null);

  async function doRollback(v: number) {
    if (!window.confirm(`确定回滚到 v${v} 吗？当前配置会被该版本的快照覆盖，并记为新的版本号。`)) return;
    setBusy(v);
    const res = await adminAction(state.store.id, "rollback", { version: v });
    setBusy(null);
    if (res.ok) onState(res.state);
    else onError(res.message);
  }

  return (
    <div>
      <ul className="space-y-2">
        {state.versions.map((v) => (
          <li key={v.version} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/60 px-3.5 py-2.5 text-sm">
            <div className="min-w-0">
              <p className="font-medium text-[#1f2e3f]">
                v{v.version} <span className="ml-1 text-xs font-normal text-[#5c6f85]">{v.note}</span>
              </p>
              <p className="text-[11px] text-[#7a8ba0]">
                {fmtTime(v.created_at)} · {v.published_by}
                {v.version === state.store.version ? " · 当前线上" : ""}
              </p>
            </div>
            {!v.initial && v.version !== state.store.version && (
              <button className="chip focus-ring disabled:opacity-50" disabled={!state.permissions.canPublish || busy !== null} onClick={() => doRollback(v.version)}>
                {busy === v.version ? "回滚中…" : "回滚到此版本"}
              </button>
            )}
          </li>
        ))}
      </ul>
      {!state.permissions.canPublish && <p className="mt-2 text-[11px] text-[#7a8ba0]">只有店主可以回滚版本。</p>}
    </div>
  );
}
