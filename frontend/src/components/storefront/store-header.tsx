"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useStoreCart } from "@/stores/store-cart.store";
import { useCustomerAuth } from "@/stores/customer-auth.store";
import { useStoreWishlist } from "@/stores/store-wishlist.store";
import { CustomerProfileDropdown } from "./customer-profile-dropdown";
import { AdminUiIcon } from "@/components/admin-ui-icon";
import { FourDotLoader } from "@/components/four-dot-loader";

const CATEGORY_LINKS = [
  { label: "Power Tools", href: `/store?${new URLSearchParams({ category: "Power Tools" })}` },
  { label: "Saws & Cutters", href: `/store?${new URLSearchParams({ category: "Saw & Cutting Tools" })}` },
  { label: "Safety & Boots", href: `/store?${new URLSearchParams({ category: "Safety & Boots" })}` },
  { label: "Fasteners & Nails", href: `/store?${new URLSearchParams({ category: "Fasteners & Nails" })}` },
  { label: "New Arrivals", href: `/store?${new URLSearchParams({ badge: "NEW" })}` },
];
const NAV_LINKS = [{ label: "Shop", href: "/store" }, ...CATEGORY_LINKS];

export interface StoreHeaderProps {
  branches?: any[];
  storeSlug?: string;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  selectedCategory?: string;
  onCategorySelect?: (c: string) => void;
}

export function StoreHeader({}: StoreHeaderProps = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { items, setDrawerOpen } = useStoreCart();
  const { customer, logout } = useCustomerAuth();
  const wishlistCount = useStoreWishlist((state) => state.count);

  useEffect(() => {
    useStoreWishlist.getState().fetchWishlistIds();
  }, []);
  
  // Initialize search state from URL
  const initialSearch = searchParams.get("search") || "";
  const [isScrolled, setIsScrolled] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(!!initialSearch);
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [isSearching, setIsSearching] = useState(!!initialSearch);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    // Sync state if URL search changes externally
    const currentSearch = searchParams.get("search") || "";
    setSearchQuery(currentSearch);
    setIsSearching(!!currentSearch);
    setIsSearchOpen(!!currentSearch);
  }, [searchParams]);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 40);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const totalItemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const isCurrentLink = (href: string) => {
    const [path, query = ""] = href.split("?");
    if (pathname !== path) return false;
    const params = new URLSearchParams(query);
    if (!query) return searchParams.size === 0;
    return Array.from(params.entries()).every(([key, value]) => searchParams.get(key) === value);
  };

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 40);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchQuery(value);
    
    // Immediate local update
    if (value.trim()) {
      setIsSearching(true);
      router.push(`/store?search=${encodeURIComponent(value.trim())}`);
    } else {
      setIsSearching(false);
      router.push("/store");
    }
  };

  const cancelSearch = () => {
    setIsSearchOpen(false);
    setSearchQuery("");
    setIsSearching(false);
    router.push("/store");
  };

  // Lock body scroll when mobile menu is open
  useEffect(() => {
    if (isMobileMenuOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isMobileMenuOpen]);

  // Close mobile menu on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsMobileMenuOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <>
      {/* Announcement Bar */}
      <div className="overflow-hidden bg-charcoal py-2 text-white font-medium" role="region" aria-label="Store announcement">
        <div className="announcement-marquee-track flex w-max whitespace-nowrap text-xs tracking-wide">
          <span className="px-6">Free delivery on orders over ₦100,000 &nbsp;•&nbsp; Secure payment &nbsp;•&nbsp; Shop authentic industrial tools with Oceanic Tools Monger</span>
          <span className="px-6" aria-hidden="true">Free delivery on orders over ₦100,000 &nbsp;•&nbsp; Secure payment &nbsp;•&nbsp; Shop authentic industrial tools with Oceanic Tools Monger</span>
        </div>
      </div>

      {/* Main Header */}
      <header
        className={`sticky top-0 z-[70] bg-white transition-shadow duration-300 ${
          isScrolled ? "shadow-md" : "border-b border-peach-light"
        }`}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-4 h-16 flex items-center gap-2 sm:gap-4">
          {/* Logo with public folder image */}
          <Link href="/" className="min-w-0 shrink flex items-center gap-1.5 sm:gap-2 group sm:mr-4">
            <img
              src="/oceantoolslogo.png"
              alt="Oceanic Tools Monger"
              className="h-9 max-w-[44px] min-[380px]:h-10 min-[380px]:max-w-none sm:h-11 md:h-12 w-auto object-contain shrink-0 transition-transform duration-200 group-hover:scale-105"
            />
            <div className="flex min-w-0 flex-col justify-center">
              <span className="whitespace-nowrap font-display text-lg min-[380px]:text-xl sm:text-2xl md:text-[26px] font-black tracking-tight text-charcoal leading-none">
                Oceanic
              </span>
              <span className="whitespace-nowrap text-[8px] min-[380px]:text-[9px] sm:text-[10px] md:text-[11px] font-bold uppercase tracking-[0.18em] min-[380px]:tracking-[0.22em] text-peach-dark font-sans leading-none mt-1">
                Tools Monger
              </span>
            </div>
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden lg:flex items-center gap-1 flex-1">
            {NAV_LINKS.map((link) => {
              const active = isCurrentLink(link.href);
              return (
                <Link
                  key={link.label}
                  href={link.href}
                  className={`px-3 py-2 text-sm font-medium rounded-lg transition-colors duration-150 whitespace-nowrap ${
                    active
                      ? "text-peach-dark bg-peach-xlight font-semibold"
                      : "text-charcoal-light hover:text-peach-dark hover:bg-peach-xlight"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Action Icons */}
          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1 ml-auto">
            {/* Search */}
            <button
              type="button"
              onClick={() => setIsSearchOpen((prev) => !prev)}
              className="p-2 text-charcoal hover:text-peach-dark hover:bg-peach-xlight rounded-lg transition-colors"
              aria-label={isSearchOpen ? "Close search" : "Open search"}
            >
              {isSearchOpen ? (
                <AdminUiIcon name="close" size={20} />
              ) : (
                <AdminUiIcon name="search" size={20} />
              )}
            </button>

            {/* Track Order */}
            <Link
              href="/track-order"
              className="p-2 text-charcoal hover:text-peach-dark hover:bg-peach-xlight rounded-lg transition-colors hidden sm:block"
              aria-label="Track Order"
              title="Track Order"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 0 1-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 0 0-3.213-9.193 2.056 2.056 0 0 0-1.58-.86H14.25M16.5 18.75h-2.25m0-11.25V3.75m0 3.75h3.75m-3.75 0V18.75m-6.75-9.75h6.75" />
              </svg>
            </Link>

            {/* Wishlist */}
            <Link
              href="/wishlist"
              className="relative p-2 text-charcoal hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-colors hidden sm:block"
              aria-label="Wishlist"
              title="My Wishlist"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"
                />
              </svg>
              {wishlistCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center shadow-xs">
                  {wishlistCount > 9 ? "9+" : wishlistCount}
                </span>
              )}
            </Link>

            {/* Cart Button */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="relative p-2 text-charcoal hover:text-peach-dark hover:bg-peach-xlight rounded-lg transition-colors"
              aria-label="Cart"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0" />
              </svg>
              {totalItemCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-peach-dark text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                  {totalItemCount > 9 ? "9+" : totalItemCount}
                </span>
              )}
            </button>

            {/* Customer Account & Profile Dropdown (Desktop) */}
            <div className="hidden lg:block"><CustomerProfileDropdown /></div>

            {/* Mobile Account Button (Opens Mobile Menu to Account section) */}
            <button
              type="button"
              className="lg:hidden flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-peach-xlight transition-colors"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Open account menu"
            >
              {customer?.avatarUrl ? (
                <img src={customer.avatarUrl} alt={customer.name || "Customer"} className="h-7 w-7 rounded-full object-cover ring-2 ring-peach/50" />
              ) : customer ? (
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-peach-dark text-xs font-bold text-white shadow-xs">
                  {(customer.name || customer.email || "C").charAt(0).toUpperCase()}
                </span>
              ) : (
                <svg className="h-5 w-5 text-charcoal hover:text-peach-dark" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
                </svg>
              )}
            </button>

            {/* Mobile Hamburger Menu Button */}
            <button
              type="button"
              className="lg:hidden shrink-0 p-2 text-charcoal hover:text-peach-dark hover:bg-peach-xlight rounded-lg transition-colors"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              aria-label={isMobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={isMobileMenuOpen}
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                {isMobileMenuOpen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
                )}
              </svg>
            </button>
          </div>
        </div>

        {/* Collapsible Search */}
        {isSearchOpen && (
          <div className="border-t border-peach-light bg-cream px-4 py-3">
            <div className="max-w-2xl mx-auto flex gap-2">
              <div className="relative flex-1">
                <input
                  autoFocus
                  value={searchQuery}
                  onChange={handleSearchChange}
                  placeholder={isSearching ? "Searching..." : "Search for tools, brands…"}
                  className="w-full px-4 py-2.5 rounded-xl border border-peach/40 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-peach"
                />
                {isSearching && (
                  <div className="absolute right-3 top-2.5">
                    <FourDotLoader />
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={cancelSearch}
                className="px-3 py-2.5 bg-white text-charcoal rounded-xl border border-peach-light hover:bg-rose-50 hover:text-rose-600 transition-colors"
                aria-label="Cancel search"
              >
                <AdminUiIcon name="close" size={20} />
              </button>
            </div>
          </div>
        )}

        {/* Mobile Navigation Drawer - Highest Z-Index (z-[99999]) */}
        <div
          className={`lg:hidden fixed inset-0 z-[99999] transition-[background-color,visibility] duration-300 ${
            isMobileMenuOpen
              ? "visible bg-charcoal/60 backdrop-blur-xs"
              : "invisible pointer-events-none bg-transparent"
          }`}
          aria-hidden={!isMobileMenuOpen}
          onClick={() => setIsMobileMenuOpen(false)}
        >
          <nav
            className={`fixed right-0 top-0 bottom-0 z-[100000] flex h-full w-[88vw] max-w-sm flex-col bg-white shadow-2xl transition-transform duration-300 ease-out ${
              isMobileMenuOpen ? "translate-x-0" : "translate-x-full"
            }`}
            aria-label="Mobile navigation"
            aria-hidden={!isMobileMenuOpen}
            onClick={(event) => event.stopPropagation()}
          >
            {/* Drawer Top Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-peach-light/60 bg-cream/70">
              <Link
                href="/"
                onClick={() => setIsMobileMenuOpen(false)}
                className="flex items-center gap-2 group"
              >
                <img
                  src="/oceantoolslogo.png"
                  alt="Oceanic Tools"
                  className="h-9 w-auto object-contain"
                />
                <div className="flex flex-col">
                  <span className="font-display text-lg font-black tracking-tight text-charcoal leading-none">
                    Oceanic
                  </span>
                  <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-peach-dark font-sans leading-none mt-0.5">
                    Tools Monger
                  </span>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-2 rounded-xl text-charcoal hover:text-peach-dark hover:bg-peach-xlight transition-colors"
                aria-label="Close menu"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Drawer Scrollable Content */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
              {/* Main Store Pages */}
              <div>
                <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-charcoal-light/70 mb-2">
                  Navigation
                </p>
                <div className="space-y-1">
                  {/* Home */}
                  <Link
                    href="/"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      pathname === "/"
                        ? "border-peach-light bg-peach-xlight text-peach-dark"
                        : "border-transparent text-charcoal hover:border-peach-light hover:bg-peach-xlight hover:text-peach-dark"
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 shadow-2xs">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="m2.25 12 8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
                      </svg>
                    </div>
                    <span>Home</span>
                  </Link>

                  {/* Shop All Equipment */}
                  <Link
                    href="/store"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      pathname === "/store" && searchParams.size === 0
                        ? "border-peach-light bg-peach-xlight text-peach-dark"
                        : "border-transparent text-charcoal hover:border-peach-light hover:bg-peach-xlight hover:text-peach-dark"
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-orange-50 text-peach-dark flex items-center justify-center shrink-0 shadow-2xs">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 21v-7.5a.75.75 0 0 1 .75-.75h3a.75.75 0 0 1 .75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.349M3.75 21V9.349m0 0a3.001 3.001 0 0 0 3.75-.614A2.993 2.993 0 0 0 9.75 9.75c.896 0 1.7-.393 2.25-1.015a2.993 2.993 0 0 0 2.25 1.015c.896 0 1.7-.393 2.25-1.015a3.001 3.001 0 0 0 3.75.614m-16.5 0a3.004 3.004 0 0 1-.621-4.72l1.626-1.85A3 3 0 0 1 10.472 2h3.056a3 3 0 0 1 2.217 1.014l1.626 1.85c.983 1.118.72 2.875-.621 4.72" />
                      </svg>
                    </div>
                    <span>Shop All</span>
                  </Link>

                  {/* Track Order */}
                  <Link
                    href="/track-order"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      pathname === "/track-order"
                        ? "border-peach-light bg-peach-xlight text-peach-dark"
                        : "border-transparent text-charcoal hover:border-peach-light hover:bg-peach-xlight hover:text-peach-dark"
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center shrink-0 shadow-2xs">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 0 1-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 0 0-3.213-9.193 2.056 2.056 0 0 0-1.58-.86H14.25M16.5 18.75h-2.25m0-11.25V3.75m0 3.75h4.125c.621 0 1.125.504 1.125 1.125V12m-5.25-4.5H3.375A1.125 1.125 0 0 0 2.25 8.625v5.625" />
                      </svg>
                    </div>
                    <span>Track Order</span>
                  </Link>

                  {/* Wishlist */}
                  <Link
                    href="/wishlist"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      pathname === "/wishlist"
                        ? "border-peach-light bg-peach-xlight text-peach-dark"
                        : "border-transparent text-charcoal hover:border-peach-light hover:bg-peach-xlight hover:text-peach-dark"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-500 flex items-center justify-center shrink-0 shadow-2xs">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                        </svg>
                      </div>
                      <span>Wishlist</span>
                    </div>
                    {wishlistCount > 0 && (
                      <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-rose-100 text-rose-600">
                        {wishlistCount}
                      </span>
                    )}
                  </Link>

                  {/* Shopping Cart */}
                  <Link
                    href="/cart"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      pathname === "/cart"
                        ? "border-peach-light bg-peach-xlight text-peach-dark"
                        : "border-transparent text-charcoal hover:border-peach-light hover:bg-peach-xlight hover:text-peach-dark"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 shadow-2xs">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                        </svg>
                      </div>
                      <span>Cart</span>
                    </div>
                    {totalItemCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-peach-dark text-white text-xs font-bold">
                        {totalItemCount}
                      </span>
                    )}
                  </Link>

                  {/* Checkout */}
                  <Link
                    href="/checkout"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      pathname === "/checkout"
                        ? "border-peach-light bg-peach-xlight text-peach-dark"
                        : "border-transparent text-charcoal hover:border-peach-light hover:bg-peach-xlight hover:text-peach-dark"
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 shadow-2xs">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15A2.25 2.25 0 0 0 2.25 6.75v10.5A2.25 2.25 0 0 0 4.5 19.5Z" />
                      </svg>
                    </div>
                    <span>Checkout</span>
                  </Link>
                </div>
              </div>

              {/* Equipment Categories (Same as Desktop Header Links) */}
              <div>
                <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-charcoal-light/70 mb-2">
                  Categories
                </p>
                <div className="space-y-1">
                  {/* Power Tools */}
                  <Link
                    href={`/store?${new URLSearchParams({ category: "Power Tools" })}`}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      searchParams.get("category") === "Power Tools"
                        ? "border-peach-light bg-peach-xlight text-peach-dark"
                        : "border-transparent text-charcoal hover:border-peach-light hover:bg-peach-xlight hover:text-peach-dark"
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-amber-100/70 text-amber-700 flex items-center justify-center shrink-0 shadow-2xs">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
                      </svg>
                    </div>
                    <span>Power Tools</span>
                  </Link>

                  {/* Saws & Cutters */}
                  <Link
                    href={`/store?${new URLSearchParams({ category: "Saw & Cutting Tools" })}`}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      searchParams.get("category") === "Saw & Cutting Tools"
                        ? "border-peach-light bg-peach-xlight text-peach-dark"
                        : "border-transparent text-charcoal hover:border-peach-light hover:bg-peach-xlight hover:text-peach-dark"
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0 shadow-2xs">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <circle cx="12" cy="12" r="8" strokeDasharray="3 3" />
                        <circle cx="12" cy="12" r="2.5" />
                      </svg>
                    </div>
                    <span>Saws & Cutters</span>
                  </Link>

                  {/* Safety & Boots */}
                  <Link
                    href={`/store?${new URLSearchParams({ category: "Safety & Boots" })}`}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      searchParams.get("category") === "Safety & Boots"
                        ? "border-peach-light bg-peach-xlight text-peach-dark"
                        : "border-transparent text-charcoal hover:border-peach-light hover:bg-peach-xlight hover:text-peach-dark"
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0 shadow-2xs">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" />
                      </svg>
                    </div>
                    <span>Safety & Boots</span>
                  </Link>

                  {/* Fasteners & Nails */}
                  <Link
                    href={`/store?${new URLSearchParams({ category: "Fasteners & Nails" })}`}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      searchParams.get("category") === "Fasteners & Nails"
                        ? "border-peach-light bg-peach-xlight text-peach-dark"
                        : "border-transparent text-charcoal hover:border-peach-light hover:bg-peach-xlight hover:text-peach-dark"
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 shadow-2xs">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M11.42 15.17 17.25 21A2.652 2.652 0 0 0 21 17.25l-5.877-5.877M11.42 15.17l2.496-3.03c.317-.384.74-.626 1.208-.766M11.42 15.17l-4.655 5.653a2.548 2.548 0 1 1-3.586-3.586l6.837-5.63" />
                      </svg>
                    </div>
                    <span>Fasteners & Nails</span>
                  </Link>

                  {/* New Arrivals */}
                  <Link
                    href={`/store?${new URLSearchParams({ badge: "NEW" })}`}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      searchParams.get("badge") === "NEW"
                        ? "border-peach-light bg-peach-xlight text-peach-dark"
                        : "border-transparent text-charcoal hover:border-peach-light hover:bg-peach-xlight hover:text-peach-dark"
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-fuchsia-50 text-fuchsia-600 flex items-center justify-center shrink-0 shadow-2xs">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" />
                      </svg>
                    </div>
                    <span>New Arrivals</span>
                  </Link>
                </div>
              </div>

              {/* Customer Account Section (Matching Desktop Dropdown) */}
              <div>
                <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-charcoal-light/70 mb-2">
                  Account
                </p>
                {customer ? (
                  <div className="space-y-1">
                    {/* User Card */}
                    <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200/60 mb-2">
                      <div className="w-9 h-9 rounded-full bg-peach-dark text-white font-bold text-xs flex items-center justify-center shrink-0">
                        {customer.avatarUrl ? (
                          <img src={customer.avatarUrl} alt="" className="w-full h-full rounded-full object-cover" />
                        ) : (
                          <span>{(customer.name || customer.email || "C").charAt(0).toUpperCase()}</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-charcoal truncate">{customer.name || "Customer"}</p>
                        <p className="text-[11px] text-charcoal-light truncate">{customer.email}</p>
                      </div>
                    </div>

                    <Link
                      href="/account?tab=orders"
                      onClick={() => setIsMobileMenuOpen(false)}
                      className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors ${
                        isCurrentLink("/account?tab=orders")
                          ? "border-peach-light bg-peach-xlight text-peach-dark"
                          : "border-transparent text-charcoal hover:border-peach-light hover:bg-peach-xlight hover:text-peach-dark"
                      }`}
                    >
                      <div className="w-8 h-8 rounded-lg bg-peach-xlight text-peach-dark flex items-center justify-center shrink-0 shadow-2xs">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                        </svg>
                      </div>
                      <span>Purchases</span>
                    </Link>

                    <Link
                      href="/account?tab=statement"
                      onClick={() => setIsMobileMenuOpen(false)}
                      className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors ${
                        isCurrentLink("/account?tab=statement")
                          ? "border-peach-light bg-peach-xlight text-peach-dark"
                          : "border-transparent text-charcoal hover:border-peach-light hover:bg-peach-xlight hover:text-peach-dark"
                      }`}
                    >
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 shadow-2xs">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                      </div>
                      <span>Account Statement</span>
                    </Link>

                    <Link
                      href="/account?tab=profile"
                      onClick={() => setIsMobileMenuOpen(false)}
                      className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors ${
                        isCurrentLink("/account?tab=profile")
                          ? "border-peach-light bg-peach-xlight text-peach-dark"
                          : "border-transparent text-charcoal hover:border-peach-light hover:bg-peach-xlight hover:text-peach-dark"
                      }`}
                    >
                      <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 shadow-2xs">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                      </div>
                      <span>Profile Settings</span>
                    </Link>

                    <button
                      type="button"
                      onClick={async () => {
                        setIsMobileMenuOpen(false);
                        await logout();
                        router.push("/account");
                      }}
                      className="mt-2 flex w-full items-center gap-3 rounded-xl border border-transparent px-3.5 py-2.5 text-left text-sm font-semibold text-rose-600 transition-colors hover:border-rose-100 hover:bg-rose-50"
                    >
                      <div className="w-8 h-8 rounded-lg bg-rose-100/80 flex items-center justify-center shrink-0 text-rose-600 shadow-2xs">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                        </svg>
                      </div>
                      <span>Sign Out</span>
                    </button>
                  </div>
                ) : (
                  <div>
                    <Link
                      href="/account"
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="flex items-center justify-center gap-2 rounded-xl border border-peach-light bg-peach-xlight px-3.5 py-3 text-center text-sm font-bold text-peach-dark hover:bg-peach hover:text-charcoal transition-colors"
                    >
                      <div className="w-7 h-7 rounded-lg bg-peach text-white flex items-center justify-center shrink-0">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
                        </svg>
                      </div>
                      <span>Sign In / Register</span>
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </nav>
        </div>
      </header>
    </>
  );
}
