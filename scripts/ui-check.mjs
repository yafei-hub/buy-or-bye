/**
 * 用本机 Chrome 做一次界面走查并截图（需要先运行 npm run dev 或 npm run start）。
 * 运行：node scripts/ui-check.mjs
 * 截图输出到系统临时目录 bb_shots。
 */
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const BASE = process.env.BB_BASE ?? "http://localhost:3000";
const CHROME = process.env.BB_CHROME ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT = path.join(os.tmpdir(), "bb_shots");
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(`console: ${m.text()}`);
});
const shot = async (name, p = page, full = false) => p.screenshot({ path: path.join(OUT, name), fullPage: full });
const log = (...a) => console.log(...a);

const countText = async (p = page) => {
  const t = await p.locator("body").innerText();
  const m = /共\s*(\d+)\s*款/.exec(t);
  return m ? Number(m[1]) : -1;
};

// ---------- 太阳镜样店：顶部导航 → 探索 → 款式数量断言 ----------
await page.goto(`${BASE}/store`, { waitUntil: "networkidle" });
await page.waitForTimeout(700);
await shot("01-store.png");
const topText = await page.locator("header").innerText();
log("[topbar] 店铺切换 + 商家后台按钮:", topText.includes("太阳镜样店") && topText.includes("演示店铺 · 品牌好物") && topText.includes("商家后台"));
log("[sun store] 共 44 款:", (await countText()) === 44);

// 8 个款式每个至少 5 款
const styleCounts = {};
for (const s of ["方框", "圆框", "飞行员", "猫眼", "椭圆", "多边形", "运动", "大框"]) {
  await page.locator("main button", { hasText: new RegExp(`^${s}$`) }).first().click();
  await page.waitForTimeout(350);
  styleCounts[s] = await countText();
}
log("[sun styles] 每个款式 >=5 款:", Object.values(styleCounts).every((n) => n >= 5) ? "true" : JSON.stringify(styleCounts), JSON.stringify(styleCounts));
await page.locator("main button", { hasText: /^全部$/ }).first().click();
await page.waitForTimeout(300);

// ---------- 商品页：3D / 详情 ----------
await page.locator('button[aria-label^="Nimo 49"]').dispatchEvent("click");
await page.waitForURL("**/product/sq-obsidian**");
await page.waitForTimeout(600);
await shot("02-product.png");
const prodTop = await page.locator("header").innerText();
log("[product topbar] 返回列表 + 切换:", prodTop.includes("返回列表") && prodTop.includes("演示店铺 · 品牌好物"));
const tabText = await page.locator('[role="tablist"]').innerText();
log("[product tabs] 仅 图片 / 3D 旋转，已取消试戴:", tabText.includes("图片") && tabText.includes("3D 旋转") && !tabText.includes("试戴"));

await page.click('button[role="tab"]:has-text("3D 旋转")');
await page.waitForSelector("canvas", { timeout: 15000 });
await page.waitForTimeout(1800);
await shot("03-3d.png");
const hasCanvas = await page.evaluate(() => !!document.querySelector("canvas"));
log("[3d] canvas 渲染:", hasCanvas);

// 商品详情
await page.locator('section[aria-label="商品详情"]').scrollIntoViewIfNeeded();
await page.waitForTimeout(400);
await shot("07-details.png");
const detailText = await page.locator('section[aria-label="商品详情"]').innerText();
log("[details] 型号介绍/规格参数/声明:", detailText.includes("型号介绍") && detailText.includes("规格参数") && detailText.includes("公开资料整理"));

// 导购流程 + 模拟支付
await page.click('button[role="tab"]:has-text("图片")');
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(300);
await page.click('button:has-text("AI 帮我选")');
await page.waitForSelector('[role="dialog"]');
await page.click('button:has-text("值不值")');
await page.waitForSelector('button:has-text("召开董事会")');
await page.click('button:has-text("召开董事会")');
await page.fill("#budget-input", "400");
await page.click('button:has-text("下一步")');
await page.click('button:has-text("日常通勤")');
await page.click('button:has-text("下一步")');
await page.click('button:has-text("百搭")');
await page.click('button:has-text("召开董事会")');
await page.waitForSelector('text=小理');
await page.waitForTimeout(500);
await shot("08-panel-board.png");
const boardText = await page.locator('[role="dialog"]').innerText();
log("[sun] 董事会三角色 + 建议确认尺寸:", boardText.includes("小理") && boardText.includes("小钱") && boardText.includes("小乐") && boardText.includes("建议先确认尺寸"));
await page.click('button:has-text("查看尺寸表")');
await page.waitForTimeout(300);
await page.click('button:has-text("知道了")');
await page.click('button:has-text("查看决策卡")');
await page.waitForTimeout(400);
await shot("09-decision.png");
await page.click('button:has-text("选这个规格")');
await page.waitForSelector('button:has-text("确认模拟加购")', { timeout: 8000 });
await page.click('button:has-text("确认模拟加购")');
await page.waitForSelector('text=已模拟加入购物车');
await page.click('button:has-text("模拟支付成功")');
await page.waitForSelector('text=已模拟支付成功');
await shot("09b-paid.png");
log("[sun] 模拟加购 → 模拟支付成功:", true);
await page.click('button[aria-label="收起导购面板"]');
await page.waitForTimeout(300);

// ---------- 通过顶部导航切到演示店铺 ----------
await page.locator('header a:has-text("演示店铺 · 品牌好物")').click();
await page.waitForURL("**/store?store=bag**");
await page.waitForTimeout(900);
await shot("10-store-bag.png");
log("[bag store] 共 35 款:", (await countText()) === 35);
const bagCats = ["背包", "耳机", "保温杯", "台灯", "充电宝", "雨伞", "键盘"];
const catCounts = {};
for (const c of bagCats) {
  await page.locator("main button", { hasText: new RegExp(`^${c}$`) }).first().click();
  await page.waitForTimeout(350);
  catCounts[c] = await countText();
}
log("[bag categories] 每个品类 >=5 款:", Object.values(catCounts).every((n) => n >= 5) ? "true" : JSON.stringify(catCounts), JSON.stringify(catCounts));
// 实拍图加载检查
const imgOk = await page.evaluate(() => {
  const imgs = Array.from(document.querySelectorAll("section img")).slice(0, 8);
  return { total: imgs.length, ok: imgs.filter((i) => i.complete && i.naturalWidth > 0).length, sample: imgs[0]?.getAttribute("src") };
});
log("[bag store] 实拍图加载:", imgOk.ok > 0 && imgOk.ok === imgOk.total, JSON.stringify(imgOk));
await page.locator("main button", { hasText: /^全部$/ }).first().click();
await page.waitForTimeout(300);

// ---------- 背包店 T03 流程 ----------
await page.goto(`${BASE}/product/bag-219?store=bag`, { waitUntil: "networkidle" });
await page.waitForTimeout(500);
await shot("12-bag-product.png");
const creditText = await page.locator('section[aria-label="商品详情"]').innerText();
log("[bag details] 图片署名:", creditText.includes("Unsplash") || creditText.includes("Wikimedia Commons"));
await page.click('button:has-text("AI 帮我选")');
await page.click('button:has-text("两款怎么选")');
await page.waitForSelector('button:has-text("召开董事会")');
await page.click('button:has-text("召开董事会")');
await page.fill("#budget-input", "300");
await page.click('button:has-text("下一步")');
await page.click('button:has-text("装 15.6 英寸电脑")');
await page.click('button:has-text("下一步")');
await page.click('button:has-text("跳过")');
await page.waitForSelector('text=小理');
await page.waitForTimeout(400);
await shot("13-bag-board.png");
await page.click('button:has-text("查看决策卡")');
await page.waitForTimeout(400);
await shot("14-bag-decision.png");
const dText = await page.locator('[role="dialog"]').innerText();
log("[bag] 首选 299 且价差 80:", dText.includes("299") && dText.includes("80"));
await page.click('button[aria-label="收起导购面板"]');

// 其他品类（耳机）走一遍
await page.goto(`${BASE}/product/edifier-w820nb?store=bag`, { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.click('button:has-text("AI 帮我选")');
await page.click('button:has-text("值不值")');
await page.waitForSelector('button:has-text("召开董事会")');
await page.click('button:has-text("召开董事会")');
await page.fill("#budget-input", "450");
await page.click('button:has-text("下一步")');
await page.click('button:has-text("日常通勤")');
await page.click('button:has-text("下一步")');
await page.click('button:has-text("降噪")');
await page.click('button:has-text("召开董事会")');
await page.waitForSelector('text=小理');
await page.waitForTimeout(400);
await shot("15-headphone-board.png");
const hpText = await page.locator('[role="dialog"]').innerText();
log("[headphone] 董事会出结论:", hpText.includes("小理") && hpText.includes("小钱") && hpText.includes("小乐"));
await page.click('button[aria-label="收起导购面板"]');

// ---------- 手机 360px 检查 ----------
const mctx = await browser.newContext({ viewport: { width: 360, height: 800 } });
const mp = await mctx.newPage();
await mp.goto(`${BASE}/store`, { waitUntil: "networkidle" });
await mp.waitForTimeout(400);
const sw1 = await mp.evaluate(() => document.documentElement.scrollWidth);
await mp.screenshot({ path: path.join(OUT, "16-mobile-store.png") });
await mp.goto(`${BASE}/product/sq-obsidian`, { waitUntil: "networkidle" });
await mp.waitForTimeout(400);
const sw2 = await mp.evaluate(() => document.documentElement.scrollWidth);
await mp.screenshot({ path: path.join(OUT, "17-mobile-product.png") });
log("[mobile] scrollWidth store/product:", sw1, sw2, "(<=360 ok)");
await mctx.close();

// ---------- 商家后台：概览 → 转化诊断 ----------
await page.goto(`${BASE}/admin`, { waitUntil: "networkidle" });
await page.waitForSelector("text=导购效果");
await page.waitForSelector("text=每日趋势", { timeout: 15000 });
await page.waitForTimeout(800);
await shot("18-admin-7d.png");
const aText = await page.locator("body").innerText();
log("[admin 7d] 约 1,000 曝光 / 40% 上下 / 未接入:", /1,0\d\d/.test(aText) && aText.includes("40%") && aText.includes("未接入"));
await page.locator('a:has-text("查看转化诊断")').click();
await page.waitForURL("**/admin/insights**");
await page.waitForSelector("text=全链路耗时", { timeout: 15000 });
await page.waitForTimeout(900);
await shot("19-admin-insights.png", page, true);
const iText = await page.locator("body").innerText();
const kinds = ["价格犹豫", "信息不足", "选择困难", "转化顺畅"];
log("[insights] 耗时/诊断/原因分类:", iText.includes("全链路耗时") && iText.includes("商品转化诊断") && kinds.every((k) => iText.includes(k)) && iText.includes("模拟支付") && /平均/.test(iText));
log("[insights] 覆盖 35 款商品诊断:", iText.includes("35 款有曝光"));
// 展开第一个需优化的商品
const firstIssue = page.locator('button[aria-expanded]').nth(1);
if (await firstIssue.count()) {
  await firstIssue.click();
  await page.waitForTimeout(400);
  await shot("19b-insights-detail.png");
}
await page.goto(`${BASE}/admin/gaps`, { waitUntil: "networkidle" });
await page.waitForTimeout(800);
await shot("20-admin-gaps.png", page, true);
const gText = await page.locator("body").innerText();
log("[gaps] 多品类缺口 + 预置补录对比:", gText.includes("内胆尺寸") && gText.includes("杯口内径") && gText.includes("补录前 7 天"));
await page.locator("button:has-text('重新预览原问题')").nth(0).click();
await page.waitForSelector("text=规则结论", { timeout: 15000 });
await page.waitForTimeout(500);
await shot("21-admin-gap-preview.png");
const pText = await page.locator('[role="dialog"]').innerText();
log("[gaps preview] 显示已解决:", pText.includes("已解决"));
await page.click('button[aria-label="关闭预览"]');
await page.goto(`${BASE}/admin/products`, { waitUntil: "networkidle" });
await page.waitForTimeout(600);
await shot("22-admin-products.png");

// ---------- 素材来源页 ----------
await page.goto(`${BASE}/credits`, { waitUntil: "networkidle" });
await page.waitForTimeout(400);
const cText = await page.locator("body").innerText();
log("[credits] 41 条素材来源:", cText.includes("素材来源") && (cText.match(/\/products\/real\//g) || []).length >= 30);
await shot("25-credits.png");

log("errors:", errors.length ? errors.slice(0, 10) : "none");
await browser.close();
