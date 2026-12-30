import type { Product, Store } from "@/lib/types";
import type { ShopProduct, ShopStore } from "./types";

export function toShopStore(s: Store): ShopStore {
  return {
    id: s.id,
    slug: s.slug,
    name: s.name,
    brand_name: s.brand_name,
    tone: s.tone,
    entry_copy: s.entry_copy,
    entry_enabled: Number(s.entry_enabled),
    version: s.version,
    kind: s.kind,
  };
}

export function toShopProduct(p: Product): ShopProduct {
  return {
    id: p.id,
    name: p.name,
    category: p.category,
    price_cents: p.price_cents,
    image: p.image,
    style: p.style,
    spec_label: p.spec_label,
    tags: p.tags,
    stock_status: p.stock_status,
    attrs: p.attrs,
    source: p.source,
    description: p.description ?? "",
    highlights: p.highlights ?? [],
    model: p.model ?? {},
  };
}
