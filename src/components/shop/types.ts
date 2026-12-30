import type { CategoryAttrDef, CategoryGuide, ProductAttrs, ProductModel } from "@/lib/types";

export type ShopStore = {
  id: string;
  slug: string;
  name: string;
  brand_name: string;
  tone: string;
  entry_copy: string;
  entry_enabled: number;
  version: number;
  kind: "demo" | "formal";
};

export type ShopProduct = {
  id: string;
  name: string;
  category: string;
  price_cents: number;
  image: string;
  style: string;
  spec_label: string;
  tags: string[];
  stock_status: "in_stock" | "out_of_stock";
  attrs: ProductAttrs;
  source: string;
  description: string;
  highlights: string[];
  model: ProductModel;
};

export type ShopCategory = {
  name: string;
  attrs: CategoryAttrDef[];
  guide: CategoryGuide;
};

export function yuan(cents: number): string {
  return `¥${cents / 100}`;
}
