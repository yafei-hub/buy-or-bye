import { getStore, listProducts, listStores } from "@/lib/db/repo";
import Storefront from "@/components/shop/Storefront";
import { toShopProduct, toShopStore } from "@/components/shop/mappers";

export const dynamic = "force-dynamic";

export default async function StorePage({ searchParams }: { searchParams: Promise<{ store?: string }> }) {
  const sp = await searchParams;
  let store = getStore(sp.store ?? "sun");
  if (!store || store.kind !== "demo") store = getStore("sun")!;
  const products = listProducts(store.id, true).map(toShopProduct);
  const storeOptions = listStores()
    .filter((s) => s.kind === "demo")
    .map((s) => ({ slug: s.slug, name: s.name }));
  return <Storefront store={toShopStore(store)} products={products} storeOptions={storeOptions} />;
}
