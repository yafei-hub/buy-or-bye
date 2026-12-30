/**
 * 生成演示店铺（多品类）的商品插画 SVG → public/products/<id>.svg
 * 运行：node scripts/gen-product-svgs.mjs
 */
import fs from "node:fs";
import path from "node:path";

const OUT = path.join(process.cwd(), "public", "products");
fs.mkdirSync(OUT, { recursive: true });

const W = 480;
const H = 300;
const wrap = (inner, defs = "", bg = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>${defs}</defs>
  ${bg}
  <ellipse cx="240" cy="270" rx="120" ry="11" fill="#1c2431" opacity=".10"/>
  ${inner}
</svg>
`;

const lin = (id, c1, c2, vertical = true) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0}"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`;

/* ---------------- 头戴式降噪耳机 ---------------- */
function headphone(id, body, body2, pad, metal) {
  const defs = lin(`${id}-b`, body, body2) + lin(`${id}-p`, pad, body2);
  const inner = `
  <path d="M152 172 C152 66 328 66 328 172" fill="none" stroke="url(#${id}-b)" stroke-width="24" stroke-linecap="round"/>
  <path d="M166 150 C176 92 304 92 314 150" fill="none" stroke="${metal}" stroke-width="7" stroke-linecap="round" opacity=".75"/>
  <rect x="120" y="148" width="74" height="114" rx="34" fill="url(#${id}-b)"/>
  <rect x="286" y="148" width="74" height="114" rx="34" fill="url(#${id}-b)"/>
  <rect x="140" y="166" width="44" height="80" rx="22" fill="url(#${id}-p)"/>
  <rect x="296" y="166" width="44" height="80" rx="22" fill="url(#${id}-p)"/>
  <rect x="128" y="172" width="7" height="66" rx="3.5" fill="#fff" opacity=".22"/>
  <rect x="294" y="172" width="7" height="66" rx="3.5" fill="#fff" opacity=".22"/>
  <circle cx="157" cy="152" r="5" fill="${metal}"/>
  <circle cx="323" cy="152" r="5" fill="${metal}"/>`;
  return wrap(inner, defs);
}

/* ---------------- 真无线降噪耳机 ---------------- */
function earbuds(id, shell, shell2, accent) {
  const defs = lin(`${id}-s`, shell, shell2) + lin(`${id}-a`, accent, shell2);
  const inner = `
  <rect x="196" y="128" width="150" height="118" rx="46" fill="url(#${id}-s)"/>
  <path d="M196 168 h150" stroke="#000" stroke-opacity=".12" stroke-width="3"/>
  <rect x="236" y="218" width="70" height="8" rx="4" fill="#000" opacity=".16"/>
  <circle cx="271" cy="154" r="11" fill="${accent}" opacity=".9"/>
  <g>
    <ellipse cx="138" cy="150" rx="30" ry="34" fill="url(#${id}-a)"/>
    <rect x="128" y="172" width="22" height="70" rx="11" fill="url(#${id}-a)"/>
    <ellipse cx="146" cy="140" rx="9" ry="12" fill="#fff" opacity=".35"/>
  </g>
  <g>
    <ellipse cx="346" cy="150" rx="30" ry="34" fill="url(#${id}-s)"/>
    <rect x="334" y="172" width="22" height="70" rx="11" fill="url(#${id}-s)"/>
    <ellipse cx="354" cy="140" rx="9" ry="12" fill="#fff" opacity=".35"/>
  </g>`;
  return wrap(inner, defs);
}

/* ---------------- 开放式运动耳机（耳挂） ---------------- */
function earhook(id, body, body2, accent) {
  const defs = lin(`${id}-b`, body, body2);
  const one = (x, flip) => `
  <g transform="translate(${x} 0) scale(${flip ? -1 : 1} 1)">
    <path d="M0 150 C40 70 150 66 130 130 C120 168 70 178 44 160" fill="none" stroke="url(#${id}-b)" stroke-width="18" stroke-linecap="round"/>
    <ellipse cx="34" cy="168" rx="30" ry="24" fill="url(#${id}-b)"/>
    <ellipse cx="34" cy="168" rx="14" ry="10" fill="${accent}"/>
    <rect x="96" y="98" width="58" height="34" rx="17" fill="url(#${id}-b)" transform="rotate(12 125 115)"/>
  </g>`;
  const inner = `${one(96, false)}${one(300, true)}`;
  return wrap(inner, defs);
}

/* ---------------- 保温杯 ---------------- */
function tumbler(id, body, body2, lid, accent, straw = false) {
  const defs = lin(`${id}-t`, body, body2, false) + lin(`${id}-l`, lid, body2);
  const inner = `
  <path d="M178 108 L302 108 L290 246 C289 256 280 262 270 262 L210 262 C200 262 191 256 190 246 Z" fill="url(#${id}-t)"/>
  <path d="M196 118 L206 118 L214 250 L206 252 Z" fill="#fff" opacity=".20"/>
  <rect x="170" y="80" width="140" height="36" rx="14" fill="url(#${id}-l)"/>
  <rect x="182" y="64" width="116" height="24" rx="12" fill="${lid}"/>
  <rect x="186" y="70" width="40" height="6" rx="3" fill="#fff" opacity=".3"/>
  ${straw ? `<rect x="292" y="26" width="12" height="76" rx="6" fill="${accent}" transform="rotate(12 298 64)"/><rect x="252" y="52" width="40" height="18" rx="9" fill="${accent}" opacity=".9"/>` : `<rect x="212" y="34" width="56" height="30" rx="10" fill="${accent}"/>`}
  <rect x="196" y="176" width="88" height="40" rx="14" fill="#fff" opacity=".14"/>
  <rect x="212" y="190" width="56" height="5" rx="2.5" fill="#fff" opacity=".45"/>
  <rect x="212" y="201" width="36" height="5" rx="2.5" fill="#fff" opacity=".3"/>`;
  return wrap(inner, defs);
}

/* ---------------- 台灯 ---------------- */
function lamp(id, body, body2, shade, glow, accent) {
  const defs = lin(`${id}-b`, body, body2, false) + `<radialGradient id="${id}-g" cx="50%" cy="20%" r="80%"><stop offset="0" stop-color="${glow}" stop-opacity=".55"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>`;
  const inner = `
  <rect x="176" y="232" width="128" height="30" rx="15" fill="url(#${id}-b)"/>
  <rect x="226" y="96" width="16" height="142" rx="8" fill="url(#${id}-b)"/>
  <circle cx="234" cy="186" r="13" fill="${accent}"/>
  <g transform="rotate(-18 234 104)">
    <rect x="150" y="76" width="168" height="40" rx="20" fill="url(#${id}-b)"/>
    <rect x="164" y="108" width="140" height="10" rx="5" fill="${shade}"/>
  </g>
  <path d="M156 128 L356 128 L410 262 L108 262 Z" fill="url(#${id}-g)"/>
  <circle cx="246" cy="118" r="10" fill="${glow}" opacity=".9"/>`;
  return wrap(inner, defs);
}

/* ---------------- 充电宝 ---------------- */
function powerbank(id, body, body2, accent, mag = false) {
  const defs = lin(`${id}-b`, body, body2);
  const inner = `
  <rect x="158" y="70" width="164" height="180" rx="34" fill="url(#${id}-b)"/>
  <rect x="172" y="84" width="136" height="152" rx="24" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="2"/>
  ${mag ? `<circle cx="240" cy="150" r="44" fill="none" stroke="${accent}" stroke-width="6" opacity=".85"/><rect x="252" y="148" width="12" height="24" rx="4" fill="${accent}" opacity=".85"/>` : `<g fill="${accent}"><rect x="212" y="112" width="56" height="30" rx="8" opacity=".92"/><rect x="218" y="104" width="14" height="10" rx="4"/><rect x="248" y="104" width="14" height="10" rx="4"/><rect x="222" y="120" width="12" height="14" rx="3" fill="#fff" opacity=".85"/><rect x="240" y="120" width="12" height="14" rx="3" fill="#fff" opacity=".85"/></g>
  <g fill="${accent}"><circle cx="224" cy="170" r="4"/><circle cx="240" cy="170" r="4"/><circle cx="256" cy="170" r="4"/><circle cx="272" cy="170" r="4" opacity=".4"/></g>`}
  <rect x="196" y="226" width="34" height="10" rx="5" fill="#000" opacity=".28"/>
  <rect x="246" y="226" width="34" height="10" rx="5" fill="#000" opacity=".28"/>
  <rect x="172" y="82" width="10" height="150" rx="5" fill="#fff" opacity=".12"/>`;
  return wrap(inner, defs);
}

/* ---------------- 雨伞 ---------------- */
function umbrella(id, canopy, canopy2, shaft, handle, wood = false) {
  const defs = lin(`${id}-c`, canopy, canopy2, false);
  const inner = `
  <path d="M90 190 C104 96 376 96 390 190 C350 172 310 172 280 190 C260 174 240 172 226 190 C214 172 196 172 180 190 C160 172 130 172 90 190 Z" fill="url(#${id}-c)"/>
  <path d="M240 96 L240 190" stroke="#000" stroke-opacity=".10" stroke-width="2"/>
  <path d="M180 190 C176 150 200 116 240 100 M300 190 C304 150 280 116 240 100" stroke="#fff" stroke-opacity=".16" stroke-width="3" fill="none"/>
  <rect x="236" y="186" width="8" height="64" rx="4" fill="${shaft}"/>
  ${wood
    ? `<rect x="228" y="240" width="24" height="44" rx="10" fill="${handle}"/><rect x="230" y="246" width="6" height="32" rx="3" fill="#fff" opacity=".2"/>`
    : `<path d="M240 248 v20 a18 18 0 0 1 -36 0 v-8" fill="none" stroke="${handle}" stroke-width="11" stroke-linecap="round"/>`}
  <path d="M226 88 L240 72 L254 88" fill="none" stroke="${shaft}" stroke-width="6" stroke-linecap="round"/>`;
  return wrap(inner, defs);
}

/* ---------------- 键盘 ---------------- */
function keyboard(id, body, body2, keyA, keyB, accent) {
  const defs = lin(`${id}-b`, body, body2);
  let keys = "";
  const rows = 3;
  const cols = 9;
  const kw = 40;
  const gap = 8;
  const startX = 240 - (cols * kw + (cols - 1) * gap) / 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wide = r === rows - 1 && c === 3;
      if (wide) continue;
      const x = startX + c * (kw + gap) + (r === rows - 1 && c > 3 ? kw + gap : 0);
      const hot = (r === 0 && c === 0) || (r === 1 && c === 2);
      keys += `<rect x="${x}" y="${112 + r * (kw + gap)}" width="${r === rows - 1 && c === 3 ? kw * 2 + gap : kw}" height="${kw}" rx="9" fill="${hot ? accent : (c + r) % 3 === 0 ? keyA : keyB}" opacity="${r === rows - 1 && c === 7 ? 0 : 1}"/>`;
    }
  }
  // 最后一行第 8 个键隐藏成空格键效果：额外画一个长空格
  const inner = `
  <rect x="${startX - 22}" y="88" width="${cols * kw + (cols - 1) * gap + 44}" height="${rows * kw + (rows - 1) * gap + 44}" rx="26" fill="url(#${id}-b)"/>
  ${keys}
  <rect x="${startX + 3 * (kw + gap) - 2}" y="${112 + 2 * (kw + gap)}" width="${kw * 4 + gap * 3 + 4}" height="${kw}" rx="9" fill="${keyA}"/>
  <rect x="${startX - 10}" y="96" width="24" height="10" rx="5" fill="#fff" opacity=".14"/>`;
  return wrap(inner, defs);
}

/* ---------------- 商务电脑包（背包类） ---------------- */
function briefcase(id, body, body2, accent, metal) {
  const defs = lin(`${id}-b`, body, body2) + lin(`${id}-p`, accent, body2);
  const inner = `
  <path d="M204 62 C204 46 218 40 240 40 C262 40 276 46 276 62" fill="none" stroke="${body2}" stroke-width="10" stroke-linecap="round"/>
  <rect x="132" y="60" width="216" height="202" rx="34" fill="url(#${id}-b)"/>
  <path d="M132 104 C132 80 150 60 176 60 H304 C330 60 348 80 348 104 V114 H132 Z" fill="url(#${id}-p)"/>
  <rect x="206" y="112" width="68" height="14" rx="7" fill="#000" opacity=".35"/>
  <rect x="160" y="148" width="160" height="86" rx="18" fill="#000" opacity=".14"/>
  <rect x="176" y="164" width="128" height="54" rx="12" fill="none" stroke="${metal}" stroke-width="2.5" stroke-dasharray="5 5"/>
  <rect x="220" y="178" width="40" height="26" rx="5" fill="${metal}" opacity=".9"/>
  <circle cx="150" cy="120" r="4" fill="${metal}"/><circle cx="330" cy="120" r="4" fill="${metal}"/>`;
  return wrap(inner, defs);
}

const files = {
  // 耳机
  "hp-over": headphone("hp-over", "#39465c", "#252e3e", "#4d5d78", "#c9a36b"),
  "hp-tws": earbuds("hp-tws", "#f4f1ea", "#d9d4c8", "#c9a36b"),
  "hp-open": earhook("hp-open", "#4f7380", "#38565f", "#e6c98a"),
  // 保温杯
  "cup-500": tumbler("cup-500", "#7c9a86", "#5a7664", "#e9e6de", "#c9a36b"),
  "cup-1000": tumbler("cup-1000", "#e7c3b8", "#d4a79b", "#f6f1e8", "#8b6a5a", true),
  // 台灯
  "lamp-pro": lamp("lamp-pro", "#f3f2ee", "#d8d6cf", "#fff3cf", "#ffe08a", "#b6b3a8"),
  "lamp-fold": lamp("lamp-fold", "#3f5f86", "#2b4566", "#dfe9f7", "#ffe9b0", "#f0d18a"),
  // 充电宝
  "pb-20000": powerbank("pb-20000", "#3d434c", "#262b32", "#7fd1a6"),
  "pb-10000": powerbank("pb-10000", "#e2d6c1", "#c9b89d", "#8a7a63", true),
  // 雨伞
  "umb-auto": umbrella("umb-auto", "#2f3a4c", "#1f2836", "#b8c2d0", "#1d232d"),
  "umb-long": umbrella("umb-long", "#47654f", "#314a38", "#d9c9a3", "#8a5f3c", true),
  // 键盘
  "kb-75": keyboard("kb-75", "#33383f", "#1f2328", "#ece6d6", "#c9c2b0", "#7c9a86"),
  "kb-slim": keyboard("kb-slim", "#eef1f5", "#cfd5de", "#ffffff", "#e4e8ee", "#5b7fa8"),
  // 背包
  "bag-biz": briefcase("bag-biz", "#2c3a52", "#1b2536", "#3c4d69", "#c9a36b"),
};

let n = 0;
for (const [id, svg] of Object.entries(files)) {
  fs.writeFileSync(path.join(OUT, `${id}.svg`), svg);
  n++;
}
console.log(`已生成 ${n} 张商品插画 → ${OUT}`);
