import { notFound } from "next/navigation";
import { getStore, getProduct, listProducts, getCategoryByName } from "@/lib/db/repo";
import ProductFocus from "@/components/shop/ProductFocus";
import { toShopProduct, toShopStore } from "@/components/shop/mappers";
import type { ShopCategory } from "@/components/shop/types";

export const dynamic = "force-dynamic";

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const product = getProduct(id);
  if (!product) notFound();
  const store = getStore(product.store_id);
  if (!store || store.kind !== "demo") notFound();
  const categoryRow = getCategoryByName(store.id, product.category);
  const category: ShopCategory = categoryRow
    ? { name: categoryRow.name, attrs: categoryRow.attrs, guide: categoryRow.guide }
    : { name: product.category, attrs: [], guide: { usageOptions: [], preferenceOptions: [] } };
  const siblings = listProducts(store.id, true)
    .filter((p) => p.category === product.category && p.id !== product.id)
    .map(toShopProduct);

  return (
    <ProductFocus
      store={toShopStore(store)}
      product={toShopProduct(product)}
      siblings={siblings}
      category={category}
    />
  );
}
