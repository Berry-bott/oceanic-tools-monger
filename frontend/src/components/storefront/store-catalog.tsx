"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { HeroCarousel } from "./hero-carousel";
import { StoreProductCard } from "./store-product-card";
import type { StoreProduct } from "@/data/tools-catalog";
import { subscribeNewsletter, type StoreBranch, type StoreCategorySummary } from "@/services/store/store.service";
import { useToastStore } from "@/stores/toast.store";
import { smartSearchMatch } from "@/lib/smart-search";

interface StoreCatalogProps {
  initialProducts?: StoreProduct[];
  categories?: StoreCategorySummary[];
  trendingProducts?: StoreProduct[];
  newArrivals?: StoreProduct[];
  storeName?: string;
  storeSlug?: string;
  selectedCategory?: string;
  selectedBadge?: string;
  searchFilter?: string;
  catalogView?: boolean;
  branches?: StoreBranch[];
  searchQuery?: string;
  onCategorySelect?: (c: string) => void;
}

const SORT_OPTIONS = [
  { value: "recommended", label: "Recommended" },
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: Low → High" },
  { value: "price-desc", label: "Price: High → Low" },
  { value: "rating", label: "Highest Rated" },
];

const TRUST_BADGES = [
  {
    icon: (
      <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0 1 12 2.944a11.955 11.955 0 0 1-8.618 3.04A12.02 12.02 0 0 0 3 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
      </svg>
    ),
    title: "Authentic Products",
    desc: "Shop confidently with 100% genuine industrial tools.",
  },
  {
    icon: (
      <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2zm10-10V7a4 4 0 0 0-8 0v4h8z" />
      </svg>
    ),
    title: "Secure Payments",
    desc: "Your payments are protected with bank-level encryption.",
  },
  {
    icon: (
      <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10" />
      </svg>
    ),
    title: "Fast Delivery",
    desc: "Reliable nationwide delivery to your doorstep.",
  },
  {
    icon: (
      <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M16 15v-1a4 4 0 0 0-4-4H8m0 0l3 3m-3-3 3-3m9 14V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v16l4-2 4 2 4-2 4 2z" />
      </svg>
    ),
    title: "Easy Returns",
    desc: "Hassle-free returns within 14 days of delivery.",
  },
];

// 13 Daily Curated Matching Photos for Cordless Power Sets (changes every day)
const DAILY_POWER_TOOL_BANNERS = [
  { local: "/images/promotions/power-tools/day-1.jpg", fallback: "/images/hero/hero-bosch-drill.jpg" },
  { local: "/images/promotions/power-tools/day-2.jpg", fallback: "/images/hero/hero-bosch-drill-3d.jpg" },
  { local: "/images/promotions/power-tools/day-3.jpg", fallback: "/workshop-drill.jpg" },
  { local: "/images/promotions/power-tools/day-4.jpg", fallback: "/makita-mixer.jpg" },
  { local: "/images/promotions/power-tools/day-5.jpg", fallback: "/mixer.jpg" },
  { local: "/images/promotions/power-tools/day-6.jpg", fallback: "/images/hero/hero-bosch-drill.jpg" },
  { local: "/images/promotions/power-tools/day-7.jpg", fallback: "/images/hero/hero-bosch-drill-3d.jpg" },
  { local: "/images/promotions/power-tools/day-8.jpg", fallback: "/workshop-drill.jpg" },
  { local: "/images/promotions/power-tools/day-9.jpg", fallback: "/images/hero/hero-bosch-drill.jpg" },
  // The day-10 promotion asset depicts a concrete mixer, so use the named Bosch drill image instead.
  { local: "/images/hero/hero-bosch-drill.jpg", fallback: "/images/hero/hero-bosch-drill-3d.jpg" },
  { local: "/images/promotions/power-tools/day-11.jpg", fallback: "/images/hero/hero-bosch-drill.jpg" },
  { local: "/images/promotions/power-tools/day-12.jpg", fallback: "/images/hero/hero-bosch-drill-3d.jpg" },
  { local: "/images/promotions/power-tools/day-13.jpg", fallback: "/workshop-drill.jpg" },
];

// 13 Daily Curated Matching Photos for Certified Safety & Footwear (changes every day)
const DAILY_SAFETY_BOOT_BANNERS = [
  { local: "/images/promotions/safety-boots/day-1.jpg", fallback: "/images/hero/hero-cat-boots.jpg" },
  { local: "/images/promotions/safety-boots/day-2.jpg", fallback: "/images/hero/hero-cat-boots-3d.jpg" },
  { local: "/images/promotions/safety-boots/day-3.jpg", fallback: "/images/hero/hero-cat-boots.jpg" },
  { local: "/images/promotions/safety-boots/day-4.jpg", fallback: "/images/hero/hero-cat-boots-3d.jpg" },
  { local: "/images/promotions/safety-boots/day-5.jpg", fallback: "/images/hero/hero-cat-boots.jpg" },
  { local: "/images/promotions/safety-boots/day-6.jpg", fallback: "/images/hero/hero-cat-boots-3d.jpg" },
  { local: "/images/promotions/safety-boots/day-7.jpg", fallback: "/images/hero/hero-cat-boots.jpg" },
  { local: "/images/promotions/safety-boots/day-8.jpg", fallback: "/images/hero/hero-cat-boots-3d.jpg" },
  { local: "/images/promotions/safety-boots/day-9.jpg", fallback: "/images/hero/hero-cat-boots.jpg" },
  { local: "/images/promotions/safety-boots/day-10.jpg", fallback: "/images/hero/hero-cat-boots-3d.jpg" },
  { local: "/images/promotions/safety-boots/day-11.jpg", fallback: "/images/hero/hero-cat-boots.jpg" },
  { local: "/images/promotions/safety-boots/day-12.jpg", fallback: "/images/hero/hero-cat-boots-3d.jpg" },
  { local: "/images/promotions/safety-boots/day-13.jpg", fallback: "/images/hero/hero-cat-boots.jpg" },
];

function normalizeCategoryKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function matchesCategory(
  product: { category?: string; name?: string; subcategory?: string | null; tags?: string[] },
  filter: string
): boolean {
  if (!filter || filter === "all") return true;

  const filterKey = normalizeCategoryKey(filter);
  const prodCat = product.category || "";
  const prodKey = normalizeCategoryKey(prodCat);

  // 1. Direct match
  if (filterKey === prodKey) return true;

  // 2. Substring containment between keys
  if (prodKey.includes(filterKey) || filterKey.includes(prodKey)) return true;

  // 3. Power Tools group
  const isFilterPowerTools =
    filterKey.includes("power-tool") ||
    filterKey === "power-tools" ||
    filterKey === "power" ||
    filterKey.includes("cordless");
  const isProdPowerTools =
    prodKey.includes("power-tool") ||
    prodKey.includes("power") ||
    prodCat.toUpperCase().includes("POWER TOOLS");
  if (isFilterPowerTools && isProdPowerTools) return true;

  // 4. Hand Tools group
  const isFilterHandTools =
    filterKey.includes("hand-tool") ||
    filterKey === "hand-tools" ||
    filterKey === "hand";
  const isProdHandTools =
    prodKey.includes("hand-tool") ||
    prodCat.toUpperCase().includes("HAND TOOLS");
  if (isFilterHandTools && isProdHandTools) return true;

  // 5. Safety & Boots group
  const isFilterSafety =
    filterKey.includes("safety") ||
    filterKey.includes("boot") ||
    filterKey.includes("ppe");
  const isProdSafety =
    prodKey.includes("safety") ||
    prodKey.includes("boot") ||
    prodKey.includes("ppe") ||
    prodCat.toUpperCase().includes("SAFETY") ||
    prodCat.toUpperCase().includes("PPE");
  if (isFilterSafety && isProdSafety) return true;

  // 6. Fasteners & Nails / Hardware group
  const isFilterFasteners =
    filterKey.includes("fastener") ||
    filterKey.includes("nail") ||
    filterKey.includes("hardware");
  const isProdFasteners =
    prodKey.includes("fastener") ||
    prodKey.includes("nail") ||
    prodKey.includes("hardware") ||
    prodCat.toUpperCase().includes("HARDWARE");
  if (isFilterFasteners && isProdFasteners) return true;

  // 7. Saws & Cutters / Saw & Cutting Tools group
  const isFilterSaws =
    filterKey.includes("saw") ||
    filterKey.includes("cutter") ||
    filterKey.includes("cutting");
  if (isFilterSaws) {
    const textToCheck = `${product.name || ""} ${prodCat} ${product.subcategory || ""}`.toLowerCase();
    if (
      textToCheck.includes("saw") ||
      textToCheck.includes("cutter") ||
      textToCheck.includes("cutting") ||
      textToCheck.includes("blade")
    ) {
      return true;
    }
  }

  // 8. Machinery & Construction
  const isFilterMachinery =
    filterKey.includes("machinery") ||
    filterKey.includes("construction");
  const isProdMachinery =
    prodKey.includes("machinery") ||
    prodKey.includes("construction") ||
    prodCat.toUpperCase().includes("MACHINERY");
  if (isFilterMachinery && isProdMachinery) return true;

  // 9. Plumbing & Water
  const isFilterPlumbing =
    filterKey.includes("plumbing") ||
    filterKey.includes("water");
  const isProdPlumbing =
    prodKey.includes("plumbing") ||
    prodKey.includes("water") ||
    prodCat.toUpperCase().includes("PLUMBING");
  if (isFilterPlumbing && isProdPlumbing) return true;

  // 10. Measuring & Levelling
  const isFilterMeasuring =
    filterKey.includes("measuring") ||
    filterKey.includes("marking") ||
    filterKey.includes("levelling") ||
    filterKey.includes("leveling");
  const isProdMeasuring =
    prodKey.includes("measuring") ||
    prodKey.includes("marking") ||
    prodKey.includes("levelling") ||
    prodCat.toUpperCase().includes("MEASURING");
  if (isFilterMeasuring && isProdMeasuring) return true;

  // 11. Janitorial & Cleaning
  const isFilterCleaning =
    filterKey.includes("janitorial") ||
    filterKey.includes("cleaning") ||
    filterKey.includes("maintenance");
  const isProdCleaning =
    prodKey.includes("janitorial") ||
    prodKey.includes("cleaning") ||
    prodCat.toUpperCase().includes("JANITORIAL");
  if (isFilterCleaning && isProdCleaning) return true;

  // 12. Compressors
  const isFilterCompressors = filterKey.includes("compressor");
  const isProdCompressors =
    prodKey.includes("compressor") ||
    prodCat.toUpperCase().includes("COMPRESSOR");
  if (isFilterCompressors && isProdCompressors) return true;

  // 13. Tool Sets & Storage
  const isFilterStorage =
    filterKey.includes("storage") ||
    filterKey.includes("tool-set") ||
    filterKey.includes("tools-set");
  const isProdStorage =
    prodKey.includes("storage") ||
    prodKey.includes("tool-set") ||
    prodCat.toUpperCase().includes("TOOL STORAGE") ||
    prodCat.toUpperCase().includes("TOOLS SETS");
  if (isFilterStorage && isProdStorage) return true;

  // 14. Word token overlap: check if any significant word (>=4 chars) matches
  const filterWords = filterKey.split("-").filter((w) => w.length >= 4 && !["with", "and", "from", "tools"].includes(w));
  const prodWords = prodKey.split("-").filter((w) => w.length >= 4 && !["with", "and", "from", "tools"].includes(w));
  if (filterWords.some((fw) => prodWords.includes(fw))) return true;

  return false;
}

function isCategoryActive(catName: string, activeCategory: string): boolean {
  if (!activeCategory || activeCategory === "all") return catName === "all";
  if (catName === "all") return false;
  return matchesCategory({ category: catName }, activeCategory);
}

function formatCategoryDisplayName(raw: string): string {
  const lower = raw.trim().toLowerCase();
  if (lower.includes("power tool")) return "Power Tools";
  if (lower.includes("hand tool")) return "Hand Tools";
  if (lower.includes("safety") || lower.includes("ppe") || lower.includes("boots")) return "Safety & Boots";
  if (lower.includes("nail") || lower.includes("fastener") || lower.includes("hardware")) return "Fasteners & Nails";
  if (lower.includes("saw") || lower.includes("cutting")) return "Saw & Cutting Tools";
  if (lower.includes("machinery") || lower.includes("construction")) return "Machinery & Construction";
  if (lower.includes("plumbing") || lower.includes("water")) return "Plumbing & Water Management";
  if (lower.includes("measuring") || lower.includes("levelling") || lower.includes("marking")) return "Measuring & Levelling Tools";
  if (lower.includes("compressor")) return "Compressors & Accessories";
  if (lower.includes("accessory") || lower.includes("consumable")) return "Accessories & Consumables";
  if (lower.includes("janitorial") || lower.includes("cleaning")) return "Janitorial & Cleaning";
  if (lower.includes("storage") || lower.includes("tool set")) return "Tool Sets & Storage";
  return raw
    .toLowerCase()
    .split(" ")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ")
    .replace(/\bAnd\b/g, "&");
}

function getPageNumbers(current: number, total: number): (number | "...")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  if (current <= 4) {
    return [1, 2, 3, 4, 5, "...", total];
  }
  if (current >= total - 3) {
    return [1, "...", total - 4, total - 3, total - 2, total - 1, total];
  }
  return [1, "...", current - 1, current, current + 1, "...", total];
}

export function StoreCatalog({
  initialProducts = [],
  categories,
  trendingProducts = [],
  newArrivals = [],
  storeSlug,
  selectedCategory,
  selectedBadge,
  searchFilter,
  catalogView = false,
}: StoreCatalogProps) {
  const [activeCategory, setActiveCategory] = useState<string>(selectedCategory || "all");
  useEffect(() => {
    setActiveCategory(selectedCategory || "all");
  }, [selectedCategory]);
  const [sortOption, setSortOption] = useState<string>("recommended");
  const [maxPrice, setMaxPrice] = useState<number>(350000);
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [showMobileFilters, setShowMobileFilters] = useState<boolean>(false);

  // Newsletter subscription state
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [newsletterLoading, setNewsletterLoading] = useState(false);
  const [newsletterSuccess, setNewsletterSuccess] = useState(false);
  const [newsletterMessage, setNewsletterMessage] = useState("");
  const [newsletterError, setNewsletterError] = useState("");

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailToSubmit = newsletterEmail.trim();
    if (!emailToSubmit || !emailToSubmit.includes("@")) {
      setNewsletterError("Please enter a valid email address.");
      return;
    }

    setNewsletterLoading(true);
    setNewsletterError("");
    try {
      const res = await subscribeNewsletter(emailToSubmit, storeSlug);
      setNewsletterSuccess(true);
      setNewsletterMessage(res.message);
      useToastStore.getState().showToast({
        title: "Subscribed to Equipment Updates",
        message: "We've dispatched your welcome catalog with new arrivals to " + emailToSubmit,
      });
    } catch (err) {
      setNewsletterError(err instanceof Error ? err.message : "Failed to subscribe. Please try again.");
    } finally {
      setNewsletterLoading(false);
    }
  };

  // New Arrivals Carousel Ref & Scroll state
  const newArrivalsRef = useRef<HTMLDivElement>(null);
  const [canScrollNewArrivalsLeft, setCanScrollNewArrivalsLeft] = useState(false);
  const [canScrollNewArrivalsRight, setCanScrollNewArrivalsRight] = useState(false);

  // Combine new arrivals with catalog products so there are plenty to scroll through
  const displayNewArrivals = useMemo(() => {
    const list = [...newArrivals];
    const seenIds = new Set(list.map((p) => p.id));
    for (const p of initialProducts) {
      if (list.length >= 20) break;
      if (!seenIds.has(p.id) && p.inStock) {
        list.push(p);
        seenIds.add(p.id);
      }
    }
    return list;
  }, [newArrivals, initialProducts]);

  const checkNewArrivalsScroll = useCallback(() => {
    if (!newArrivalsRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = newArrivalsRef.current;
    setCanScrollNewArrivalsLeft(scrollLeft > 5);
    setCanScrollNewArrivalsRight(scrollLeft + clientWidth < scrollWidth - 5);
  }, []);

  useEffect(() => {
    const el = newArrivalsRef.current;
    if (!el) return;
    checkNewArrivalsScroll();
    const timer = setTimeout(checkNewArrivalsScroll, 120);
    el.addEventListener("scroll", checkNewArrivalsScroll, { passive: true });
    window.addEventListener("resize", checkNewArrivalsScroll);
    return () => {
      clearTimeout(timer);
      el.removeEventListener("scroll", checkNewArrivalsScroll);
      window.removeEventListener("resize", checkNewArrivalsScroll);
    };
  }, [checkNewArrivalsScroll, displayNewArrivals]);

  const scrollNewArrivals = (direction: "left" | "right") => {
    if (!newArrivalsRef.current) return;
    const scrollAmount = newArrivalsRef.current.clientWidth * 0.75;
    newArrivalsRef.current.scrollBy({
      left: direction === "left" ? -scrollAmount : scrollAmount,
      behavior: "smooth",
    });
  };

  // Daily rotating index (13 days rotation cycle based on UTC calendar day)
  const dayIndex = useMemo(() => {
    const utcDays = Math.floor(Date.now() / (1000 * 60 * 60 * 24));
    return ((utcDays % 13) + 13) % 13;
  }, []);

  const powerToolBanner = DAILY_POWER_TOOL_BANNERS[dayIndex];
  const safetyBootBanner = DAILY_SAFETY_BOOT_BANNERS[dayIndex];

  const products = initialProducts;

  const catalogCategories = useMemo(() => {
    if (categories && categories.length > 0) {
      return categories;
    }

    // Derive categories from backend products when category summaries are unavailable.
    const map = new Map<string, { name: string; slug: string; count: number; image?: string }>();
    for (const p of products) {
      if (!p.category) continue;
      const raw = formatCategoryDisplayName(p.category.trim());
      const key = raw.toLowerCase();
      const slug = key.replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
      const existing = map.get(key);
      const prodImg = p.images?.[0] || null;
      if (existing) {
        existing.count += 1;
        if (!existing.image && prodImg) existing.image = prodImg;
      } else {
        map.set(key, {
          name: raw,
          slug,
          count: 1,
          image: prodImg || undefined,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [categories, products]);

  // Filtered & sorted catalog
  const filteredProducts = useMemo(() => {
    const result = [...products].filter((p) => {
      if (activeCategory !== "all" && !matchesCategory(p, activeCategory)) {
        return false;
      }
      if (selectedBadge && p.badge !== selectedBadge) {
        return false;
      }
      if (inStockOnly && !p.inStock) {
        return false;
      }
      if (p.price > maxPrice) {
        return false;
      }
      if (searchFilter) {
        const specTexts = p.specifications ? Object.entries(p.specifications).flat() : [];
        return smartSearchMatch(
          [
            p.name,
            p.sku,
            p.brand,
            p.model,
            p.category,
            p.subcategory,
            p.description,
            ...(p.tags ?? []),
            ...specTexts,
          ],
          searchFilter
        );
      }
      return true;
    });

    if (sortOption === "price-asc") {
      result.sort((a, b) => a.price - b.price);
    } else if (sortOption === "price-desc") {
      result.sort((a, b) => b.price - a.price);
    } else if (sortOption === "rating") {
      result.sort((a, b) => b.rating - a.rating);
    } else if (sortOption === "newest") {
      result.sort((a, b) => (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0));
    }

    return result;
  }, [products, activeCategory, selectedBadge, searchFilter, inStockOnly, maxPrice, sortOption]);

  const PRODUCTS_PER_PAGE = 24;
  const [currentPage, setCurrentPage] = useState<number>(1);
  const catalogGridRef = useRef<HTMLDivElement>(null);

  // Reset to first page whenever any filter or sorting option changes
  useEffect(() => {
    setCurrentPage(1);
  }, [activeCategory, selectedBadge, searchFilter, inStockOnly, maxPrice, sortOption]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PRODUCTS_PER_PAGE));
  const validPage = Math.min(currentPage, totalPages);

  const paginatedProducts = useMemo(() => {
    const start = (validPage - 1) * PRODUCTS_PER_PAGE;
    return filteredProducts.slice(start, start + PRODUCTS_PER_PAGE);
  }, [filteredProducts, validPage]);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    if (catalogGridRef.current) {
      catalogGridRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const isFiltering = catalogView || activeCategory !== "all" || Boolean(selectedBadge) || Boolean(searchFilter);

  return (
    <div className="min-h-screen bg-white font-sans">
      {/* Hero Carousel on Home */}
      {!isFiltering && <HeroCarousel products={products} />}

      {/* Trust Badges Strip */}
      <div className="bg-peach-xlight border-b border-peach-light">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-5 grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-5">
          {TRUST_BADGES.map((e) => (
            <div key={e.title} className="flex items-center gap-3">
              <div className="text-peach-dark flex-shrink-0">{e.icon}</div>
              <div>
                <p className="text-xs font-bold text-charcoal">{e.title}</p>
                <p className="text-[11px] text-charcoal-light leading-tight hidden md:block">
                  {e.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Filtered view or Full layout */}
      {isFiltering ? (
        <div className="min-h-screen bg-white">
          {/* Header Banner */}
          <div className="bg-peach-xlight border-b border-peach-light">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
              <p className="text-xs font-bold tracking-[0.2em] text-peach-dark uppercase mb-2">
                Oceanic Tools Monger Collection
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-charcoal break-words">
                {searchFilter
                  ? `Search: "${searchFilter}"`
                  : activeCategory !== "all"
                  ? `${activeCategory}`
                  : catalogView ? "All Products" : "All Equipment"}
              </h1>
              <p className="text-sm text-charcoal-light mt-2">
                {filteredProducts.length} {filteredProducts.length === 1 ? "product" : "products"}
              </p>
            </div>
          </div>

          {/* Shop Body with Sidebar */}
          <div className="max-w-7xl mx-auto w-full min-w-0 px-4 sm:px-6 py-8 flex gap-8">
            {/* Desktop Sidebar */}
            <aside className="w-60 flex-shrink-0 hidden lg:block">
              <div className="sticky top-24 space-y-8">
                {/* Categories */}
                <div>
                  <h3 className="font-semibold text-sm text-charcoal mb-3">
                    Categories
                  </h3>
                  <ul className="space-y-1">
                    <li>
                      <button
                        onClick={() => setActiveCategory("all")}
                        className={`w-full text-left text-sm px-3 py-2 rounded-lg transition-colors ${
                          activeCategory === "all"
                            ? "bg-peach-dark text-white font-semibold"
                            : "text-charcoal-light hover:bg-peach-xlight hover:text-charcoal"
                        }`}
                      >
                        All Products
                      </button>
                    </li>
                    {catalogCategories.map((cat) => (
                      <li key={cat.slug}>
                        <button
                          onClick={() => setActiveCategory(cat.name)}
                          className={`w-full text-left text-sm px-3 py-2 rounded-lg transition-colors flex justify-between items-center ${
                            isCategoryActive(cat.name, activeCategory)
                              ? "bg-peach-dark text-white font-semibold"
                              : "text-charcoal-light hover:bg-peach-xlight hover:text-charcoal"
                          }`}
                        >
                          <span>{cat.name}</span>
                          <span className="text-[11px] opacity-60 font-semibold">{cat.count}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Price Range Slider */}
                <div>
                  <h3 className="font-semibold text-sm text-charcoal mb-3">
                    Price Range
                  </h3>
                  <input
                    type="range"
                    min={0}
                    max={400000}
                    step={10000}
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(Number(e.target.value))}
                    className="w-full accent-peach-dark"
                  />
                  <div className="flex justify-between text-xs text-charcoal-light mt-1">
                    <span>₦0</span>
                    <span className="font-semibold text-peach-dark">
                      Up to ₦{maxPrice.toLocaleString("en-NG")}
                    </span>
                  </div>
                </div>

                {/* Availability */}
                <div>
                  <h3 className="font-semibold text-sm text-charcoal mb-3">
                    Availability
                  </h3>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inStockOnly}
                      onChange={(e) => setInStockOnly(e.target.checked)}
                      className="accent-peach-dark rounded"
                    />
                    <span className="text-sm text-charcoal-light">In Stock Only</span>
                  </label>
                </div>
              </div>
            </aside>

            {/* Main Products Grid Column */}
            <div className="flex-1 min-w-0">
              {/* Controls bar: mobile filters button + sort dropdown */}
              <div className="flex items-center justify-between mb-6 gap-3">
                <button
                  type="button"
                  onClick={() => setShowMobileFilters((prev) => !prev)}
                  className="lg:hidden flex items-center gap-2 px-4 py-2 border border-peach rounded-xl text-sm font-medium text-charcoal hover:bg-peach-xlight transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 4a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v2a1 1 0 0 1-.293.707l-6.414 6.414A1 1 0 0 0 14 13v5a1 1 0 0 1-.447.894l-4 2.5A1 1 0 0 1 8 20.5V13a1 1 0 0 0-.293-.707L1.293 5.707A1 1 0 0 1 1 5V4z" />
                  </svg>
                  <span>Filters</span>
                </button>

                <div className="flex items-center gap-2 ml-auto">
                  <span className="text-sm text-charcoal-light hidden sm:block">Sort by:</span>
                  <select
                    value={sortOption}
                    onChange={(e) => setSortOption(e.target.value)}
                    className="text-sm border border-peach-light rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-peach bg-white text-charcoal"
                  >
                    {SORT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Mobile Filters: Same 3 filters from desktop sidebar (Categories, Price, Availability) */}
              {showMobileFilters && (
                <div className="lg:hidden mb-6 p-4 rounded-2xl border border-peach-light bg-peach-xlight/50 space-y-4">
                  {/* Categories */}
                  <div>
                    <h3 className="font-semibold text-xs text-charcoal mb-2">
                      Categories
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setActiveCategory("all")}
                        className={`text-xs px-3 py-1.5 rounded-lg transition-colors ${
                          activeCategory === "all"
                            ? "bg-peach-dark text-white font-semibold"
                            : "bg-white border border-peach-light text-charcoal-light hover:bg-peach-xlight hover:text-charcoal"
                        }`}
                      >
                        All Products
                      </button>
                      {catalogCategories.map((cat) => (
                        <button
                          key={cat.slug}
                          type="button"
                          onClick={() => setActiveCategory(cat.name)}
                          className={`text-xs px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
                            isCategoryActive(cat.name, activeCategory)
                              ? "bg-peach-dark text-white font-semibold"
                              : "bg-white border border-peach-light text-charcoal-light hover:bg-peach-xlight hover:text-charcoal"
                          }`}
                        >
                          <span>{cat.name}</span>
                          <span className="text-[10px] opacity-60">({cat.count})</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Price Range */}
                  <div>
                    <h3 className="font-semibold text-xs text-charcoal mb-2">
                      Price Range
                    </h3>
                    <input
                      type="range"
                      min={0}
                      max={400000}
                      step={10000}
                      value={maxPrice}
                      onChange={(e) => setMaxPrice(Number(e.target.value))}
                      className="w-full accent-peach-dark"
                    />
                    <div className="flex justify-between text-xs text-charcoal-light mt-1">
                      <span>₦0</span>
                      <span className="font-semibold text-peach-dark">
                        Up to ₦{maxPrice.toLocaleString("en-NG")}
                      </span>
                    </div>
                  </div>

                  {/* Availability */}
                  <div>
                    <h3 className="font-semibold text-xs text-charcoal mb-2">
                      Availability
                    </h3>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={inStockOnly}
                        onChange={(e) => setInStockOnly(e.target.checked)}
                        className="accent-peach-dark rounded"
                      />
                      <span className="text-xs text-charcoal-light">In Stock Only</span>
                    </label>
                  </div>
                </div>
              )}

              {/* Empty state or Product grid */}
              <div ref={catalogGridRef} className="scroll-mt-24">
                {filteredProducts.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-24 text-center">
                    <div className="w-20 h-20 rounded-full bg-peach-xlight flex items-center justify-center mb-4">
                      <svg className="w-10 h-10 text-peach" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
                      </svg>
                    </div>
                    <h3 className="font-display text-xl font-bold text-charcoal mb-2">
                      No products found
                    </h3>
                    <p className="text-sm text-charcoal-light">
                      Try adjusting your filters or search terms.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
                      {paginatedProducts.map((p) => (
                        <StoreProductCard key={p.id} product={p} />
                      ))}
                    </div>

                    {/* Pagination Controls */}
                    {totalPages > 1 && (
                      <div className="mt-10 pt-6 border-t border-peach-light/70 flex flex-col sm:flex-row items-center justify-between gap-4">
                        <p className="text-xs text-charcoal-light font-medium order-2 sm:order-1">
                          Showing{" "}
                          <span className="font-bold text-charcoal">
                            {(validPage - 1) * PRODUCTS_PER_PAGE + 1}
                          </span>
                          {" – "}
                          <span className="font-bold text-charcoal">
                            {Math.min(validPage * PRODUCTS_PER_PAGE, filteredProducts.length)}
                          </span>{" "}
                          of <span className="font-bold text-charcoal">{filteredProducts.length}</span> equipment
                        </p>

                        <div className="flex items-center gap-1.5 order-1 sm:order-2">
                          {/* Previous Button */}
                          <button
                            type="button"
                            onClick={() => handlePageChange(validPage - 1)}
                            disabled={validPage === 1}
                            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-bold rounded-xl border border-peach-light/80 bg-white text-charcoal hover:bg-peach-xlight hover:text-peach-dark disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                            aria-label="Previous page"
                          >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                            </svg>
                            <span className="hidden sm:inline">Prev</span>
                          </button>

                          {/* Page Number Pills */}
                          {getPageNumbers(validPage, totalPages).map((p, idx) =>
                            p === "..." ? (
                              <span key={`ellipsis-${idx}`} className="px-1.5 text-xs text-charcoal-light font-bold select-none">
                                …
                              </span>
                            ) : (
                              <button
                                key={`page-${p}`}
                                type="button"
                                onClick={() => handlePageChange(Number(p))}
                                className={`min-w-9 h-9 px-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                                  validPage === p
                                    ? "bg-peach-dark text-white shadow-xs"
                                    : "border border-peach-light/80 bg-white text-charcoal hover:bg-peach-xlight hover:text-peach-dark"
                                }`}
                              >
                                {p}
                              </button>
                            )
                          )}

                          {/* Next Button */}
                          <button
                            type="button"
                            onClick={() => handlePageChange(validPage + 1)}
                            disabled={validPage === totalPages}
                            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-bold rounded-xl border border-peach-light/80 bg-white text-charcoal hover:bg-peach-xlight hover:text-peach-dark disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                            aria-label="Next page"
                          >
                            <span className="hidden sm:inline">Next</span>
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Shop by Category */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
            <div className="flex items-end justify-between mb-5 sm:mb-8">
              <div>
                <p className="text-xs font-bold tracking-[0.2em] text-peach-dark uppercase mb-2">
                  Shop by Category
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-charcoal">
                  Explore Our Equipment
                </h2>
              </div>
              <Link
                href="/store"
                className="text-sm font-semibold text-peach-dark hover:text-peach-deep underline underline-offset-2 hidden sm:block"
              >
                View All
              </Link>
            </div>

            <div className="-mx-4 flex gap-3 overflow-x-auto hide-scrollbar snap-x snap-mandatory px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-6">
              {catalogCategories.map((e) => (
                <button
                  key={e.slug}
                  type="button"
                  onClick={() => {
                    setActiveCategory(e.name);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="group relative aspect-[4/5] w-[44vw] max-w-[190px] flex-none snap-start overflow-hidden rounded-2xl bg-peach-xlight text-left transition-all duration-300 hover:shadow-xl cursor-pointer sm:aspect-[3/4] sm:w-auto sm:max-w-none"
                >
                  {e.image ? <img
                    src={e.image}
                    alt={e.name}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                  /> : <div aria-hidden="true" className="grid h-full w-full place-items-center bg-peach-xlight text-4xl font-semibold text-peach-dark">{e.name.slice(0, 1)}</div>}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
                  <div className="absolute bottom-0 left-0 right-0 p-3 sm:p-4 text-white">
                    <p className="font-display font-bold text-sm sm:text-base leading-tight">
                      {e.name}
                    </p>
                    <p className="text-[10px] sm:text-[11px] text-white/80 mt-1 font-medium">
                      {e.count} {e.count === 1 ? "product" : "products"}
                    </p>
                    <span className="inline-flex items-center gap-1 mt-2 text-[10px] font-bold tracking-wide text-peach uppercase opacity-0 group-hover:opacity-100 transition-opacity">
                      Explore <span>→</span>
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Trending Now */}
          <section className="bg-warm-gray py-10 sm:py-16">
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="flex items-end justify-between mb-5 sm:mb-8">
                <div>
                  <p className="text-xs font-bold tracking-[0.2em] text-peach-dark uppercase mb-2">
                    Curated Picks
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-charcoal">
                    Trending Now
                  </h2>
                </div>
                <Link
                  href="/store"
                  className="text-sm font-semibold text-peach-dark hover:text-peach-deep underline underline-offset-2 hidden sm:block"
                >
                  Shop All
                </Link>
              </div>

              {trendingProducts.length > 0 ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
                  {trendingProducts.map((p) => (
                    <StoreProductCard key={p.id} product={p} />
                  ))}
                </div>
              ) : initialProducts.length > 0 ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
                  {initialProducts.slice(0, 4).map((p) => (
                    <StoreProductCard key={p.id} product={p} />
                  ))}
                </div>
              ) : null}
            </div>
          </section>

          {/* Split Banners */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
            <div className="grid md:grid-cols-2 gap-4 sm:gap-6">
              {/* Banner 1: Complete Kit / Cordless Power Sets */}
              <div className="group relative overflow-hidden rounded-2xl sm:rounded-3xl min-h-72 sm:min-h-80 flex items-end p-6 sm:p-8 bg-charcoal shadow-xl">
                <img
                  src={powerToolBanner.local}
                  alt="Cordless Power Sets"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.src !== powerToolBanner.fallback) {
                      img.src = powerToolBanner.fallback;
                    }
                  }}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/15 rounded-2xl sm:rounded-3xl" />
                <div className="relative text-white z-10">
                  <p className="text-xs font-bold tracking-[0.2em] text-peach uppercase mb-2">
                    Complete Kit
                  </p>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold mb-3">
                    Cordless Power Sets
                  </h3>
                  <p className="text-white/80 text-sm mb-5 max-w-md">
                    Everything you need for industrial jobsites, in one box.
                  </p>
                  <Link
                    href="/store?category=power-tools"
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-peach-dark text-white rounded-full text-sm font-semibold hover:bg-peach-deep transition-all shadow-md hover:shadow-lg"
                  >
                    <span>Shop Power Tools</span>
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                    </svg>
                  </Link>
                </div>
              </div>

              {/* Banner 2: Certified Protection / Safety & Footwear */}
              <div className="group relative overflow-hidden rounded-2xl sm:rounded-3xl min-h-72 sm:min-h-80 flex items-end p-6 sm:p-8 bg-charcoal shadow-xl">
                <img
                  src={safetyBootBanner.local}
                  alt="Safety & Footwear"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.src !== safetyBootBanner.fallback) {
                      img.src = safetyBootBanner.fallback;
                    }
                  }}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/15 rounded-2xl sm:rounded-3xl" />
                <div className="relative text-white z-10">
                  <p className="text-xs font-bold tracking-[0.2em] text-peach uppercase mb-2">
                    Certified Protection
                  </p>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold mb-3">
                    Safety & Footwear
                  </h3>
                  <p className="text-white/80 text-sm mb-5 max-w-md">
                    Find your certified safety gear from our curated equipment inventory.
                  </p>
                  <Link
                    href="/store?category=safety-boots"
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-white/20 backdrop-blur-md text-white rounded-full text-sm font-semibold border border-white/30 hover:bg-white/35 transition-all shadow-md hover:shadow-lg"
                  >
                    <span>Shop Safety Boots</span>
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                    </svg>
                  </Link>
                </div>
              </div>
            </div>
          </section>

          {/* New Arrivals - Horizontal Scrolling Showcase */}
          <section className="bg-peach-xlight py-10 sm:py-16 overflow-hidden">
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="flex items-end justify-between mb-5 sm:mb-8">
                <div>
                  <p className="text-xs font-bold tracking-[0.2em] text-peach-dark uppercase mb-2">
                    Just In
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-charcoal">
                    New Arrivals
                  </h2>
                </div>

                <div className="flex items-center gap-3">
                  <Link
                    href="/store?badge=NEW"
                    className="text-sm font-semibold text-peach-dark hover:text-peach-deep underline underline-offset-2 hidden sm:block"
                  >
                    View All ({displayNewArrivals.length})
                  </Link>

                  {/* Header Arrow Controls */}
                  <div className="hidden sm:flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => scrollNewArrivals("left")}
                      disabled={!canScrollNewArrivalsLeft}
                      className="w-9 h-9 rounded-full bg-white border border-peach-light text-charcoal flex items-center justify-center hover:bg-peach-dark hover:text-white hover:border-peach-dark disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer shadow-2xs"
                      aria-label="Previous new arrivals"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollNewArrivals("right")}
                      disabled={!canScrollNewArrivalsRight}
                      className="w-9 h-9 rounded-full bg-white border border-peach-light text-charcoal flex items-center justify-center hover:bg-peach-dark hover:text-white hover:border-peach-dark disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer shadow-2xs"
                      aria-label="Next new arrivals"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>

              {displayNewArrivals.length > 0 ? (
                /* Carousel Container with Floating Left and Right Navigation Arrows */
                <div className="relative group/newarrivals">
                  {/* Floating Left Button */}
                  <button
                    type="button"
                    onClick={() => scrollNewArrivals("left")}
                    disabled={!canScrollNewArrivalsLeft}
                    className={`absolute -left-2 sm:-left-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/95 backdrop-blur-xs border border-peach-light/90 text-charcoal flex items-center justify-center shadow-md hover:bg-peach-dark hover:text-white hover:border-peach-dark hover:scale-105 active:scale-95 transition-all cursor-pointer ${
                      canScrollNewArrivalsLeft
                        ? "opacity-100 pointer-events-auto"
                        : "opacity-0 pointer-events-none"
                    }`}
                    aria-label="Scroll left to see more new arrivals"
                  >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                    </svg>
                  </button>

                  {/* Horizontal Carousel Track */}
                  <div
                    ref={newArrivalsRef}
                    className="-mx-4 flex gap-3.5 sm:gap-5 overflow-x-auto hide-scrollbar snap-x snap-mandatory px-4 pb-3 sm:mx-0 sm:px-0 scroll-smooth"
                  >
                    {displayNewArrivals.map((p) => (
                      <div
                        key={p.id}
                        className="w-[68vw] max-w-[240px] min-[480px]:w-[46vw] sm:w-[38vw] sm:max-w-[270px] md:w-[28vw] md:max-w-[280px] lg:w-[calc(25%-15px)] flex-none snap-start flex flex-col"
                      >
                        <StoreProductCard product={p} />
                      </div>
                    ))}
                  </div>

                  {/* Floating Right Button */}
                  <button
                    type="button"
                    onClick={() => scrollNewArrivals("right")}
                    disabled={!canScrollNewArrivalsRight}
                    className={`absolute -right-2 sm:-right-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/95 backdrop-blur-xs border border-peach-light/90 text-charcoal flex items-center justify-center shadow-md hover:bg-peach-dark hover:text-white hover:border-peach-dark hover:scale-105 active:scale-95 transition-all cursor-pointer ${
                      canScrollNewArrivalsRight
                        ? "opacity-100 pointer-events-auto"
                        : "opacity-0 pointer-events-none"
                    }`}
                    aria-label="Scroll right to see more new arrivals"
                  >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                    </svg>
                  </button>
                </div>
              ) : (
                <p className="text-sm text-charcoal-light">No published products yet.</p>
              )}
            </div>
          </section>

          {/* Why Shop With Oceanic Tools Monger? */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
            <div className="text-center mb-12">
              <p className="text-xs font-bold tracking-[0.2em] text-peach-dark uppercase mb-3">
                Our Promise
              </p>
              <h2 className="font-display text-2xl sm:text-4xl font-bold text-charcoal">
                Why Shop With Oceanic Tools Monger?
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-8">
              {TRUST_BADGES.map((e) => (
                <div key={e.title} className="text-center group">
                  <div className="w-16 h-16 rounded-2xl bg-peach-light text-peach-dark flex items-center justify-center mx-auto mb-4 group-hover:bg-peach-dark group-hover:text-white transition-all duration-300">
                    {e.icon}
                  </div>
                  <h3 className="font-display font-bold text-lg text-charcoal mb-2">
                    {e.title}
                  </h3>
                  <p className="text-sm text-charcoal-light leading-relaxed">
                    {e.desc}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Stay in the Loop (Newsletter) */}
          <section className="bg-charcoal text-white py-16">
            <div className="max-w-2xl mx-auto px-4 sm:px-6 text-center">
              <p className="text-xs font-bold tracking-[0.25em] text-peach uppercase mb-4">
                Stay in the Loop
              </p>
              <h2 className="font-display text-2xl sm:text-4xl font-bold mb-4">
                Equipment Updates & Exclusive Offers
              </h2>
              <p className="text-white/60 text-base mb-8">
                Get new arrivals, equipment guides, and exclusive discounts delivered directly to your inbox.
              </p>

              {newsletterSuccess ? (
                <div className="bg-emerald-950/60 border border-emerald-500/40 rounded-2xl p-6 max-w-md mx-auto text-center space-y-2.5 animate-in fade-in zoom-in-95 duration-200">
                  <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xl font-bold mx-auto border border-emerald-500/30">
                    ✓
                  </div>
                  <h3 className="font-display text-lg font-bold text-white">You&apos;re Subscribed!</h3>
                  <p className="text-white/80 text-xs sm:text-sm leading-relaxed">
                    {newsletterMessage || "We've sent a welcome catalog with our latest equipment updates directly to your inbox."}
                  </p>
                  <p className="text-[11px] text-white/40 pt-1">
                    Watch for new arrival drops, tool guides, and restocks.
                  </p>
                </div>
              ) : (
                <>
                  <form className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto" onSubmit={handleNewsletterSubmit}>
                    <input
                      type="email"
                      value={newsletterEmail}
                      onChange={(e) => {
                        setNewsletterEmail(e.target.value);
                        if (newsletterError) setNewsletterError("");
                      }}
                      disabled={newsletterLoading}
                      placeholder="Enter your email address"
                      required
                      className="flex-1 px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder-white/40 text-sm focus:outline-none focus:ring-2 focus:ring-peach disabled:opacity-50"
                    />
                    <button
                      type="submit"
                      disabled={newsletterLoading}
                      className="px-6 py-3 bg-peach-dark text-white rounded-xl text-sm font-semibold hover:bg-peach-deep transition-colors whitespace-nowrap disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                    >
                      {newsletterLoading ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          <span>Subscribing…</span>
                        </>
                      ) : (
                        "Subscribe"
                      )}
                    </button>
                  </form>
                  {newsletterError && (
                    <p className="text-xs text-rose-400 mt-3 font-medium animate-in fade-in">
                      {newsletterError}
                    </p>
                  )}
                  <p className="text-xs text-white/30 mt-4">
                    No spam. Unsubscribe anytime.
                  </p>
                </>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
