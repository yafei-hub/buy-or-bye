import type { CategoryAttrDef, CategoryGuide, Product, ProductAttrs, ProductModel } from "../types";

export type SeedProduct = Omit<Product, "updated_at" | "currency" | "enabled" | "store_id"> & {
  store_id?: string;
  currency?: string;
  enabled?: number;
};

export type SeedCategory = { name: string; attrs: CategoryAttrDef[]; guide: CategoryGuide };

function a(value: number | string, unit: string, source: string) {
  return { value, unit, source };
}

/* =========================================================================
 * 太阳镜样店（store-sun）—— 26 款，8 种款式
 * ========================================================================= */

export const SUN_CATEGORY: SeedCategory = {
  name: "太阳镜",
  attrs: [
    { name: "镜框宽度", unit: "mm", type: "number", required: true, compare: true, priority: 1 },
    { name: "镜片宽度", unit: "mm", type: "number", required: true, compare: true, priority: 2 },
    { name: "鼻梁宽度", unit: "mm", type: "number", required: false, compare: true, priority: 3 },
    { name: "镜腿长度", unit: "mm", type: "number", required: false, compare: true, priority: 4 },
    { name: "镜框高度", unit: "mm", type: "number", required: false, compare: true, priority: 5 },
    { name: "重量", unit: "g", type: "number", required: true, compare: true, priority: 6 },
    { name: "防护等级", unit: "", type: "text", required: true, compare: false, priority: 7 },
    { name: "透光率", unit: "", type: "text", required: false, compare: false, priority: 8 },
    { name: "镜片材质", unit: "", type: "text", required: false, compare: true, priority: 9 },
    { name: "镜框材质", unit: "", type: "text", required: false, compare: false, priority: 10 },
    { name: "偏光", unit: "", type: "text", required: false, compare: false, priority: 11 },
    { name: "适用脸型", unit: "", type: "text", required: false, compare: false, priority: 12 },
    { name: "颜色", unit: "", type: "text", required: false, compare: false, priority: 13 },
  ],
  guide: {
    usageOptions: ["日常通勤", "驾驶", "旅行拍照", "户外运动"],
    preferenceOptions: ["百搭", "轻便", "酷感", "复古", "温柔", "显脸小", "个性", "运动"],
  },
};

type SunRow = {
  id: string;
  name: string;
  price: number;
  style: string;
  image: string;
  shape: ProductModel["shape"];
  frameHex: string;
  lensHex: string;
  lensOpacity: number;
  frameMat: "acetate" | "metal" | "tr90";
  frameMatName: string;
  lensMat: string;
  polar: "是" | "否";
  transmittance: string;
  colorName: string;
  face: string;
  tags: string[];
  fw: number | null; // 镜框宽度（Nimo 49 故意缺失）
  lw: number;
  bridge: number;
  temple: number;
  height: number;
  weight: number;
  desc: string;
  highlights: string[];
};

const SUN_ROWS: SunRow[] = [
  {
    id: "sq-obsidian", name: "Nimo 49 · 曜石黑", price: 399, style: "方框", image: "sq-obsidian.png",
    shape: "square", frameHex: "#14161a", lensHex: "#2f3a2c", lensOpacity: 0.84, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "12%", colorName: "曜石黑", face: "方脸、圆脸、鹅蛋脸",
    tags: ["百搭", "通勤", "酷感", "轻便"], fw: null, lw: 52, bridge: 19, temple: 145, height: 46, weight: 32,
    desc: "Nimo 49 是整个系列里最百搭的方框款：略宽的镜圈能柔和圆脸和鹅蛋脸的线条，哑光曜石黑不挑肤色，通勤和周末都能戴。",
    highlights: ["经典方框，修饰圆脸与鹅蛋脸", "醋酸纤维板材，哑光曜石黑", "尼龙镜片，UV400 防护", "整镜约 32g，久戴不压鼻"],
  },
  {
    id: "sq-tortoise", name: "复古玳瑁方框", price: 429, style: "方框", image: "sq-tortoise.png",
    shape: "square", frameHex: "#7a4a2a", lensHex: "#5a3b22", lensOpacity: 0.86, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "12%", colorName: "琥珀玳瑁", face: "方脸、圆脸",
    tags: ["复古", "个性", "通勤"], fw: 142, lw: 50, bridge: 20, temple: 145, height: 45, weight: 30,
    desc: "手工拼色的琥珀玳瑁纹理，每一副的纹路都略有不同。偏方的轮廓适合方脸与圆脸，搭配茶色镜片，复古但不老气。",
    highlights: ["手工玳瑁拼色纹理，每副独一无二", "茶色尼龙镜片，视物自然", "加宽镜腿，贴合更稳", "UV400 全波段防护"],
  },
  {
    id: "aviator-silver", name: "银翼飞行员", price: 459, style: "飞行员", image: "aviator-silver.png",
    shape: "aviator", frameHex: "#b9c0c9", lensHex: "#6f7a82", lensOpacity: 0.8, frameMat: "metal", frameMatName: "合金金属",
    lensMat: "偏光尼龙", polar: "是", transmittance: "11%", colorName: "亮银色", face: "鹅蛋脸、方脸、长脸",
    tags: ["酷感", "个性", "驾驶"], fw: 140, lw: 58, bridge: 14, temple: 140, height: 50, weight: 28,
    desc: "经典水滴形飞行员框，亮银色金属细框配灰色偏光镜片。开车时能有效过滤路面眩光，是长途驾驶的稳妥选择。",
    highlights: ["偏光镜片，有效过滤眩光", "亮银色合金细框，轻至 28g", "双梁设计，经典飞行员造型", "适合驾驶与户外出行"],
  },
  {
    id: "round-gold", name: "金丝圆框", price: 359, style: "圆框", image: "round-gold.png",
    shape: "round", frameHex: "#c9a15a", lensHex: "#5f6f52", lensOpacity: 0.82, frameMat: "metal", frameMatName: "合金金属",
    lensMat: "尼龙", polar: "否", transmittance: "13%", colorName: "浅金色", face: "鹅蛋脸、心形脸、方脸",
    tags: ["复古", "显脸小", "百搭"], fw: 136, lw: 49, bridge: 21, temple: 142, height: 44, weight: 22,
    desc: "细金丝圆框是显脸小的常青款：圆润的镜圈能中和棱角分明的脸型，橄榄绿镜片带一点复古文艺感。",
    highlights: ["细金丝金属框，整镜约 22g", "橄榄绿镜片，复古文艺", "圆框修饰棱角脸型", "可调节鼻托，佩戴更舒适"],
  },
  {
    id: "sq-cream", name: "奶油方框", price: 379, style: "方框", image: "sq-cream.png",
    shape: "square", frameHex: "#e3d4ba", lensHex: "#7a5a3a", lensOpacity: 0.86, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "12%", colorName: "奶油白", face: "圆脸、鹅蛋脸",
    tags: ["百搭", "温柔", "显脸小"], fw: 140, lw: 50, bridge: 19, temple: 143, height: 45, weight: 31,
    desc: "奶油白素色板材配茶色渐变镜片，气质干净温柔。略带厚度的方框能撑起面部轮廓，是春夏穿搭的好搭子。",
    highlights: ["奶油白板材，干净温柔", "茶色渐变镜片，UV400 防护", "微厚方框，修饰面部轮廓", "配镜盒与超细纤维布"],
  },
  {
    id: "sq-browline", name: "眉线黑框", price: 419, style: "方框", image: "sq-browline.png",
    shape: "browline", frameHex: "#1e2126", lensHex: "#3a4038", lensOpacity: 0.84, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "11%", colorName: "墨黑", face: "方脸、长脸",
    tags: ["通勤", "复古", "酷感"], fw: 143, lw: 51, bridge: 18, temple: 145, height: 46, weight: 33,
    desc: "眉线式眉梁加粗的复古框型，上缘线条利落，让眉眼更有精神。适合搭配衬衫或外套的通勤造型。",
    highlights: ["加粗眉梁，复古眉线造型", "墨黑板材，线条利落", "适合方脸与长脸", "防滑镜腿，久戴不易下滑"],
  },
  {
    id: "sq-olive", name: "橄榄绿方框", price: 349, style: "方框", image: "sq-olive.png",
    shape: "square", frameHex: "#6b7a4a", lensHex: "#5f6f52", lensOpacity: 0.82, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "13%", colorName: "橄榄绿", face: "方脸、圆脸",
    tags: ["百搭", "轻便", "个性"], fw: 141, lw: 50, bridge: 19, temple: 144, height: 44, weight: 29,
    desc: "低调的橄榄绿色板材，比黑色更有个性，又比亮色更好搭。偏薄的方框设计佩戴轻便，适合日常通勤。",
    highlights: ["橄榄绿板材，低调有个性", "整镜约 29g，佩戴轻便", "UV400 尼龙镜片", "百搭方框，不挑穿搭"],
  },
  {
    id: "sq-sand", name: "沙色透明方框", price: 369, style: "方框", image: "sq-sand.png",
    shape: "square", frameHex: "#cbb08a", lensHex: "#8a6a4a", lensOpacity: 0.8, frameMat: "tr90", frameMatName: "TR90 记忆材质",
    lensMat: "尼龙", polar: "否", transmittance: "14%", colorName: "沙色透明", face: "圆脸、鹅蛋脸",
    tags: ["温柔", "百搭", "轻便"], fw: 139, lw: 50, bridge: 20, temple: 143, height: 44, weight: 27,
    desc: "半透明沙色 TR90 镜框，轻盈有弹性，长时间佩戴也不易夹头。暖茶色镜片让整体更柔和，适合春夏。",
    highlights: ["TR90 记忆材质，轻至 27g", "半透明沙色，柔和百搭", "暖茶色镜片，不挑肤色", "弹力镜腿，不夹头"],
  },
  {
    id: "cat-tortoise", name: "玳瑁猫眼", price: 409, style: "猫眼", image: "cat-tortoise.png",
    shape: "cateye", frameHex: "#8a5a34", lensHex: "#6b4a2f", lensOpacity: 0.86, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "12%", colorName: "琥珀玳瑁", face: "圆脸、方脸、心形脸",
    tags: ["个性", "复古", "显脸小"], fw: 138, lw: 52, bridge: 17, temple: 142, height: 45, weight: 30,
    desc: "微微上挑的猫眼框型能提拉面部线条，玳瑁配色把复古感拉满。圆脸和方脸戴上都很出彩。",
    highlights: ["上挑猫眼，提拉面部轮廓", "玳瑁板材，复古有个性", "茶色镜片，透光柔和", "UV400 防护"],
  },
  {
    id: "round-tortoise", name: "玳瑁圆框", price: 389, style: "圆框", image: "round-tortoise.png",
    shape: "round", frameHex: "#a9825a", lensHex: "#6b4a2f", lensOpacity: 0.82, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "13%", colorName: "浅玳瑁", face: "鹅蛋脸、心形脸",
    tags: ["复古", "温柔", "个性"], fw: 137, lw: 48, bridge: 21, temple: 142, height: 43, weight: 26,
    desc: "浅玳瑁色的圆框比黑色圆框更柔和，搭配茶色镜片文艺又显气质。镜框略窄，适合小脸与鹅蛋脸。",
    highlights: ["浅玳瑁圆框，文艺柔和", "茶色镜片，复古百搭", "整镜约 26g，轻盈舒适", "适合鹅蛋脸与心形脸"],
  },
  {
    id: "aviator-silver2", name: "经典飞行员", price: 469, style: "飞行员", image: "aviator-silver2.png",
    shape: "aviator", frameHex: "#8f98a3", lensHex: "#5b6670", lensOpacity: 0.8, frameMat: "metal", frameMatName: "合金金属",
    lensMat: "偏光尼龙", polar: "是", transmittance: "11%", colorName: "枪灰银", face: "方脸、长脸、鹅蛋脸",
    tags: ["驾驶", "酷感", "通勤"], fw: 141, lw: 60, bridge: 14, temple: 142, height: 52, weight: 29,
    desc: "大尺寸经典飞行员款，枪灰色金属框更有质感。偏光镜片能过滤路面与水面反光，开车、旅行都合适。",
    highlights: ["大镜片飞行员造型，修饰长脸", "偏光镜片，过滤眩光", "枪灰色金属框，硬朗有质感", "可调节鼻托，贴合不同鼻梁"],
  },
  {
    id: "round-black", name: "黑框圆片", price: 339, style: "圆框", image: "round-black.png",
    shape: "round", frameHex: "#1b1e22", lensHex: "#30343a", lensOpacity: 0.86, frameMat: "tr90", frameMatName: "TR90 记忆材质",
    lensMat: "尼龙", polar: "否", transmittance: "13%", colorName: "哑光黑", face: "鹅蛋脸、心形脸、圆脸",
    tags: ["百搭", "显脸小", "酷感"], fw: 135, lw: 47, bridge: 21, temple: 140, height: 42, weight: 24,
    desc: "百搭的黑框圆片，TR90 材质轻到只有 24g。小巧的镜圈适合小脸，日常通勤随便戴都不出错。",
    highlights: ["黑框圆片，百搭显脸小", "TR90 材质，整镜约 24g", "小巧镜圈，适合小脸", "UV400 防护"],
  },
  {
    id: "sq-black-classic", name: "经典黑方框", price: 329, style: "方框", image: "sq-black-classic.png",
    shape: "square", frameHex: "#111317", lensHex: "#2f342f", lensOpacity: 0.85, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "12%", colorName: "经典黑", face: "方脸、圆脸、鹅蛋脸",
    tags: ["百搭", "通勤", "轻便"], fw: 144, lw: 52, bridge: 19, temple: 146, height: 46, weight: 30,
    desc: "不会出错的基础款黑方框：镜框略宽，戴上有存在感又能显脸小，通勤、出差、旅行一副搞定。",
    highlights: ["基础款黑方框，百搭显脸小", "加宽镜框 144mm，大方耐看", "醋酸纤维板材，质感扎实", "整镜约 30g"],
  },
  {
    id: "cat-black", name: "黑色浅猫眼", price: 299, style: "猫眼", image: "cat-black.png",
    shape: "cateye", frameHex: "#17191d", lensHex: "#34383e", lensOpacity: 0.85, frameMat: "tr90", frameMatName: "TR90 记忆材质",
    lensMat: "尼龙", polar: "否", transmittance: "13%", colorName: "亮黑", face: "圆脸、心形脸",
    tags: ["酷感", "显脸小", "轻便"], fw: 138, lw: 51, bridge: 18, temple: 142, height: 44, weight: 25,
    desc: "浅猫眼造型的入门款，上挑幅度更克制，日常戴也不夸张。TR90 材质轻便耐造，预算有限时的好选择。",
    highlights: ["浅猫眼设计，日常不夸张", "TR90 材质，整镜约 25g", "显脸小，适合圆脸", "百元档高性价比"],
  },
  {
    id: "oval-tortoise", name: "复古椭圆框", price: 379, style: "椭圆", image: "oval-tortoise.svg",
    shape: "oval", frameHex: "#6e4426", lensHex: "#5a3b22", lensOpacity: 0.85, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "13%", colorName: "深玳瑁", face: "鹅蛋脸、方脸",
    tags: ["复古", "个性", "轻便"], fw: 136, lw: 54, bridge: 18, temple: 143, height: 38, weight: 24,
    desc: "窄长椭圆框自带九十年代复古滤镜，深玳瑁配色百看不腻。镜框高度偏低，适合中庭偏短的脸型。",
    highlights: ["复古窄椭圆框型", "深玳瑁板材，复古耐看", "整镜约 24g，几乎无存在感", "适合鹅蛋脸与方脸"],
  },
  {
    id: "geo-gold", name: "多边形金丝框", price: 389, style: "多边形", image: "geo-gold.svg",
    shape: "geometric", frameHex: "#c9a15a", lensHex: "#6b6f5a", lensOpacity: 0.82, frameMat: "metal", frameMatName: "合金金属",
    lensMat: "尼龙", polar: "否", transmittance: "12%", colorName: "浅金", face: "圆脸、方脸、心形脸",
    tags: ["个性", "显脸小", "百搭"], fw: 139, lw: 53, bridge: 18, temple: 145, height: 44, weight: 21,
    desc: "不规则多边形金丝框，比圆框多一分设计感、比方框更柔和。浅金细框配灰绿色镜片，显脸小又提气质。",
    highlights: ["不规则多边形，设计感强", "金丝金属细框，整镜约 21g", "灰绿镜片，UV400 防护", "显脸小，适合多种脸型"],
  },
  {
    id: "cateye-cream", name: "奶油猫眼", price: 369, style: "猫眼", image: "cateye-cream.svg",
    shape: "cateye", frameHex: "#e6d8bf", lensHex: "#7a5a3a", lensOpacity: 0.84, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "13%", colorName: "奶油色", face: "圆脸、心形脸",
    tags: ["温柔", "显脸小", "百搭"], fw: 137, lw: 52, bridge: 17, temple: 142, height: 44, weight: 27,
    desc: "奶油色猫眼把复古和温柔平衡得刚刚好，茶色镜片透光柔和。上挑的框角能拉长脸部线条，圆脸很友好。",
    highlights: ["奶油色板材，温柔不挑肤色", "猫眼上挑，提拉脸部线条", "茶色镜片，透光柔和", "适合圆脸与心形脸"],
  },
  {
    id: "brow-metal", name: "金属眉线半框", price: 399, style: "方框", image: "brow-metal.svg",
    shape: "browline", frameHex: "#23272e", lensHex: "#44524a", lensOpacity: 0.84, frameMat: "metal", frameMatName: "合金金属",
    lensMat: "尼龙", polar: "否", transmittance: "12%", colorName: "曜石黑", face: "方脸、长脸",
    tags: ["通勤", "酷感", "轻便"], fw: 142, lw: 52, bridge: 18, temple: 144, height: 45, weight: 23,
    desc: "金属下缘配加粗眉梁的半框设计，比全框更轻盈，也更显利落。通勤戴精神，周末戴也够酷。",
    highlights: ["眉线半框设计，轻盈利落", "金属细边，整镜约 23g", "墨绿灰镜片，低调有质感", "适合方脸与长脸"],
  },
  {
    id: "wrap-sport", name: "运动包覆骑行镜", price: 329, style: "运动", image: "wrap-sport.svg",
    shape: "wrap", frameHex: "#2b3644", lensHex: "#4f7fb0", lensOpacity: 0.8, frameMat: "tr90", frameMatName: "TR90 记忆材质",
    lensMat: "偏光尼龙", polar: "是", transmittance: "10%", colorName: "深海蓝", face: "圆脸、鹅蛋脸、方脸",
    tags: ["运动", "驾驶", "酷感", "轻便"], fw: 148, lw: 64, bridge: 13, temple: 128, height: 48, weight: 26,
    desc: "一体式包覆镜片贴合面部，骑行、跑步时不容易被风灌进眼睛。偏光蓝膜镜片视野清晰，是户外运动专用款。",
    highlights: ["一体包覆镜片，防风贴合", "偏光蓝膜，户外视野更清晰", "TR90 材质，整镜约 26g", "防滑镜腿，运动不易脱落"],
  },
  {
    id: "rect-slim", name: "窄长方框", price: 299, style: "方框", image: "rect-slim.svg",
    shape: "rectangle", frameHex: "#1f2328", lensHex: "#4a4a44", lensOpacity: 0.86, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "13%", colorName: "经典黑", face: "鹅蛋脸、圆脸、心形脸",
    tags: ["通勤", "百搭", "轻便"], fw: 138, lw: 50, bridge: 20, temple: 143, height: 36, weight: 22,
    desc: "窄长的细框设计，戴上有一种干净利落的感觉。镜框高度只有 36mm，最适合中庭偏短的鹅蛋脸和圆脸。",
    highlights: ["窄长细框，干净利落", "镜框高度 36mm，显眼型清爽", "整镜约 22g", "百搭通勤款"],
  },
  {
    id: "oversize-demi", name: "大框显脸小墨镜", price: 429, style: "大框", image: "oversize-demi.svg",
    shape: "oversize", frameHex: "#b08253", lensHex: "#6b4a2f", lensOpacity: 0.86, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "12%", colorName: "浅玳瑁", face: "圆脸、方脸",
    tags: ["显脸小", "复古", "旅行", "酷感"], fw: 146, lw: 56, bridge: 18, temple: 145, height: 54, weight: 34,
    desc: "镜框高度 54mm 的大框设计，戴上立刻显脸小，是拍照和度假的热门款。浅玳瑁配色温柔，不会太强势。",
    highlights: ["54mm 大框，显脸小效果明显", "浅玳瑁板材，温柔不强势", "旅行拍照很出片", "UV400 全波段防护"],
  },
  {
    id: "cat-red", name: "酒红猫眼", price: 389, style: "猫眼", image: "cat-red.svg",
    shape: "cateye", frameHex: "#6e2f34", lensHex: "#3e2c2c", lensOpacity: 0.86, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "12%", colorName: "酒红", face: "圆脸、心形脸、鹅蛋脸",
    tags: ["个性", "复古", "显脸小"], fw: 138, lw: 51, bridge: 17, temple: 142, height: 44, weight: 26,
    desc: "少见的酒红色猫眼框，显白又有个性。搭配深茶色镜片，复古味十足，适合想尝试彩色框的人。",
    highlights: ["酒红色板材，显白有个性", "猫眼造型，提拉脸部线条", "深茶色镜片，复古感强", "适合圆脸与心形脸"],
  },
  {
    id: "geo-tortoise", name: "玳瑁多边形", price: 399, style: "多边形", image: "geo-tortoise.svg",
    shape: "geometric", frameHex: "#7a4a2a", lensHex: "#5a3b22", lensOpacity: 0.85, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "13%", colorName: "琥珀玳瑁", face: "圆脸、方脸",
    tags: ["个性", "复古", "显脸小"], fw: 140, lw: 53, bridge: 18, temple: 145, height: 44, weight: 25,
    desc: "多边形镜圈遇上经典玳瑁，复古里多了一点设计感。几何线条能打破圆脸的圆润感，显脸小又不撞款。",
    highlights: ["多边形镜圈，打破圆润感", "玳瑁板材，复古有质感", "整镜约 25g", "适合圆脸与方脸"],
  },
  {
    id: "round-crystal", name: "透明茶色圆框", price: 349, style: "圆框", image: "round-crystal.svg",
    shape: "round", frameHex: "#c8b08a", lensHex: "#8a6a4a", lensOpacity: 0.8, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "14%", colorName: "透明茶", face: "鹅蛋脸、心形脸",
    tags: ["复古", "温柔", "百搭"], fw: 134, lw: 49, bridge: 22, temple: 142, height: 44, weight: 23,
    desc: "透明茶色圆框看起来像一副果冻，轻盈又有夏日感。镜框偏小，适合小脸和鹅蛋脸，搭配浅色衣服很好看。",
    highlights: ["透明茶色板材，夏日感十足", "小圆框，适合小脸", "整镜约 23g", "温柔百搭"],
  },
  {
    id: "aviator-gold", name: "金色双梁飞行员", price: 499, style: "飞行员", image: "aviator-gold.svg",
    shape: "aviator", frameHex: "#c9a15a", lensHex: "#5f6f5f", lensOpacity: 0.8, frameMat: "metal", frameMatName: "合金金属",
    lensMat: "偏光尼龙", polar: "是", transmittance: "10%", colorName: "金色", face: "方脸、长脸",
    tags: ["驾驶", "个性", "酷感"], fw: 142, lw: 59, bridge: 14, temple: 143, height: 51, weight: 26,
    desc: "金色双梁飞行员，镜片带墨绿偏光，是系列里最有态度的一款。金属质感强，开车或出街都很抢眼。",
    highlights: ["金色双梁，经典飞行员", "偏光墨绿镜片，过滤眩光", "金属细框，整镜约 26g", "适合方脸与长脸"],
  },
  {
    id: "oval-black", name: "黑色椭圆框", price: 279, style: "椭圆", image: "oval-black.svg",
    shape: "oval", frameHex: "#1f2328", lensHex: "#30343a", lensOpacity: 0.86, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "13%", colorName: "哑光黑", face: "鹅蛋脸、心形脸",
    tags: ["复古", "百搭", "轻便"], fw: 135, lw: 52, bridge: 19, temple: 141, height: 37, weight: 22,
    desc: "黑色窄椭圆框，线条干净、价格友好，是入门复古款的稳妥选择。偏窄的框高让眼睛部分更清爽。",
    highlights: ["黑色窄椭圆，干净利落", "整镜约 22g，轻便好戴", "衣橱里的百搭基础款", "价格友好，入门复古首选"],
  },
  /* —— 第三版补齐：8 个款式每款至少 5 个型号 —— */
  {
    id: "round-amber", name: "琥珀茶圆框", price: 329, style: "圆框", image: "round-amber.svg",
    shape: "round", frameHex: "#8a5a34", lensHex: "#5a3b22", lensOpacity: 0.84, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "13%", colorName: "琥珀茶", face: "鹅蛋脸、心形脸、圆脸",
    tags: ["复古", "温柔", "百搭"], fw: 136, lw: 48, bridge: 21, temple: 141, height: 43, weight: 25,
    desc: "琥珀茶色圆框比纯黑更柔和，茶色镜片带一点暖调，戴上有文艺片的感觉。中等偏小的镜圈不压脸，适合鹅蛋脸和圆脸。",
    highlights: ["琥珀茶板材，柔和显气质", "小巧圆框，修饰圆脸", "茶色镜片，透光柔和", "整镜约 25g"],
  },
  {
    id: "aviator-black", name: "黑框飞行员", price: 439, style: "飞行员", image: "aviator-black.svg",
    shape: "aviator", frameHex: "#1c1f24", lensHex: "#3b4046", lensOpacity: 0.82, frameMat: "metal", frameMatName: "合金金属",
    lensMat: "尼龙", polar: "否", transmittance: "12%", colorName: "哑光黑", face: "方脸、长脸、鹅蛋脸",
    tags: ["酷感", "驾驶", "通勤"], fw: 141, lw: 58, bridge: 14, temple: 141, height: 50, weight: 27,
    desc: "哑光黑金属飞行员，比亮银更低调好搭。水滴形镜片能平衡方脸和长脸的线条，通勤和开车戴都很利落。",
    highlights: ["哑光黑金属细框，低调百搭", "经典水滴形飞行员镜片", "整镜约 27g，鼻托可调", "UV400 防护"],
  },
  {
    id: "aviator-rose", name: "玫瑰金飞行员", price: 479, style: "飞行员", image: "aviator-rose.svg",
    shape: "aviator", frameHex: "#c98f7a", lensHex: "#7a5a52", lensOpacity: 0.8, frameMat: "metal", frameMatName: "合金金属",
    lensMat: "尼龙", polar: "否", transmittance: "11%", colorName: "玫瑰金", face: "鹅蛋脸、方脸",
    tags: ["个性", "驾驶", "显脸小"], fw: 139, lw: 57, bridge: 15, temple: 140, height: 49, weight: 25,
    desc: "玫瑰金细框配茶粉渐变镜片，是飞行员款里最温柔的一副。镜片偏大，能修饰颧骨线条，戴上有种松弛的复古感。",
    highlights: ["玫瑰金金属框，显白提气色", "茶粉渐变镜片，柔和有层次", "大镜片修饰颧骨", "整镜约 25g"],
  },
  {
    id: "cateye-leopard", name: "豹纹猫眼", price: 419, style: "猫眼", image: "cateye-leopard.svg",
    shape: "cateye", frameHex: "#b07a3a", lensHex: "#5a3b22", lensOpacity: 0.86, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "12%", colorName: "豹纹", face: "圆脸、心形脸",
    tags: ["个性", "复古", "显脸小"], fw: 139, lw: 52, bridge: 17, temple: 142, height: 45, weight: 28,
    desc: "豹纹纹理的猫眼框，个性拉满但不会过分夸张。上挑的框角能提拉面部线条，是圆脸女生很出彩的选择。",
    highlights: ["豹纹板材，个性不撞款", "上挑猫眼，提拉脸部线条", "茶色镜片，复古感强", "UV400 全波段防护"],
  },
  {
    id: "oval-gold", name: "金属细框椭圆", price: 369, style: "椭圆", image: "oval-gold.svg",
    shape: "oval", frameHex: "#c9a15a", lensHex: "#5f6f52", lensOpacity: 0.82, frameMat: "metal", frameMatName: "合金金属",
    lensMat: "尼龙", polar: "否", transmittance: "13%", colorName: "浅金", face: "鹅蛋脸、方脸",
    tags: ["复古", "轻便", "显脸小"], fw: 138, lw: 54, bridge: 18, temple: 144, height: 39, weight: 19,
    desc: "金丝细框椭圆是整店最轻的一款，只有 19g。复古窄椭圆配橄榄绿镜片，戴上有九十年代电影里的书卷气。",
    highlights: ["金丝金属细框，整镜约 19g", "复古窄椭圆，修饰中庭", "橄榄绿镜片，文艺耐看", "可调节鼻托，贴合更稳"],
  },
  {
    id: "oval-cream", name: "奶油透明椭圆", price: 339, style: "椭圆", image: "oval-cream.svg",
    shape: "oval", frameHex: "#e6d8bf", lensHex: "#8a6a4a", lensOpacity: 0.8, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "14%", colorName: "奶油透明", face: "鹅蛋脸、圆脸",
    tags: ["温柔", "百搭", "轻便"], fw: 134, lw: 52, bridge: 19, temple: 141, height: 37, weight: 21,
    desc: "半透明奶油色椭圆框，像一块浅色果冻，春夏戴很清爽。暖茶色镜片不挑肤色，配浅色衣服尤其好看。",
    highlights: ["奶油透明板材，清爽百搭", "窄椭圆造型，轻巧显眼型", "暖茶色镜片，不挑肤色", "整镜约 21g"],
  },
  {
    id: "oval-tiger", name: "虎纹椭圆框", price: 399, style: "椭圆", image: "oval-tiger.svg",
    shape: "oval", frameHex: "#9a5f2a", lensHex: "#4a3a2a", lensOpacity: 0.86, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "12%", colorName: "虎纹棕", face: "方脸、鹅蛋脸",
    tags: ["个性", "复古", "显脸小"], fw: 137, lw: 53, bridge: 18, temple: 142, height: 38, weight: 24,
    desc: "虎纹棕色的椭圆框，比玳瑁纹理更粗犷一点，适合想戴出个性的人。框高偏窄，方脸戴能柔化下颌线条。",
    highlights: ["虎纹板材，个性鲜明", "窄椭圆设计，柔和面部棱角", "深茶镜片，透光低调", "整镜约 24g"],
  },
  {
    id: "geo-silver", name: "银色多边形", price: 409, style: "多边形", image: "geo-silver.svg",
    shape: "geometric", frameHex: "#b9c0c9", lensHex: "#6f7a82", lensOpacity: 0.8, frameMat: "metal", frameMatName: "合金金属",
    lensMat: "尼龙", polar: "否", transmittance: "12%", colorName: "亮银", face: "圆脸、方脸",
    tags: ["酷感", "个性", "通勤"], fw: 140, lw: 53, bridge: 18, temple: 145, height: 44, weight: 22,
    desc: "亮银色金属多边形框，几何线条感很强，配灰色镜片干净利落。适合通勤，也能压住比较尖锐的五官线条。",
    highlights: ["亮银金属框，线条利落", "多边形镜圈，设计感强", "灰色镜片，视物自然", "整镜约 22g"],
  },
  {
    id: "geo-black", name: "黑色多边形", price: 369, style: "多边形", image: "geo-black.svg",
    shape: "geometric", frameHex: "#1c1f24", lensHex: "#3a3f44", lensOpacity: 0.86, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "13%", colorName: "哑光黑", face: "圆脸、心形脸",
    tags: ["百搭", "个性", "显脸小"], fw: 139, lw: 52, bridge: 18, temple: 144, height: 43, weight: 24,
    desc: "黑色板材做成不规则多边形，比圆框多一分设计感，比传统方框更显脸小。日常戴不突兀，拍照很出片。",
    highlights: ["黑色多边形，百搭显脸小", "几何线条，打破圆脸感", "板材镜框，质感扎实", "整镜约 24g"],
  },
  {
    id: "geo-cream", name: "奶油多边形", price: 379, style: "多边形", image: "geo-cream.svg",
    shape: "geometric", frameHex: "#e6d8bf", lensHex: "#7a5a3a", lensOpacity: 0.84, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "13%", colorName: "奶油色", face: "圆脸、鹅蛋脸",
    tags: ["温柔", "显脸小", "百搭"], fw: 138, lw: 52, bridge: 18, temple: 143, height: 43, weight: 25,
    desc: "奶油色素面多边形，线条利落但颜色温柔，配茶色镜片很有夏天的感觉。适合想尝试几何框又不想太酷的女生。",
    highlights: ["奶油色板材，温柔不挑肤色", "多边形镜圈，显脸小", "茶色镜片，透光柔和", "整镜约 25g"],
  },
  {
    id: "wrap-white", name: "白框蓝膜骑行镜", price: 359, style: "运动", image: "wrap-white.svg",
    shape: "wrap", frameHex: "#e9edf2", lensHex: "#5b86b0", lensOpacity: 0.78, frameMat: "tr90", frameMatName: "TR90 记忆材质",
    lensMat: "偏光尼龙", polar: "是", transmittance: "10%", colorName: "珍珠白", face: "圆脸、鹅蛋脸",
    tags: ["运动", "酷感", "轻便"], fw: 146, lw: 63, bridge: 13, temple: 128, height: 48, weight: 25,
    desc: "珍珠白包覆镜框配冰蓝镀膜镜片，是夏天骑行和跑步的热门配色。一体式镜片防风贴合，出汗也不易滑落。",
    highlights: ["珍珠白 TR90 镜框，清爽夏日感", "蓝膜偏光镜片，户外视野清晰", "一体包覆，防风贴合", "整镜约 25g"],
  },
  {
    id: "wrap-black", name: "黑框灰片运动镜", price: 299, style: "运动", image: "wrap-black.svg",
    shape: "wrap", frameHex: "#1c1f24", lensHex: "#4a4f55", lensOpacity: 0.82, frameMat: "tr90", frameMatName: "TR90 记忆材质",
    lensMat: "尼龙", polar: "否", transmittance: "12%", colorName: "哑光黑", face: "圆脸、方脸、鹅蛋脸",
    tags: ["运动", "驾驶", "轻便"], fw: 148, lw: 64, bridge: 13, temple: 128, height: 48, weight: 26,
    desc: "哑光黑包覆运动镜，灰片透光适中，白天骑行、跑步、开车都合适。TR90 材质耐折不易断，随手放包里也不怕压。",
    highlights: ["哑光黑包覆框，百搭耐看", "灰片透光 12%，白天通用", "TR90 耐折材质", "价格友好的入门运动款"],
  },
  {
    id: "wrap-red", name: "红框炫彩运动镜", price: 349, style: "运动", image: "wrap-red.svg",
    shape: "wrap", frameHex: "#8a3a34", lensHex: "#b0563a", lensOpacity: 0.8, frameMat: "tr90", frameMatName: "TR90 记忆材质",
    lensMat: "偏光尼龙", polar: "是", transmittance: "10%", colorName: "竞速红", face: "圆脸、方脸",
    tags: ["运动", "个性", "酷感"], fw: 149, lw: 65, bridge: 13, temple: 129, height: 49, weight: 27,
    desc: "竞速红镜框配炫彩橙红镜片，是跑马和骑行赛场上很抢眼的配色。偏光镜片过滤强光，长时间户外也不刺眼。",
    highlights: ["竞速红 TR90 镜框，运动感强", "橙红炫彩偏光镜片", "加宽镜腿，防滑不掉", "整镜约 27g"],
  },
  {
    id: "wrap-green", name: "绿框偏光运动镜", price: 339, style: "运动", image: "wrap-green.svg",
    shape: "wrap", frameHex: "#4a6b4a", lensHex: "#5a8a5a", lensOpacity: 0.8, frameMat: "tr90", frameMatName: "TR90 记忆材质",
    lensMat: "偏光尼龙", polar: "是", transmittance: "10%", colorName: "森林绿", face: "圆脸、鹅蛋脸、方脸",
    tags: ["运动", "驾驶", "轻便"], fw: 147, lw: 63, bridge: 13, temple: 128, height: 48, weight: 26,
    desc: "森林绿包覆镜框配绿色偏光镜片，适合徒步、钓鱼和骑行。偏光能削弱水面和路面反光，户外视野更舒服。",
    highlights: ["森林绿镜框，户外色系", "绿色偏光镜片，削弱反光", "一体包覆镜片，防风防晒", "整镜约 26g"],
  },
  {
    id: "over-tortoise", name: "玳瑁大框墨镜", price: 459, style: "大框", image: "over-tortoise.svg",
    shape: "oversize", frameHex: "#7a4a2a", lensHex: "#5a3b22", lensOpacity: 0.86, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "12%", colorName: "琥珀玳瑁", face: "圆脸、方脸",
    tags: ["显脸小", "复古", "个性", "旅行"], fw: 147, lw: 57, bridge: 18, temple: 146, height: 55, weight: 35,
    desc: "55mm 镜框高度的玳瑁大框，戴上立刻显脸小，是度假拍照的人气款。玳瑁纹路每副都不一样，复古又有质感。",
    highlights: ["55mm 大框，显脸小效果明显", "琥珀玳瑁板材，复古有质感", "适合圆脸与方脸", "UV400 全波段防护"],
  },
  {
    id: "over-black", name: "黑色大框墨镜", price: 399, style: "大框", image: "over-black.svg",
    shape: "oversize", frameHex: "#1c1f24", lensHex: "#2f343a", lensOpacity: 0.86, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "12%", colorName: "哑光黑", face: "圆脸、方脸",
    tags: ["显脸小", "百搭", "酷感"], fw: 146, lw: 56, bridge: 18, temple: 145, height: 54, weight: 33,
    desc: "全黑大框是最不会出错的显脸小款：镜框够大、线条够利落，素颜出门也能戴。配深灰镜片，遮光效果好。",
    highlights: ["全黑大框，素颜也能戴", "54mm 镜框高度，修饰脸型", "深灰镜片，遮光充足", "整镜约 33g"],
  },
  {
    id: "over-cream", name: "奶油大框墨镜", price: 419, style: "大框", image: "over-cream.svg",
    shape: "oversize", frameHex: "#e6d8bf", lensHex: "#8a6a4a", lensOpacity: 0.84, frameMat: "acetate", frameMatName: "醋酸纤维",
    lensMat: "尼龙", polar: "否", transmittance: "12%", colorName: "奶油色", face: "圆脸、方脸",
    tags: ["显脸小", "温柔", "旅行", "百搭"], fw: 147, lw: 57, bridge: 18, temple: 146, height: 55, weight: 34,
    desc: "奶油色大框把显脸小和温柔感结合在一起，茶色渐变镜片很适合旅行拍照。比黑色更轻盈，夏天戴也不闷。",
    highlights: ["奶油色大框，显脸小又温柔", "茶色渐变镜片，拍照好看", "55mm 大框，修饰圆脸与方脸", "整镜约 34g"],
  },
  {
    id: "over-crystal", name: "透明灰大框墨镜", price: 369, style: "大框", image: "over-crystal.svg",
    shape: "oversize", frameHex: "#bfc6cf", lensHex: "#6f7a82", lensOpacity: 0.78, frameMat: "tr90", frameMatName: "TR90 记忆材质",
    lensMat: "尼龙", polar: "否", transmittance: "13%", colorName: "透明灰", face: "圆脸、鹅蛋脸",
    tags: ["显脸小", "百搭", "轻便"], fw: 145, lw: 55, bridge: 19, temple: 144, height: 52, weight: 29,
    desc: "半透明灰色 TR90 大框，比黑色轻不少，只有 29g。灰色镜片透光柔和，日常通勤戴既显脸小又不夸张。",
    highlights: ["透明灰 TR90 镜框，轻盈 29g", "52mm 大框，显脸小", "灰色镜片，日常百搭", "弹力镜腿，不夹头"],
  },
];

export const SUN_PRODUCTS: SeedProduct[] = SUN_ROWS.map((r) => {
  const attrs: ProductAttrs = {};
  if (r.fw !== null) attrs["镜框宽度"] = a(r.fw, "mm", "镜框尺码表");
  attrs["镜片宽度"] = a(r.lw, "mm", "镜框尺码表");
  attrs["鼻梁宽度"] = a(r.bridge, "mm", "镜框尺码表");
  attrs["镜腿长度"] = a(r.temple, "mm", "镜框尺码表");
  attrs["镜框高度"] = a(r.height, "mm", "镜框尺码表");
  attrs["重量"] = a(r.weight, "g", "商家质检单");
  attrs["防护等级"] = a("UV400", "", "检测报告");
  attrs["透光率"] = a(r.transmittance, "", "检测报告");
  attrs["镜片材质"] = a(r.lensMat, "", "商品详情页");
  attrs["镜框材质"] = a(r.frameMatName, "", "商品详情页");
  attrs["偏光"] = a(r.polar, "", "检测报告");
  attrs["适用脸型"] = a(r.face, "", "配镜师建议");
  attrs["颜色"] = a(r.colorName, "", "商品详情页");
  const model: ProductModel = {
    kind: "sunglasses",
    shape: r.shape,
    frameColor: r.frameHex,
    lensColor: r.lensHex,
    lensOpacity: r.lensOpacity,
    frameMaterial: r.frameMat,
    size: { lensWidth: r.lw, bridge: r.bridge, frameWidth: r.fw ?? undefined },
  };
  return {
    id: r.id,
    name: r.name,
    category: "太阳镜",
    price_cents: r.price * 100,
    stock_status: "in_stock",
    image: `/products/${r.image}`,
    style: r.style,
    spec_label: "均码",
    tags: r.tags,
    attrs,
    source: "商品详情页",
    description: r.desc,
    highlights: r.highlights,
    model,
  };
});

/* =========================================================================
 * 演示店铺（store-bag）—— 日常好物集合店：7 个品类、18 款商品
 * ========================================================================= */

export const BAG_CATEGORY: SeedCategory = {
  name: "背包",
  attrs: [
    { name: "最大电脑尺寸", unit: "英寸", type: "number", required: true, compare: true, priority: 1 },
    { name: "容量", unit: "L", type: "number", required: true, compare: true, priority: 2 },
    { name: "重量", unit: "g", type: "number", required: true, compare: true, priority: 3 },
    { name: "内胆尺寸", unit: "cm", type: "text", required: false, compare: false, priority: 4 },
    { name: "材质", unit: "", type: "text", required: false, compare: true, priority: 5 },
    { name: "颜色", unit: "", type: "text", required: false, compare: false, priority: 6 },
  ],
  guide: {
    usageOptions: ["装 14 英寸电脑", "装 15.6 英寸电脑", "装 16 英寸电脑", "日常通勤", "短途旅行"],
    preferenceOptions: ["通勤", "轻便", "大容量", "防泼水", "学生", "商务"],
    usageRules: {
      "装 14 英寸电脑": { attr: "最大电脑尺寸", value: 14, unit: "英寸" },
      "装 15.6 英寸电脑": { attr: "最大电脑尺寸", value: 15.6, unit: "英寸" },
      "装 16 英寸电脑": { attr: "最大电脑尺寸", value: 16, unit: "英寸" },
    },
  },
};

export const HEADPHONE_CATEGORY: SeedCategory = {
  name: "耳机",
  attrs: [
    { name: "降噪深度", unit: "dB", type: "number", required: true, compare: true, priority: 1 },
    { name: "续航", unit: "h", type: "number", required: true, compare: true, priority: 2 },
    { name: "重量", unit: "g", type: "number", required: true, compare: true, priority: 3 },
    { name: "蓝牙版本", unit: "", type: "text", required: true, compare: false, priority: 4 },
    { name: "防水等级", unit: "", type: "text", required: false, compare: false, priority: 5 },
  ],
  guide: {
    usageOptions: ["日常通勤", "学习专注", "运动健身", "语音通话"],
    preferenceOptions: ["降噪", "轻便", "长续航", "高音质", "运动"],
  },
};

export const CUP_CATEGORY: SeedCategory = {
  name: "保温杯",
  attrs: [
    { name: "容量", unit: "ml", type: "number", required: true, compare: true, priority: 1 },
    { name: "保温时长", unit: "h", type: "number", required: true, compare: true, priority: 2 },
    { name: "重量", unit: "g", type: "number", required: true, compare: true, priority: 3 },
    { name: "材质", unit: "", type: "text", required: true, compare: true, priority: 4 },
    { name: "杯口内径", unit: "mm", type: "number", required: false, compare: false, priority: 5 },
  ],
  guide: {
    usageOptions: ["办公室", "日常通勤", "户外出行", "车载"],
    preferenceOptions: ["大容量", "轻便", "长效保温", "好清洗", "高颜值"],
  },
};

export const LAMP_CATEGORY: SeedCategory = {
  name: "台灯",
  attrs: [
    { name: "显色指数", unit: "Ra", type: "number", required: true, compare: true, priority: 1 },
    { name: "照度", unit: "lx", type: "number", required: true, compare: true, priority: 2 },
    { name: "功率", unit: "W", type: "number", required: true, compare: true, priority: 3 },
    { name: "色温范围", unit: "", type: "text", required: true, compare: false, priority: 4 },
    { name: "调光方式", unit: "", type: "text", required: false, compare: false, priority: 5 },
  ],
  guide: {
    usageOptions: ["书桌阅读", "学生宿舍", "卧室床头", "电脑办公"],
    preferenceOptions: ["护眼", "全光谱", "便携", "智能调光"],
  },
};

export const POWERBANK_CATEGORY: SeedCategory = {
  name: "充电宝",
  attrs: [
    { name: "电池容量", unit: "mAh", type: "number", required: true, compare: true, priority: 1 },
    { name: "最大输出功率", unit: "W", type: "number", required: true, compare: true, priority: 2 },
    { name: "重量", unit: "g", type: "number", required: true, compare: true, priority: 3 },
    { name: "接口类型", unit: "", type: "text", required: false, compare: false, priority: 4 },
    { name: "可登机", unit: "", type: "text", required: true, compare: false, priority: 5 },
  ],
  guide: {
    usageOptions: ["日常通勤", "出差旅行", "应急充电"],
    preferenceOptions: ["大容量", "轻便", "快充", "磁吸"],
  },
};

export const UMBRELLA_CATEGORY: SeedCategory = {
  name: "雨伞",
  attrs: [
    { name: "伞面直径", unit: "cm", type: "number", required: true, compare: true, priority: 1 },
    { name: "收纳长度", unit: "cm", type: "number", required: true, compare: true, priority: 2 },
    { name: "重量", unit: "g", type: "number", required: true, compare: true, priority: 3 },
    { name: "防晒指数", unit: "", type: "text", required: false, compare: false, priority: 4 },
    { name: "抗风等级", unit: "", type: "text", required: true, compare: false, priority: 5 },
  ],
  guide: {
    usageOptions: ["日常通勤", "防晒遮阳", "车载备用", "风雨天气"],
    preferenceOptions: ["轻便", "防晒", "抗风", "自动开合"],
  },
};

export const KEYBOARD_CATEGORY: SeedCategory = {
  name: "键盘",
  attrs: [
    { name: "续航", unit: "h", type: "number", required: true, compare: true, priority: 1 },
    { name: "重量", unit: "g", type: "number", required: true, compare: true, priority: 2 },
    { name: "配列", unit: "", type: "text", required: true, compare: false, priority: 3 },
    { name: "轴体", unit: "", type: "text", required: true, compare: false, priority: 4 },
    { name: "连接方式", unit: "", type: "text", required: true, compare: false, priority: 5 },
  ],
  guide: {
    usageOptions: ["办公打字", "游戏娱乐", "编程写代码"],
    preferenceOptions: ["静音", "无线", "三模", "客制化", "长续航"],
  },
};

export const BAG_STORE_CATEGORIES: SeedCategory[] = [
  BAG_CATEGORY,
  HEADPHONE_CATEGORY,
  CUP_CATEGORY,
  LAMP_CATEGORY,
  POWERBANK_CATEGORY,
  UMBRELLA_CATEGORY,
  KEYBOARD_CATEGORY,
];

type PlainRow = {
  id: string;
  name: string;
  category: string;
  price: number;
  spec: string;
  style: string;
  image: string;
  tags: string[];
  attrs: ProductAttrs;
  desc: string;
  highlights: string[];
};

function plain(r: PlainRow): SeedProduct {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    price_cents: r.price * 100,
    stock_status: "in_stock",
    image: r.image.startsWith("/") ? r.image : `/products/${r.image}`,
    style: r.style,
    spec_label: r.spec,
    tags: r.tags,
    attrs: r.attrs,
    source: "商品详情页",
    description: r.desc,
    highlights: r.highlights,
    model: {},
  };
}
export { BAG_STORE_PRODUCTS } from "./seed-catalog-store";
