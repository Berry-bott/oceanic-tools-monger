import { fetchStoreCategories, fetchStoreCollections, fetchStoreInfo, fetchStoreProducts } from "@/services/store/store.service";
import { StorePageClient } from "@/components/storefront/store-page-client";

interface StoreSlugPageProps {
  params: Promise<{ storeSlug: string }>;
  searchParams?: Promise<{
    category?: string;
    badge?: string;
    search?: string;
  }>;
}

export default async function StoreSlugPage({
  params,
  searchParams,
}: StoreSlugPageProps) {
  const { storeSlug } = await params;
  const resolvedParams = searchParams ? await searchParams : {};
  const [storeInfo, products, categories, collections] = await Promise.all([
    fetchStoreInfo(storeSlug).catch(() => null),
    fetchStoreProducts(storeSlug).catch(() => []),
    fetchStoreCategories(storeSlug).catch(() => []),
    fetchStoreCollections(storeSlug).catch(() => ({ trending: [], newArrivals: [] })),
  ]);

  return (
    <StorePageClient
      initialProducts={products}
      storeInfo={storeInfo}
      storeSlug={storeSlug}
      categories={categories}
      collections={collections}
      selectedCategory={resolvedParams.category}
      selectedBadge={resolvedParams.badge}
      searchFilter={resolvedParams.search}
      catalogView
    />
  );
}
