"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Product3DViewer } from "./product-3d-viewer";
import { StoreProductCard } from "./store-product-card";
import { ProductReviewModal } from "./product-review-modal";
import { useStoreCart } from "@/stores/store-cart.store";
import { useToastStore } from "@/stores/toast.store";
import { useStoreWishlist } from "@/stores/store-wishlist.store";
import { getOptimizedImageUrl } from "@/lib/image-utils";
import type { StoreProduct } from "@/data/tools-catalog";
import { fetchStoreStock } from "@/services/store/store.service";

interface ProductDetailClientProps {
  product: StoreProduct;
  relatedProducts?: StoreProduct[];
  storeSlug?: string;
}

const TABS = ["Description", "Specifications", "Reviews"] as const;
type TabType = (typeof TABS)[number];

function StarRating({ rating, size = "sm" }: { rating: number; size?: "sm" | "lg" }) {
  const iconSize = size === "lg" ? "w-5 h-5" : "w-3.5 h-3.5";
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((t) => (
        <svg
          key={t}
          className={`${iconSize} ${t <= Math.round(rating) ? "text-peach-dark" : "text-peach-light"}`}
          fill="currentColor"
          viewBox="0 0 20 20"
        >
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 0 0 .95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 0 0-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 0 0-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 0 0-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 0 0 .951-.69l1.07-3.292z" />
        </svg>
      ))}
    </div>
  );
}

export function ProductDetailClient({
  product,
  relatedProducts = [],
  storeSlug,
}: ProductDetailClientProps) {
  const router = useRouter();
  const { addItem, setDrawerOpen } = useStoreCart();
  const [stockAvailable, setStockAvailable] = useState(product.stockCount ?? 0);
  const inStock = stockAvailable > 0;
  const [viewMode, setViewMode] = useState<"3d" | "photo">("3d");
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [activeTab, setActiveTab] = useState<TabType>("Description");
  const isWishlisted = useStoreWishlist((state) => state.isWishlisted(product.id));
  const toggleWishlistStore = useStoreWishlist((state) => state.toggleWishlist);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);

  // You May Also Like - Carousel Ref & Scroll State
  const carouselRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const checkScroll = useCallback(() => {
    if (!carouselRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = carouselRef.current;
    setCanScrollLeft(scrollLeft > 5);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 5);
  }, []);

  useEffect(() => {
    const el = carouselRef.current;
    if (!el) return;
    checkScroll();
    const timer = setTimeout(checkScroll, 100);
    el.addEventListener("scroll", checkScroll, { passive: true });
    window.addEventListener("resize", checkScroll);
    return () => {
      clearTimeout(timer);
      el.removeEventListener("scroll", checkScroll);
      window.removeEventListener("resize", checkScroll);
    };
  }, [checkScroll, relatedProducts]);

  const scrollCarousel = (direction: "left" | "right") => {
    if (!carouselRef.current) return;
    const scrollAmount = carouselRef.current.clientWidth * 0.75;
    carouselRef.current.scrollBy({
      left: direction === "left" ? -scrollAmount : scrollAmount,
      behavior: "smooth",
    });
  };

  useEffect(() => {
    let active = true;
    const refreshStock = async () => {
      try {
        const stock = await fetchStoreStock(storeSlug);
        const currentProduct = stock.find((item) => item.productId === product.id);
        if (active) setStockAvailable(currentProduct?.available ?? 0);
      } catch {
        // Preserve the last known stock count if the refresh fails.
      }
    };
    void refreshStock();
    const interval = window.setInterval(() => void refreshStock(), 30_000);
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void refreshStock();
    };
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [product.id, storeSlug]);

  const discountPercent =
    product.originalPrice && product.originalPrice > product.price
      ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
      : null;
  const specifications = product.specifications ?? {};

  const handleAddToCart = () => {
    addItem(
      {
        productId: product.id,
        name: product.name,
        sku: product.sku,
        sellingPrice: product.price,
        unit: product.unit ?? "",
        imageUrl: product.images[0],
        category: product.category,
        brand: product.brand,
        available: stockAvailable,
      },
      quantity
    );
    useToastStore.getState().showToast({
      title: "Added to Cart",
      message: `${quantity > 1 ? `${quantity}x ` : ""}${product.name}`,
      imageUrl: product.images[0],
      price: product.price * quantity,
    });
  };

  const handleBuyNow = () => {
    addItem(
      {
        productId: product.id,
        name: product.name,
        sku: product.sku,
        sellingPrice: product.price,
        unit: product.unit ?? "",
        imageUrl: product.images[0],
        category: product.category,
        brand: product.brand,
        available: stockAvailable,
      },
      quantity
    );
    router.push("/checkout");
  };

  return (
    <div className="min-h-screen bg-white text-charcoal font-sans">
      {/* Breadcrumbs */}
      <div className="bg-cream border-b border-peach-light">
        <div className="max-w-7xl mx-auto w-full min-w-0 px-4 sm:px-6 py-3 flex items-center gap-2 text-xs text-charcoal-light overflow-hidden">
          <Link href="/" className="hover:text-peach-dark transition-colors">
            Home
          </Link>
          <span>/</span>
          <Link href="/store" className="hover:text-peach-dark transition-colors">
            Shop
          </Link>
          <span>/</span>
          <Link
            href={`/store?category=${product.category}`}
            className="hover:text-peach-dark transition-colors"
          >
            {product.category}
          </Link>
          <span>/</span>
          <span className="text-charcoal line-clamp-1">{product.name}</span>
        </div>
      </div>

      {/* Main Showcase */}
      <div className="max-w-7xl mx-auto w-full min-w-0 px-4 sm:px-6 py-7 sm:py-10">
        <div className="grid gap-9 lg:grid-cols-2 lg:gap-12 items-start">
          {/* Left Column: 3D Viewer or Photos */}
          <div className="space-y-4">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setViewMode("3d")}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  viewMode === "3d"
                    ? "bg-peach-dark text-white"
                    : "bg-peach-light text-charcoal hover:bg-peach"
                }`}
              >
                <span>3D View</span>
                <span className="bg-white/30 text-[9px] px-1.5 py-0.5 rounded-full font-black">
                  NEW
                </span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("photo")}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  viewMode === "photo"
                    ? "bg-peach-dark text-white"
                    : "bg-peach-light text-charcoal hover:bg-peach"
                }`}
              >
                Photos ({product.images.length})
              </button>
            </div>

            {viewMode === "3d" ? (
              <Product3DViewer images={product.images} productName={product.name} />
            ) : (
              <div className="space-y-3">
                <div className="aspect-square rounded-2xl overflow-hidden bg-peach-xlight flex items-center justify-center p-4 sm:p-6 border border-peach-light">
                  {product.images.length ? (
                    <img
                      src={getOptimizedImageUrl(product.images[activePhotoIdx] || product.images[0], { width: 1000, height: 1000, crop: "limit" })}
                      alt={product.name}
                      className="w-full h-full object-contain"
                      loading="eager"
                      decoding="async"
                    />
                  ) : <p className="text-sm text-charcoal-light">No product photo available.</p>}
                </div>
                {product.images.length > 1 && (
                  <div className="flex gap-2">
                    {product.images.map((img, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActivePhotoIdx(idx)}
                        className={`w-16 h-16 rounded-xl overflow-hidden border-2 transition-all p-1 bg-white cursor-pointer ${
                          activePhotoIdx === idx
                            ? "border-peach-dark"
                            : "border-transparent opacity-60 hover:opacity-100"
                        }`}
                      >
                        <img
                          src={getOptimizedImageUrl(img, { width: 160, height: 160, crop: "fill" })}
                          alt=""
                          className="w-full h-full object-contain"
                          loading="lazy"
                          decoding="async"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Info & Purchase Form */}
          <div className="space-y-5">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
              {product.model && (
                <span className="min-w-0 break-words text-xs font-bold tracking-[0.16em] text-peach-dark uppercase">
                  Model: {product.model}
                </span>
              )}
              <div className="flex gap-1.5">
                {product.badge && (
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-peach text-charcoal">
                    {product.badge}
                  </span>
                )}
                {discountPercent && (
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-red-500 text-white">
                    -{discountPercent}%
                  </span>
                )}
              </div>
            </div>

            <h1 className="font-display text-3xl md:text-4xl font-bold text-charcoal leading-tight">
              {product.name}
            </h1>

            {product.reviewCount > 0 && product.rating > 0 && (
              <div className="flex items-center gap-3">
                <StarRating rating={product.rating} size="lg" />
                <span className="text-sm font-bold text-charcoal">{product.rating.toFixed(1)}</span>
                <span className="text-sm text-charcoal-light">
                  ({product.reviewCount.toLocaleString()} contractor reviews)
                </span>
              </div>
            )}

            <div className="flex items-baseline gap-3">
              <span className="text-3xl font-bold text-charcoal">
                ₦{product.price.toLocaleString("en-NG")}
              </span>
              {product.originalPrice != null && Number(product.originalPrice) > Number(product.price) && (
                <span className="text-lg text-charcoal-light line-through">
                  ₦{Number(product.originalPrice).toLocaleString("en-NG")}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  inStock ? "bg-green-500 animate-pulse" : "bg-red-400"
                }`}
              />
              <span
                className={`text-sm font-medium ${
                  inStock ? "text-green-700" : "text-red-500"
                }`}
              >
                {inStock
                  ? stockAvailable < 15
                    ? `Only ${stockAvailable} left in stock across the store`
                    : "In stock across the store — ready for site dispatch"
                  : "Out of stock across all branches"}
              </span>
            </div>

            <p className="text-sm text-charcoal-light leading-relaxed">
              {product.description}
            </p>

            <div className="space-y-3 py-4 border-y border-peach-light">
              <h3 className="text-sm font-bold text-peach-dark">Specifications</h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-[11px] text-peach font-semibold">
                    Size / Package
                  </p>
                  <p className="text-sm font-medium text-charcoal">
                    {specifications["Size / Package"] || product.unit}
                  </p>
                </div>
                {specifications["Duty Rating"] && (
                  <div>
                    <p className="text-[11px] text-peach font-semibold">Duty Rating</p>
                    <p className="text-sm font-medium text-charcoal">{specifications["Duty Rating"]}</p>
                  </div>
                )}
                <div>
                  <p className="text-[11px] text-peach font-semibold">
                    Category
                  </p>
                  <p className="text-sm font-medium text-charcoal">{product.category}</p>
                </div>
                <div>
                  <p className="text-[11px] text-peach font-semibold">
                    Model
                  </p>
                  <p className="text-sm font-medium text-charcoal">{product.model || "—"}</p>
                </div>
                <div>
                  <p className="text-[11px] text-peach font-semibold">
                    Brand / SKU
                  </p>
                  <p className="text-sm font-medium text-charcoal font-mono">
                    {product.brand ? `${product.brand} / ` : ""}{product.sku}
                  </p>
                </div>
                {Object.entries(specifications).map(([key, value]) => {
                  // Skip already rendered specs
                  if (["Size / Package", "Duty Rating"].includes(key)) return null;
                  return (
                    <div key={key}>
                      <p className="text-[11px] text-peach font-semibold">{key}</p>
                      <p className="text-sm font-medium text-charcoal">{value}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Stepper + Buttons */}
            <div className="space-y-3">
              <div className="flex items-center gap-4">
                <div className="flex items-center border border-peach rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="w-10 h-11 flex items-center justify-center text-charcoal hover:bg-peach-xlight transition-colors text-lg font-bold"
                  >
                    −
                  </button>
                  <span className="w-12 text-center font-semibold text-base">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(stockAvailable, q + 1))}
                    disabled={quantity >= stockAvailable}
                    className="w-10 h-11 flex items-center justify-center text-charcoal hover:bg-peach-xlight transition-colors text-lg font-bold"
                  >
                    +
                  </button>
                </div>
                <span className="text-sm text-charcoal-light">
                  Max {stockAvailable} across the store
                </span>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleAddToCart}
                  disabled={!inStock || quantity > stockAvailable}
                  className="flex-1 py-3.5 bg-charcoal text-white rounded-xl font-semibold text-sm hover:bg-peach-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                >
                  Add to Cart
                </button>
                <button
                  type="button"
                  onClick={handleBuyNow}
                  disabled={!inStock || quantity > stockAvailable}
                  className="flex-1 py-3.5 bg-peach-dark text-white rounded-xl font-semibold text-sm text-center hover:bg-peach-deep transition-colors shadow-sm disabled:opacity-50"
                >
                  Buy Now
                </button>
                <button
                  type="button"
                  onClick={() => toggleWishlistStore(product)}
                  className={`w-12 h-12 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                    isWishlisted
                      ? "bg-rose-500 border-rose-500 text-white shadow-sm"
                      : "border-peach text-charcoal-light hover:border-rose-300 hover:text-rose-500"
                  }`}
                  aria-label="Wishlist"
                >
                  <svg
                    className="w-5 h-5"
                    fill={isWishlisted ? "currentColor" : "none"}
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"
                    />
                  </svg>
                </button>
              </div>
            </div>

            {/* 4 Trust Ticks */}
            <div className="flex flex-wrap gap-3 text-xs text-charcoal-light pt-2">
              <span className="flex items-center gap-1.5">
                <span className="text-green-500 font-bold">✓</span> Authentic product
              </span>
              <span className="flex items-center gap-1.5">
                <span className="text-green-500 font-bold">✓</span> Secure checkout
              </span>
              <span className="flex items-center gap-1.5">
                <span className="text-green-500 font-bold">✓</span> Fast delivery
              </span>
              <span className="flex items-center gap-1.5">
                <span className="text-green-500 font-bold">✓</span> Easy returns
              </span>
            </div>
          </div>
        </div>

        {/* Detailed Tabs */}
        <div className="mt-16">
          <div className="flex gap-1 border-b border-peach-light overflow-x-auto hide-scrollbar">
            {TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`px-5 py-3 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors ${
                  activeTab === tab
                    ? "border-peach-dark text-peach-dark"
                    : "border-transparent text-charcoal-light hover:text-charcoal"
                }`}
              >
                {tab}
                {tab === "Reviews" && product.reviewCount > 0 && ` (${product.reviewCount})`}
              </button>
            ))}
          </div>

          <div className="pt-8 max-w-2xl">
            {activeTab === "Description" && (
              <p className="text-sm text-charcoal-light leading-relaxed">
                {product.description}
              </p>
            )}

            {activeTab === "Specifications" && (
              <div className="border border-peach-light rounded-2xl overflow-hidden">
                <table className="w-full text-xs text-left">
                  <tbody className="divide-y divide-peach-light/60">
                    {Object.keys(specifications).length ? (
                      Object.entries(specifications).map(([key, val]) => (
                        <tr key={key} className="hover:bg-peach-xlight/30">
                          <td className="px-5 py-3 font-semibold text-charcoal w-1/3 bg-peach-xlight/40">
                            {key}
                          </td>
                          <td className="px-5 py-3 text-charcoal font-mono">{val}</td>
                        </tr>
                      ))
                    ) : <tr><td className="px-5 py-3 text-charcoal-light">No specifications have been added.</td></tr>}
                  </tbody>
                </table>
              </div>
            )}

            {activeTab === "Reviews" && (
              <div className="space-y-6">
                {/* Review Header Banner with Write a Review Button */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl bg-peach-xlight p-5 border border-peach-light/70">
                  <div className="flex items-center gap-4">
                    <p className="m-0 text-4xl font-bold text-charcoal">
                      {product.reviewCount > 0 ? product.rating.toFixed(1) : "—"}
                    </p>
                    <div>
                      {product.reviewCount > 0 && <StarRating rating={product.rating} size="lg" />}
                      <p className="mb-0 mt-0.5 text-xs text-charcoal-light">
                        {product.reviewCount} verified review{product.reviewCount !== 1 ? "s" : ""}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsReviewModalOpen(true)}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-charcoal text-white hover:bg-peach-dark text-xs font-bold transition-all shadow-xs cursor-pointer self-start sm:self-auto"
                  >
                    <svg className="w-4 h-4 text-peach" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
                    </svg>
                    Write a Review
                  </button>
                </div>

                {/* Reviews List */}
                <div className="space-y-4 pt-2">
                  {(product.reviews ?? []).map((review, index) => (
                    <article key={`${review.createdAt}-${index}`} className="border-b border-peach-light pb-4">
                      <div className="flex items-center gap-2">
                        <StarRating rating={review.rating} />
                        <span className="text-sm font-semibold text-charcoal">{review.author}</span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                          ✓ Verified Buyer
                        </span>
                        <time className="text-xs text-charcoal-light ml-auto">
                          {new Date(review.createdAt).toLocaleDateString()}
                        </time>
                      </div>
                      {review.comment && (
                        <p className="mb-0 mt-2 text-sm leading-relaxed text-charcoal-light">
                          {review.comment}
                        </p>
                      )}
                    </article>
                  ))}
                  {!product.reviews?.length && (
                    <div className="py-8 text-center text-charcoal-light space-y-1.5">
                      <p className="text-sm font-medium">No customer reviews yet.</p>
                      <p className="text-xs">
                        Purchased this equipment? Be the first verified buyer to share your feedback.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* You May Also Like - Carousel */}
        {relatedProducts.length > 0 && (
          <div className="mt-16 sm:mt-20 pt-10 border-t border-peach-light/70">
            <div className="mb-6">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-peach-dark mb-1.5">
                Curated Equipment
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-charcoal">
                You May Also Like
              </h2>
            </div>

            {/* Carousel Container with Left and Right Floating Navigation Arrows */}
            <div className="relative group/carousel">
              {/* Previous Button (Left of Carousel) */}
              <button
                type="button"
                onClick={() => scrollCarousel("left")}
                disabled={!canScrollLeft}
                className={`absolute -left-2 sm:-left-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/95 backdrop-blur-xs border border-peach-light/90 text-charcoal flex items-center justify-center shadow-md hover:bg-peach-dark hover:text-white hover:border-peach-dark hover:scale-105 active:scale-95 transition-all cursor-pointer ${
                  canScrollLeft
                    ? "opacity-100 pointer-events-auto"
                    : "opacity-0 pointer-events-none"
                }`}
                aria-label="Scroll to previous products"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                </svg>
              </button>

              {/* Horizontal Carousel Track */}
              <div
                ref={carouselRef}
                className="-mx-4 flex gap-3.5 sm:gap-5 overflow-x-auto hide-scrollbar snap-x snap-mandatory px-4 pb-3 sm:mx-0 sm:px-0"
              >
                {relatedProducts.map((p) => (
                  <div
                    key={p.id}
                    className="w-[68vw] max-w-[240px] min-[480px]:w-[46vw] sm:w-[38vw] sm:max-w-[270px] md:w-[28vw] md:max-w-[280px] lg:w-[calc(25%-15px)] flex-none snap-start flex flex-col"
                  >
                    <StoreProductCard product={p} />
                  </div>
                ))}
              </div>

              {/* Next Button (Right of Carousel) */}
              <button
                type="button"
                onClick={() => scrollCarousel("right")}
                disabled={!canScrollRight}
                className={`absolute -right-2 sm:-right-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/95 backdrop-blur-xs border border-peach-light/90 text-charcoal flex items-center justify-center shadow-md hover:bg-peach-dark hover:text-white hover:border-peach-dark hover:scale-105 active:scale-95 transition-all cursor-pointer ${
                  canScrollRight
                    ? "opacity-100 pointer-events-auto"
                    : "opacity-0 pointer-events-none"
                }`}
                aria-label="Scroll to next products"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                </svg>
              </button>
            </div>
          </div>
        )}
        {/* Product Review Modal */}
        <ProductReviewModal
          isOpen={isReviewModalOpen}
          onClose={() => setIsReviewModalOpen(false)}
          product={{
            id: product.id,
            name: product.name,
            sku: product.sku,
            imageUrl: product.images[0],
          }}
          storeSlug={storeSlug}
          onReviewSubmitted={() => router.refresh()}
        />
      </div>
    </div>
  );
}
