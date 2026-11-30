import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  fetchCustomerWishlist,
  fetchCustomerWishlistIds,
  addToCustomerWishlist,
  removeFromCustomerWishlist,
} from "@/services/store/store.service";
import type { StoreProduct } from "@/data/tools-catalog";
import { useCustomerAuth } from "./customer-auth.store";
import { useToastStore } from "./toast.store";

export interface WishlistState {
  wishlistProductIds: string[];
  items: StoreProduct[];
  count: number;
  isLoading: boolean;

  fetchWishlistIds: () => Promise<void>;
  fetchFullWishlist: () => Promise<void>;
  toggleWishlist: (product: StoreProduct) => Promise<boolean>;
  isWishlisted: (productId: string) => boolean;
  clearWishlist: () => void;
}

export const useStoreWishlist = create<WishlistState>()(
  persist(
    (set, get) => ({
      wishlistProductIds: [],
      items: [],
      count: 0,
      isLoading: false,

      isWishlisted: (productId: string) => {
        return get().wishlistProductIds.includes(productId);
      },

      fetchWishlistIds: async () => {
        try {
          const res = await fetchCustomerWishlistIds();
          set({
            wishlistProductIds: res.productIds,
            count: res.count,
          });
        } catch {
          // Unauthenticated or network issue
        }
      },

      fetchFullWishlist: async () => {
        set({ isLoading: true });
        try {
          const list = await fetchCustomerWishlist();
          const items: StoreProduct[] = list.map((item) => {
            const p = item.product;
            return {
              id: p.id,
              sku: p.sku,
              slug: p.slug || p.sku,
              name: p.name,
              brand: p.brand || "",
              category: p.category,
              subcategory: p.subcategory || undefined,
              model: p.model || undefined,
              categorySlug: p.categorySlug || p.category.toLowerCase().trim().replace(/\s+/g, "-"),
              price: Number(p.price),
              originalPrice: p.originalPrice ? Number(p.originalPrice) : undefined,
              images: p.images || [],
              badge: p.badge,
              rating: Number(p.rating || 5),
              reviewCount: Number(p.reviewCount || 0),
              inStock: Boolean(p.inStock),
              stockCount: p.stockCount,
              description: p.description || "",
              specifications: p.specifications || {},
              unit: p.unit,
            };
          });
          const productIds = list.map((item) => item.productId);
          set({
            items,
            wishlistProductIds: productIds,
            count: items.length,
            isLoading: false,
          });
        } catch (err) {
          set({ isLoading: false });
          throw err;
        }
      },

      toggleWishlist: async (product: StoreProduct) => {
        const { isAuthenticated } = useCustomerAuth.getState();
        if (!isAuthenticated) {
          useToastStore.getState().showToast({
            title: "Sign In Required",
            message: "Please sign in to save equipment to your personal wishlist.",
            price: product.price,
          });
          return false;
        }

        const currentlyWishlisted = get().isWishlisted(product.id);

        // Optimistic update
        const updatedIds = currentlyWishlisted
          ? get().wishlistProductIds.filter((id) => id !== product.id)
          : [...get().wishlistProductIds, product.id];
        const updatedItems = currentlyWishlisted
          ? get().items.filter((item) => item.id !== product.id)
          : [product, ...get().items];

        set({
          wishlistProductIds: updatedIds,
          items: updatedItems,
          count: updatedIds.length,
        });

        try {
          if (currentlyWishlisted) {
            const res = await removeFromCustomerWishlist(product.id);
            set({ count: res.count });
            useToastStore.getState().showToast({
              title: "Removed from Wishlist",
              message: product.name,
              price: product.price,
            });
            return false;
          } else {
            const res = await addToCustomerWishlist(product.id);
            set({ count: res.count });
            useToastStore.getState().showToast({
              title: "Saved to Wishlist",
              message: product.name,
              imageUrl: product.images[0],
              price: product.price,
            });
            return true;
          }
        } catch (error) {
          // Revert optimistic update on error
          get().fetchWishlistIds();
          throw error;
        }
      },

      clearWishlist: () => {
        set({ wishlistProductIds: [], items: [], count: 0 });
      },
    }),
    {
      name: "oceanic-wishlist-store",
      partialize: (state) => ({
        wishlistProductIds: state.wishlistProductIds,
        count: state.count,
      }),
    }
  )
);
