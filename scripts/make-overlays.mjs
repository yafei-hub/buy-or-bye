/**
 * 把设计稿裁切的墨镜 PNG 的浅灰背景抠成透明，输出到 public/products/overlay/<id>.png
 * 只去除“与图片边缘连通的浅灰背景”，保留银色/金色金属框等浅色镜框本体。
 * 运行：node scripts/make-overlays.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";

const SRC_DIR = path.join(process.cwd(), "public", "products");
const OUT_DIR = path.join(SRC_DIR, "overlay");
fs.mkdirSync(OUT_DIR, { recursive: true });

const PNG_IDS = fs
  .readdirSync(SRC_DIR)
  .filter((f) => f.toLowerCase().endsWith(".png"))
  .map((f) => f.replace(/\.png$/i, ""));

function isBackgroundLike(r, g, b) {
  // 设计稿背景是“偏蓝的浅灰”（g 比 r 高约 4~5，b 比 g 高约 5~7），
  // 银色金属框是中性灰（g≈r≈b）、奶油/金色框偏暖（r>b），都不会被误判为背景
  const min = Math.min(r, g, b);
  const max = Math.max(r, g, b);
  return min >= 185 && max <= 250 && g - r >= 2 && b - g >= 2;
}

for (const id of PNG_IDS) {
  const png = PNG.sync.read(fs.readFileSync(path.join(SRC_DIR, `${id}.png`)));
  const { width: w, height: h, data } = png;
  const visited = new Uint8Array(w * h);
  const queue = [];
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const idx = y * w + x;
    if (visited[idx]) return;
    const o = idx * 4;
    if (!isBackgroundLike(data[o], data[o + 1], data[o + 2])) return;
    visited[idx] = 1;
    queue.push(idx);
  };
  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }
  while (queue.length) {
    const idx = queue.pop();
    const x = idx % w;
    const y = Math.floor(idx / w);
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }
  let cleared = 0;
  for (let i = 0; i < w * h; i++) {
    if (visited[i]) {
      data[i * 4 + 3] = 0;
      cleared++;
    }
  }
  // 清理残留的小碎块（邻居眼镜边缘、背景细纹等 < 40 像素的孤立不透明块）
  {
    const seen = new Uint8Array(w * h);
    for (let start = 0; start < w * h; start++) {
      if (visited[start] || seen[start]) continue;
      const comp = [];
      const stack = [start];
      seen[start] = 1;
      while (stack.length) {
        const idx = stack.pop();
        comp.push(idx);
        const x = idx % w;
        const y = Math.floor(idx / w);
        const nb = [x > 0 ? idx - 1 : -1, x < w - 1 ? idx + 1 : -1, y > 0 ? idx - w : -1, y < h - 1 ? idx + w : -1];
        for (const n of nb) {
          if (n >= 0 && !seen[n] && !visited[n]) {
            seen[n] = 1;
            stack.push(n);
          }
        }
      }
      if (comp.length < 40) {
        for (const idx of comp) {
          data[idx * 4 + 3] = 0;
          visited[idx] = 1;
        }
      }
    }
  }
  // 边缘柔化：未清除但与透明像素相邻的浅色抗锯齿像素，按亮度给半透明
  const soft = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (visited[idx]) continue;
      const nearClear = visited[idx - 1] || visited[idx + 1] || visited[idx - w] || visited[idx + w];
      if (!nearClear) continue;
      const o = idx * 4;
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      const lum = (r + g + b) / 3;
      if (lum > 150 && Math.max(r, g, b) - Math.min(r, g, b) < 44) soft[idx] = 1;
    }
  }
  for (let i = 0; i < w * h; i++) {
    if (soft[i]) data[i * 4 + 3] = 110;
  }
  const out = new PNG({ width: w, height: h });
  out.data = data;
  fs.writeFileSync(path.join(OUT_DIR, `${id}.png`), PNG.sync.write(out));
  console.log(`${id}: ${w}x${h}，背景透明像素 ${cleared}（${Math.round((cleared / (w * h)) * 100)}%）`);
}
console.log(`已生成 ${PNG_IDS.length} 张透明墨镜叠加图 → ${OUT_DIR}`);
