"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { StoreHeader } from "@/components/storefront/store-header";
import { StoreFooter } from "@/components/storefront/store-footer";
import { StoreProductCard } from "@/components/storefront/store-product-card";
import { MobileBottomNav } from "@/components/storefront/mobile-bottom-nav";
import { StoreCartDrawer } from "@/components/storefront/store-cart-drawer";
import { useCustomerAuth } from "@/stores/customer-auth.store";
import { useStoreWishlist } from "@/stores/store-wishlist.store";

export default function WishlistPage() {
  const { isAuthenticated, customer, email, checkSession } = useCustomerAuth();
  const { items, count, isLoading, fetchFullWishlist } = useStoreWishlist();
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    checkSession().finally(() => setAuthChecked(true));
  }, [checkSession]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchFullWishlist().catch(() => {});
    }
  }, [isAuthenticated, fetchFullWishlist]);

  return (
    <div className="min-h-screen bg-white text-charcoal flex flex-col font-sans">
      <StoreHeader />

      <main className="flex-1 pb-16">
        <div className="bg-peach-xlight border-b border-peach-light">
          <div className="max-w-7xl mx-auto px-6 py-8 sm:py-10">
            <p className="text-xs font-bold tracking-[0.2em] text-peach-dark uppercase mb-1.5">
              Saved Equipment
            </p>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-charcoal">
                My Wishlist
                {isAuthenticated && (
                  <span className="ml-3 text-base sm:text-lg font-normal text-charcoal-light not-italic">
                    ({count} {count === 1 ? "item" : "items"})
                  </span>
                )}
              </h1>
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
          {!authChecked ? (
            /* Checking Authentication */
            <div className="flex flex-col items-center py-20 gap-3 text-center">
              <div className="w-10 h-10 border-3 border-peach-dark border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-semibold text-charcoal-light">Loading your personal wishlist…</p>
            </div>
          ) : !isAuthenticated ? (
            /* Gated View: Customer Must Log In to See Wishlist */
            <div className="flex flex-col items-center py-16 sm:py-24 gap-4 text-center max-w-md mx-auto">
              <div className="w-18 h-18 rounded-3xl bg-rose-50 text-rose-500 flex items-center justify-center border border-rose-200/80 shadow-xs mb-2">
                <svg className="w-9 h-9" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"
                  />
                </svg>
              </div>
              <h2 className="font-display text-2xl font-bold text-charcoal">
                Sign in to view your Wishlist
              </h2>
              <p className="text-charcoal-light text-xs sm:text-sm leading-relaxed">
                Your saved equipment and tools are tied to your customer account.
                Sign in to access, view, or manage your saved items.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 pt-3 w-full sm:w-auto">
                <Link
                  href="/account"
                  className="px-8 py-3 bg-charcoal hover:bg-peach-dark text-white rounded-xl text-xs font-bold transition-all shadow-sm text-center"
                >
                  Sign In to Account
                </Link>
                <Link
                  href="/store"
                  className="px-8 py-3 border border-peach-light text-charcoal hover:bg-peach-xlight rounded-xl text-xs font-bold transition-all text-center"
                >
                  Browse Store
                </Link>
              </div>
            </div>
          ) : isLoading ? (
            /* Loading Wishlist Shimmers */
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-80 rounded-2xl bg-peach-xlight/60 border border-peach-light animate-pulse"
                />
              ))}
            </div>
          ) : items.length === 0 ? (
            /* Empty State */
            <div className="flex flex-col items-center py-20 gap-4 text-center max-w-md mx-auto">
              <div className="w-18 h-18 rounded-3xl bg-peach-xlight text-peach-dark flex items-center justify-center border border-peach-light/80 mb-2">
                <svg className="w-9 h-9" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"
                  />
                </svg>
              </div>
              <h2 className="font-display text-2xl font-bold text-charcoal">
                Your wishlist is empty
              </h2>
              <p className="text-charcoal-light text-xs sm:text-sm leading-relaxed">
                You haven&apos;t saved any equipment yet. Click the heart icon on any tool or product while browsing to add it to your wishlist.
              </p>
              <Link
                href="/store"
                className="mt-2 px-8 py-3.5 bg-peach-dark text-white rounded-xl text-xs font-bold hover:bg-peach-deep transition-all shadow-md"
              >
                Browse Equipment Catalog
              </Link>
            </div>
          ) : (
            /* Wishlist Products Grid */
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
              {items.map((product) => (
                <StoreProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </main>

      <StoreCartDrawer />
      <MobileBottomNav />
      <StoreFooter />
    </div>
  );
}
