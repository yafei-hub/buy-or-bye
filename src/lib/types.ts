export type AttrValue = { value: number | string; unit?: string; source?: string } | null | undefined;
export type ProductAttrs = Record<string, AttrValue>;

export type CategoryAttrDef = {
  name: string;
  unit?: string;
  type: "number" | "text" | "option";
  options?: string[];
  required: boolean;
  compare: boolean;
  priority?: number;
};

export type CategoryGuide = {
  usageOptions: string[];
  preferenceOptions: string[];
  /** 用途选项隐含的硬性条件，例如“装 15.6 英寸电脑” -> { attr, value, unit } */
  usageRules?: Record<string, { attr: string; value: number | string; unit?: string }>;
};

export type Category = {
  id: string;
  store_id: string;
  name: string;
  attrs: CategoryAttrDef[];
  guide: CategoryGuide;
  updated_at: string;
};

export type SunglassShape =
  | "square"
  | "round"
  | "aviator"
  | "cateye"
  | "oval"
  | "geometric"
  | "browline"
  | "wrap"
  | "rectangle"
  | "oversize";

/** 墨镜的结构化外观参数：驱动 3D 建模与 AI 试戴提示词 */
export type ProductModel = {
  kind?: "sunglasses";
  shape?: SunglassShape;
  frameColor?: string;
  lensColor?: string;
  lensOpacity?: number;
  frameMaterial?: "acetate" | "metal" | "tr90";
  size?: { lensWidth?: number; bridge?: number; frameWidth?: number };
};

export type Product = {
  id: string;
  store_id: string;
  name: string;
  category: string;
  price_cents: number;
  currency: string;
  stock_status: "in_stock" | "out_of_stock";
  image: string;
  style: string;
  spec_label: string;
  tags: string[];
  attrs: ProductAttrs;
  source: string;
  enabled: number;
  updated_at: string;
  /** 型号介绍长文 */
  description: string;
  /** 卖点列表 */
  highlights: string[];
  /** 结构化外观 / 展示参数（墨镜 3D、AI 试戴） */
  model: ProductModel;
};

export type Store = {
  id: string;
  name: string;
  brand_name: string;
  slug: string;
  kind: "demo" | "formal";
  tone: string;
  entry_copy: string;
  entry_enabled: number;
  version: number;
  draft: string | null;
  updated_at: string;
};

export type Role = "owner" | "operator" | "visitor";

export type Account = {
  id: string;
  name: string;
  role: Role;
  store_id: string;
  title: string;
  demo: number;
};

export const EVENT_TYPES = [
  "exposure",
  "open",
  "select_concern",
  "view_report",
  "select_spec",
  "add_to_cart",
  "pay",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const CONCERN_TAGS = ["价格", "选择困难", "信息不足"] as const;
export type ConcernTag = (typeof CONCERN_TAGS)[number];
