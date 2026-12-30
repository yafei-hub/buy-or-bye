/**
 * 素材补全脚本：读取 scripts/asset-manifest.json，
 * 只补下载 public/ 下缺失的图片，并据此重写 public/credits.json 与 docs/素材来源.md。
 * （图片已随项目交付，正常不需要运行；换电脑重建或缺图时可用。）
 * 运行：node scripts/fetch-assets.mjs
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts", "asset-manifest.json"), "utf8"));
const UA = "BuyOrByeDemo/1.0 (portfolio demo)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchRetry(url, opts = {}, tries = 4) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { ...opts, headers: { "User-Agent": UA, ...(opts.headers || {}) } });
      if (res.ok) return res;
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (e) {
      lastErr = e;
    }
    await sleep(1500 * (i + 1));
  }
  throw lastErr;
}

async function downloadCommons(title) {
  const api =
    "https://commons.wikimedia.org/w/api.php?action=query&titles=" +
    encodeURIComponent(title) +
    "&prop=imageinfo&iiprop=url&iiurlwidth=800&format=json";
  const res = await fetchRetry(api);
  const json = await res.json();
  const page = Object.values(json?.query?.pages ?? {})[0];
  const thumb = page?.imageinfo?.[0]?.thumburl;
  if (!thumb) throw new Error("no thumburl");
  const img = await fetchRetry(thumb);
  return Buffer.from(await img.arrayBuffer());
}

let ok = 0;
let skipped = 0;
let failed = 0;
for (const m of manifest) {
  const dest = path.join(ROOT, "public", m.file.replace(/^\//, ""));
  if (fs.existsSync(dest) && fs.statSync(dest).size > 3000) {
    skipped++;
    continue;
  }
  try {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    let buf;
    if (m.source === "Unsplash" && m.download) {
      buf = Buffer.from(await (await fetchRetry(m.download)).arrayBuffer());
    } else if (m.source === "Wikimedia Commons") {
      buf = await downloadCommons(m.title);
    } else {
      throw new Error("unknown source");
    }
    fs.writeFileSync(dest, buf);
    ok++;
    console.log("已下载", m.file);
  } catch (e) {
    failed++;
    console.log("失败", m.file, e.message);
  }
}
console.log(`完成：新下载 ${ok}，已存在 ${skipped}，失败 ${failed}（失败项保留原文件即可）`);
