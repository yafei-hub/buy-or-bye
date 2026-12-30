import type { Product, ProductAttrs } from "../types";
import { isKnownUnit } from "../decision/units";

export type ImportRow = {
  line: number;
  raw: string;
  action: "add" | "update" | "failed";
  product?: Product;
  errors: string[];
};

export type ImportResult = {
  rows: ImportRow[];
  summary: { total: number; add: number; update: number; failed: number };
  headerError?: string;
};

export const IMPORT_HEADER = "id,name,category,price,spec_label,style,tags,stock_status,attrs";
export const IMPORT_SAMPLE = [
  IMPORT_HEADER,
  "bag-329,通勤双肩包 · 16英寸款,背包,329,16 英寸电脑仓,双肩包,通勤|大容量|防泼水,in_stock,最大电脑尺寸=16:英寸:内胆规格书|容量=24:L:商品详情页|重量=900:g:称重记录|内胆尺寸=40×29:cm:内胆规格书|材质=防泼水尼龙::商品详情页|颜色=雾灰::商品详情页",
  "bag-219,通勤双肩包 · 14英寸款,背包,199,14 英寸电脑仓,双肩包,通勤|轻便|学生,in_stock,最大电脑尺寸=14:英寸:内胆规格书",
].join("\n");

/**
 * 解析并校验商品导入表格（CSV，一行一个规格/SKU）。
 * - 错误定位到行；失败行不覆盖旧数据；
 * - 校验：重复 ID、无效价格、无法识别的单位、缺少名称/品类。
 */
export function parseImportCsv(text: string, existing: Product[], categoryNames: string[]): ImportResult {
  const lines = text
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) return { rows: [], summary: { total: 0, add: 0, update: 0, failed: 0 }, headerError: "内容为空" };
  const header = lines[0].split(",").map((h) => h.trim());
  const required = IMPORT_HEADER.split(",");
  for (const col of required) {
    if (!header.includes(col)) {
      return { rows: [], summary: { total: 0, add: 0, update: 0, failed: 0 }, headerError: `表头缺少列：${col}（应为 ${IMPORT_HEADER}）` };
    }
  }
  const idx = (name: string) => header.indexOf(name);
  const existingById = new Map(existing.map((p) => [p.id, p]));
  const seen = new Set<string>();
  const rows: ImportRow[] = [];
  const cats = new Set(categoryNames);

  for (let i = 1; i < lines.length; i++) {
    const raw = lines[i];
    const cols = raw.split(",").map((c) => c.trim());
    const get = (name: string) => cols[idx(name)] ?? "";
    const errors: string[] = [];
    const id = get("id");
    const name = get("name");
    const category = get("category");
    const priceRaw = get("price");

    if (!id) errors.push("缺少商品/规格 ID");
    else if (seen.has(id)) errors.push(`ID「${id}」在本文件中重复`);
    if (!name) errors.push("缺少商品名称");
    if (!category || !cats.has(category)) errors.push(`品类「${category || "空"}」未在品类配置中定义`);
    const priceNum = Number(priceRaw);
    if (priceRaw === "" || !Number.isFinite(priceNum) || priceNum <= 0) errors.push(`价格「${priceRaw || "空"}」无效（需为大于 0 的数字）`);
    if (priceNum > 1_000_000) errors.push("价格超出合理范围");

    const attrs: ProductAttrs = {};
    const attrsRaw = get("attrs");
    if (attrsRaw) {
      for (const part of attrsRaw.split("|").map((s) => s.trim()).filter(Boolean)) {
        const eq = part.indexOf("=");
        if (eq <= 0) {
          errors.push(`属性「${part}」格式应为 字段=值:单位:来源`);
          continue;
        }
        const field = part.slice(0, eq).trim();
        const rest = part.slice(eq + 1);
        const [valueRaw = "", unitRaw = "", sourceRaw = ""] = rest.split(":");
        const value = valueRaw.trim();
        const unit = unitRaw.trim();
        const source = sourceRaw.trim();
        if (!value) {
          errors.push(`属性「${field}」缺少数值`);
          continue;
        }
        if (unit && !isKnownUnit(unit)) {
          errors.push(`属性「${field}」的单位「${unit}」无法识别，无法参与比较`);
          continue;
        }
        const num = Number(value);
        attrs[field] = { value: value !== "" && Number.isFinite(num) && unit !== "" ? num : value, unit: unit || undefined, source: source || undefined };
        if (!source) errors.push(`属性「${field}」缺少来源，只能列为待确认`);
      }
    }

    const stockRaw = get("stock_status") || "in_stock";
    if (!["in_stock", "out_of_stock"].includes(stockRaw)) errors.push(`库存状态「${stockRaw}」无效`);

    const tags = get("tags")
      .split(/[|、]/)
      .map((t) => t.trim())
      .filter(Boolean);

    const old = existingById.get(id);
    if (id) seen.add(id);
    if (errors.length > 0) {
      rows.push({ line: i + 1, raw, action: "failed", errors });
      continue;
    }
    const product: Product = {
      id,
      store_id: old?.store_id ?? "",
      name,
      category,
      price_cents: Math.round(priceNum * 100),
      currency: "CNY",
      stock_status: stockRaw as Product["stock_status"],
      image: old?.image ?? "",
      style: get("style") || old?.style || "",
      spec_label: get("spec_label") || old?.spec_label || "",
      tags,
      attrs,
      source: old?.source ?? "表格导入",
      enabled: old?.enabled ?? 1,
      updated_at: new Date().toISOString(),
      description: get("description") || old?.description || "",
      highlights: get("highlights") ? get("highlights").split(/[|｜]/).map((t) => t.trim()).filter(Boolean) : (old?.highlights ?? []),
      model: old?.model ?? {},
    };
    rows.push({ line: i + 1, raw, action: old ? "update" : "add", product, errors: [] });
  }

  const summary = {
    total: rows.length,
    add: rows.filter((r) => r.action === "add").length,
    update: rows.filter((r) => r.action === "update").length,
    failed: rows.filter((r) => r.action === "failed").length,
  };
  return { rows, summary };
}
