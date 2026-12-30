import fs from "node:fs";
import path from "node:path";
import Link from "next/link";

export const dynamic = "force-dynamic";

type Credit = { file: string; kind: string; source: string; title: string; author: string; license: string; sourceUrl: string };

export default function CreditsPage() {
  let list: Credit[] = [];
  try {
    list = JSON.parse(fs.readFileSync(path.join(process.cwd(), "public", "credits.json"), "utf8")) as Credit[];
  } catch {
    list = [];
  }
  return (
    <main className="contour-bg min-h-screen w-full px-4 py-8">
      <div className="glass mx-auto w-full max-w-4xl rounded-[28px] p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-[22px] font-semibold text-[#1b2a3b]">素材来源与授权说明</h1>
          <Link href="/store" className="btn-ghost focus-ring !py-2 !text-[13px]">← 返回体验样店</Link>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[#55677c]">
          本项目商品图片来自免费图库（Unsplash、Wikimedia Commons），仅用于体验样店与作品集演示；品牌、型号、参数与价格为公开资料整理，图片为同类实物示意图，可能与具体型号略有差异。
        </p>
        <div className="thin-scroll mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="text-[#7a8ba0]">
              <tr className="border-b border-white/80">
                <th className="py-2 pr-3 font-medium">文件</th>
                <th className="py-2 pr-3 font-medium">用途</th>
                <th className="py-2 pr-3 font-medium">来源 / 标题</th>
                <th className="py-2 pr-3 font-medium">作者</th>
                <th className="py-2 pr-3 font-medium">许可</th>
                <th className="py-2 font-medium">原始页面</th>
              </tr>
            </thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.file} className="border-b border-white/60 last:border-0">
                  <td className="py-2 pr-3 font-mono text-[11px] text-[#33475e]">{c.file}</td>
                  <td className="py-2 pr-3 text-[#33475e]">{c.kind === "portrait" ? "试戴模特" : "商品图"}</td>
                  <td className="py-2 pr-3 text-[#33475e]">
                    {c.source} · {c.title}
                  </td>
                  <td className="py-2 pr-3 text-[#55677c]">{c.author || "—"}</td>
                  <td className="py-2 pr-3 text-[#55677c]">{c.license || "—"}</td>
                  <td className="py-2">
                    {c.sourceUrl ? (
                      <a href={c.sourceUrl} target="_blank" rel="noreferrer" className="text-[#2f4c6e] underline underline-offset-2">
                        查看
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
              {list.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-xs text-[#7a8ba0]">暂无素材来源记录</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
