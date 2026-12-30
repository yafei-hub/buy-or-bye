import { notFound } from "next/navigation";
import { getStore, getProduct } from "@/lib/db/repo";
import CheckoutClient from "@/components/shop/CheckoutClient";
import { toShopProduct, toShopStore } from "@/components/shop/mappers";

export const dynamic = "force-dynamic";

export default async function CheckoutPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const product = getProduct(id);
  if (!product) notFound();
  const store = getStore(product.store_id);
  if (!store || store.kind !== "demo") notFound();
  return <CheckoutClient store={toShopStore(store)} product={toShopProduct(product)} />;
}
