/**
 * 生成新增墨镜款式的插画 SVG → public/products/<id>.svg
 * （原先 14 款继续使用从设计稿裁出的 PNG）
 * 运行：node scripts/gen-sunglasses-svgs.mjs
 */
import fs from "node:fs";
import path from "node:path";

const OUT = path.join(process.cwd(), "public", "products");
fs.mkdirSync(OUT, { recursive: true });

const W = 480;
const H = 220;

// 左镜片轮廓（以镜片中心为原点，y 向下），右镜片镜像复用
const LENS_PATH = {
  square: "M-56 -42 H56 V42 H-56 Z",
  rectangle: "M-58 -32 H58 V32 H-58 Z",
  oversize: "M-66 -52 H66 V52 H-66 Z",
  oval: "M-62 0 A62 42 0 1 1 62 0 A62 42 0 1 1 -62 0 Z",
  round: "M-50 0 A50 50 0 1 1 50 0 A50 50 0 1 1 -50 0 Z",
  geometric: "M-54 -28 L-8 -50 L48 -34 L60 6 L30 42 L-24 46 L-58 14 Z",
  cateye: "M-58 8 C-62 -28 -30 -46 2 -40 C36 -34 64 -30 70 -48 C74 -18 58 28 18 40 C-10 48 -48 42 -58 8 Z",
  aviator: "M-54 -18 C-34 -40 26 -44 50 -28 C66 -16 58 24 18 40 C-14 50 -50 36 -54 -18 Z",
  browline: "M-54 -38 H54 V14 C54 36 36 44 0 44 C-36 44 -54 36 -54 14 Z",
  wrap: null, // 运动包覆款单独绘制
};

function roundedPath(d, r) {
  // 给直角多边形加圆角：用 stroke-linejoin=round 的粗描边 + 填充实现视觉圆角
  return d;
}

function sunglasses({ id, shape, frame, frame2, lens, lens2, material = "acetate" }) {
  const thick = material === "metal" ? 7 : 13;
  const grd = `<linearGradient id="lens-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lens2 || lens}"/><stop offset="1" stop-color="${lens}"/></linearGradient>
  <linearGradient id="frame-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${frame2 || frame}"/><stop offset="1" stop-color="${frame}"/></linearGradient>`;

  const bg = shape === "wrap"
    ? `<path d="M118 92 C150 62 330 62 362 92 C372 128 336 160 240 160 C144 160 108 128 118 92 Z" fill="url(#lens-${id})" stroke="url(#frame-${id})" stroke-width="${thick + 2}" stroke-linejoin="round"/>
       <path d="M150 86 C176 74 206 70 240 70" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="6" stroke-linecap="round"/>
       <path d="M236 64 C242 80 242 92 240 104" fill="none" stroke="url(#frame-${id})" stroke-width="10" stroke-linecap="round"/>
       <path d="M118 96 L92 86 M362 96 L388 86" stroke="url(#frame-${id})" stroke-width="12" stroke-linecap="round"/>`
    : (() => {
        const d = LENS_PATH[shape] || LENS_PATH.square;
        const left = `<g transform="translate(166 108)"><path d="${d}" fill="url(#lens-${id})" stroke="url(#frame-${id})" stroke-width="${thick}" stroke-linejoin="round"/></g>`;
        const right = `<g transform="translate(314 108) scale(-1 1)"><path d="${d}" fill="url(#lens-${id})" stroke="url(#frame-${id})" stroke-width="${thick}" stroke-linejoin="round"/></g>`;
        const bridgeW = Math.round(thick * 0.85);
        const bridge = `<path d="M 214 100 Q 240 84 266 100" fill="none" stroke="url(#frame-${id})" stroke-width="${bridgeW}" stroke-linecap="round"/>`;
        const temples = `<path d="M 104 96 L 82 88 M 376 96 L 398 88" stroke="url(#frame-${id})" stroke-width="${thick}" stroke-linecap="round"/>`;
        const hinge = material === "metal" ? `<circle cx="110" cy="100" r="5" fill="#f0d9a8"/><circle cx="370" cy="100" r="5" fill="#f0d9a8"/>` : "";
        const brow = shape === "browline"
          ? `<rect x="102" y="64" width="132" height="20" rx="8" fill="url(#frame-${id})"/><rect x="246" y="64" width="132" height="20" rx="8" fill="url(#frame-${id})"/><rect x="226" y="64" width="28" height="9" rx="4" fill="url(#frame-${id})"/><circle cx="116" cy="74" r="3.5" fill="#e8c37a"/><circle cx="364" cy="74" r="3.5" fill="#e8c37a"/>`
          : "";
        const shine = `<path d="M 132 78 C 148 68 168 66 184 70" fill="none" stroke="#fff" stroke-opacity=".30" stroke-width="6" stroke-linecap="round"/><path d="M 280 78 C 296 68 316 66 332 70" fill="none" stroke="#fff" stroke-opacity=".30" stroke-width="6" stroke-linecap="round"/>`;
        const nosePads = material === "metal" ? `<path d="M 204 116 q -8 8 2 14 M 276 116 q 8 8 -2 14" fill="none" stroke="#d9c08a" stroke-width="4" stroke-linecap="round"/>` : "";
        return `${temples}${left}${right}${bridge}${brow}${shine}${hinge}${nosePads}`;
      })();

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>${grd}</defs>
  <ellipse cx="240" cy="200" rx="126" ry="9" fill="#1c2431" opacity=".10"/>
  ${bg}
</svg>
`;
}

const items = [
  { id: "oval-tortoise", shape: "oval", frame: "#5f3a20", frame2: "#8a5a34", lens: "#5a3b22", material: "acetate" },
  { id: "geo-gold", shape: "geometric", frame: "#b98f4d", frame2: "#e0bf82", lens: "#6b6f5a", material: "metal" },
  { id: "cateye-cream", shape: "cateye", frame: "#e3d4ba", frame2: "#f3e9d8", lens: "#7a5a3a", material: "acetate" },
  { id: "brow-metal", shape: "browline", frame: "#23272e", frame2: "#3a4049", lens: "#44524a", material: "metal" },
  { id: "wrap-sport", shape: "wrap", frame: "#2b3644", frame2: "#41526a", lens: "#3f6b96", lens2: "#6fa3d0", material: "tr90" },
  { id: "rect-slim", shape: "rectangle", frame: "#1f2328", frame2: "#3a3f46", lens: "#4a4a44", material: "acetate" },
  { id: "oversize-demi", shape: "oversize", frame: "#b08253", frame2: "#cfa475", lens: "#6b4a2f", material: "acetate" },
  { id: "cat-red", shape: "cateye", frame: "#6e2f34", frame2: "#8f464c", lens: "#3e2c2c", material: "acetate" },
  { id: "geo-tortoise", shape: "geometric", frame: "#6e4426", frame2: "#96603a", lens: "#5a3b22", material: "acetate" },
  { id: "round-crystal", shape: "round", frame: "#c8b08a", frame2: "#e2d0b2", lens: "#8a6a4a", material: "acetate" },
  { id: "aviator-gold", shape: "aviator", frame: "#b98f4d", frame2: "#e0bf82", lens: "#5f6f5f", material: "metal" },
  { id: "oval-black", shape: "oval", frame: "#1f2328", frame2: "#3d434c", lens: "#30343a", material: "acetate" },
  // —— 第三版补齐：8 个款式每款至少 5 个型号 ——
  { id: "round-amber", shape: "round", frame: "#8a5a34", frame2: "#a5703f", lens: "#5a3b22", material: "acetate" },
  { id: "aviator-black", shape: "aviator", frame: "#1c1f24", frame2: "#3a4049", lens: "#3b4046", material: "metal" },
  { id: "aviator-rose", shape: "aviator", frame: "#c98f7a", frame2: "#e0b09a", lens: "#7a5a52", material: "metal" },
  { id: "cateye-leopard", shape: "cateye", frame: "#b07a3a", frame2: "#d09a55", lens: "#5a3b22", material: "acetate" },
  { id: "oval-gold", shape: "oval", frame: "#c9a15a", frame2: "#e0bf82", lens: "#5f6f52", material: "metal" },
  { id: "oval-cream", shape: "oval", frame: "#e6d8bf", frame2: "#f3ead9", lens: "#8a6a4a", material: "acetate" },
  { id: "oval-tiger", shape: "oval", frame: "#9a5f2a", frame2: "#c08145", lens: "#4a3a2a", material: "acetate" },
  { id: "geo-silver", shape: "geometric", frame: "#b9c0c9", frame2: "#d8dde3", lens: "#6f7a82", material: "metal" },
  { id: "geo-black", shape: "geometric", frame: "#1c1f24", frame2: "#3a3f46", lens: "#3a3f44", material: "acetate" },
  { id: "geo-cream", shape: "geometric", frame: "#e6d8bf", frame2: "#f3ead9", lens: "#7a5a3a", material: "acetate" },
  { id: "wrap-white", shape: "wrap", frame: "#e9edf2", frame2: "#ffffff", lens: "#5b86b0", lens2: "#8fb8dd", material: "tr90" },
  { id: "wrap-black", shape: "wrap", frame: "#1c1f24", frame2: "#3a4049", lens: "#4a4f55", material: "tr90" },
  { id: "wrap-red", shape: "wrap", frame: "#8a3a34", frame2: "#b0524c", lens: "#b0563a", lens2: "#e08a5a", material: "tr90" },
  { id: "wrap-green", shape: "wrap", frame: "#4a6b4a", frame2: "#6c8f6c", lens: "#5a8a5a", material: "tr90" },
  { id: "over-tortoise", shape: "oversize", frame: "#7a4a2a", frame2: "#a06b40", lens: "#5a3b22", material: "acetate" },
  { id: "over-black", shape: "oversize", frame: "#1c1f24", frame2: "#3a3f46", lens: "#2f343a", material: "acetate" },
  { id: "over-cream", shape: "oversize", frame: "#e6d8bf", frame2: "#f3ead9", lens: "#8a6a4a", material: "acetate" },
  { id: "over-crystal", shape: "oversize", frame: "#bfc6cf", frame2: "#dce2e8", lens: "#6f7a82", material: "tr90" },
];

let n = 0;
for (const it of items) {
  fs.writeFileSync(path.join(OUT, `${it.id}.svg`), sunglasses(it));
  n++;
}
console.log(`已生成 ${n} 张墨镜插画 → ${OUT}`);
