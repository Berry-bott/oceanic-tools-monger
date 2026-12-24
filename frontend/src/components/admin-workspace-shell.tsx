"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useQuery } from "@tanstack/react-query";
import { AdminNavIcon } from "@/components/admin-nav-icon";
import { useMarkNotificationRead } from "@/hooks/mutations/use-mark-notification-read";
import { apiRequest } from "@/lib/api";
import { signOut } from "@/services/auth/auth.service";
import { usePosCartStore } from "@/stores/pos-cart.store";
import { useBranchStore } from "@/stores/branch.store";
import { useCurrentUser } from "@/hooks/queries/use-current-user";
import { useBranches } from "@/hooks/queries/use-branches";
import { AdminPageEntrance } from "@/components/admin-motion";
import { AdminEmptyState } from "@/components/admin-empty-state";

const navigation: { section: string; label: string; href: string; access?: "owner" | "senior" | "staff"; icon: string }[] = [
  { section: "Sell", label: "Overview", href: "/admin", access: "owner", icon: "home" },
  { section: "Sell", label: "Point of sale", href: "/admin/sales", access: "staff", icon: "sales" },
  { section: "Sell", label: "Receipt queue", href: "/admin/receipts", access: "staff", icon: "sales" },
  { section: "Sell", label: "Installments", href: "/admin/sales/installments", access: "senior", icon: "installments" },
  { section: "Sell", label: "Returns", href: "/admin/sales/returns", access: "senior", icon: "sales" },
  { section: "Inventory", label: "Products", href: "/admin/products", access: "senior", icon: "products" },
  { section: "Inventory", label: "Stock", href: "/admin/inventory", access: "senior", icon: "inventory" },
  { section: "Inventory", label: "Receive stock", href: "/admin/purchasing", access: "senior", icon: "purchasing" },
  { section: "Customers", label: "Customers", href: "/admin/customers", access: "staff", icon: "customers" },
  { section: "Customers", label: "Creditors", href: "/admin/creditors", access: "senior", icon: "creditors" },
  { section: "Customers", label: "Notes", href: "/admin/notes", access: "staff", icon: "notes" },
  { section: "Customers", label: "Online orders", href: "/admin/orders", access: "senior", icon: "orders" },
  { section: "Money", label: "Money & reports", href: "/admin/finance", access: "owner", icon: "finance" },
  { section: "Money", label: "Expenses", href: "/admin/expenses", access: "owner", icon: "expenses" },
  { section: "Money", label: "Reports", href: "/admin/reports", access: "owner", icon: "reports" },
  { section: "Manage", label: "Notifications", href: "/admin/notifications", access: "owner", icon: "notifications" },
  { section: "Manage", label: "Staff", href: "/admin/staff", access: "owner", icon: "settings" },
  { section: "Manage", label: "Audit history", href: "/admin/audit-logs", access: "owner", icon: "settings" },
  { section: "Manage", label: "Settings", href: "/admin/settings", access: "owner", icon: "settings" },
  { section: "Manage", label: "Hardware & printing", href: "/admin/printing", access: "owner", icon: "settings" },
  { section: "Manage", label: "Change password", href: "/admin/change-password", access: "owner", icon: "lock" },
];

export function AdminWorkspaceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const currentUserQuery = useCurrentUser();
  const branchesQuery = useBranches<{ id: string; name: string; isDefault: boolean }>(Boolean(currentUserQuery.data?.user));
  const selectedBranchId = useBranchStore((state) => state.selectedBranchId);
  const branchSelectionInitialized = useBranchStore((state) => state.branchSelectionInitialized);
  const setSelectedBranchId = useBranchStore((state) => state.setSelectedBranchId);
  const initializeBranchSelection = useBranchStore((state) => state.initializeBranchSelection);
  const branches = branchesQuery.data?.data ?? [];
  const onlineReturnBadgeQuery = useQuery({
    queryKey: ["online-orders", "return-count", selectedBranchId],
    queryFn: () => apiRequest<{ data: { count: number } }>(`/online-orders/return-count${selectedBranchId ? `?branchId=${encodeURIComponent(selectedBranchId)}` : ""}`),
    enabled: currentUserQuery.data?.user.role === "OWNER" || (currentUserQuery.data?.user.role === "STAFF" && currentUserQuery.data.user.staffAccessRole === "SENIOR_STAFF"),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  const onlineReturnCount = onlineReturnBadgeQuery.data?.data.count ?? 0;
  const notificationsQuery = useQuery({
    queryKey: ["workspace-notifications"],
    queryFn: () => apiRequest<{ data: { id: string; title: string; message: string; createdAt: string; readAt: string | null }[]; unreadCount: number }>("/notifications"),
    enabled: currentUserQuery.data?.user.role === "OWNER",
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  });
  const stockAlertsQuery = useQuery({
    queryKey: ["inventory", "sidebar-alert-count", selectedBranchId],
    queryFn: () => apiRequest<{ summary: { lowStockCount: number; outOfStockCount: number } }>(`/inventory/summary${selectedBranchId ? `?branchId=${encodeURIComponent(selectedBranchId)}` : ""}`),
    enabled: currentUserQuery.data?.user.role === "OWNER" || (currentUserQuery.data?.user.role === "STAFF" && currentUserQuery.data.user.staffAccessRole === "SENIOR_STAFF"),
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  });
  const stockAlertCount = (stockAlertsQuery.data?.summary?.lowStockCount ?? 0) + (stockAlertsQuery.data?.summary?.outOfStockCount ?? 0);
  const markNotificationRead = useMarkNotificationRead();
  const user = currentUserQuery.data?.user;
  const isStaff = user?.role === "STAFF";
  const isOwner = user?.role === "OWNER";
  const isSenior = user?.staffAccessRole === "SENIOR_STAFF";

  useEffect(() => {
    if (!user || !branches.length) return;
    if (user.role === "STAFF") {
      if (user.branchId && selectedBranchId !== user.branchId) setSelectedBranchId(user.branchId);
      return;
    }
    if (!branchSelectionInitialized) {
      initializeBranchSelection(branches.find((branch) => branch.isDefault)?.id ?? branches[0].id);
    }
  }, [user, branches, selectedBranchId, branchSelectionInitialized, setSelectedBranchId, initializeBranchSelection]);
  const visibleNavigation = navigation.filter((item) => item.access === "owner" ? isOwner : item.access === "senior" ? isOwner || isSenior : item.access === "staff" ? isOwner || isStaff : true);
  const navigationSections = Array.from(new Set(visibleNavigation.map((item) => item.section)));
  const homeHref = isStaff ? "/staff/sales" : "/admin";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const isNavigationItemActive = (item: (typeof navigation)[number]) => {
    const normalizedPath = pathname.startsWith("/staff/") ? pathname.replace(/^\/staff/, "/admin") : pathname;
    return item.href === "/admin"
      ? pathname === "/admin" && !isStaff
      : item.href === "/admin/sales"
        ? (normalizedPath === "/admin/sales" && !normalizedPath.startsWith("/admin/sales/installments") && !normalizedPath.startsWith("/admin/sales/returns"))
        : normalizedPath === item.href || normalizedPath.startsWith(`${item.href}/`);
  };
  const current = visibleNavigation.find(isNavigationItemActive)
    ?? visibleNavigation[0]
    ?? navigation.find(isNavigationItemActive)
    ?? navigation[0];

  useEffect(() => {
    const openNavigation = () => setMobileOpen(true);
    window.addEventListener("open-admin-navigation", openNavigation);
    return () => window.removeEventListener("open-admin-navigation", openNavigation);
  }, []);

  useEffect(() => {
    if (!notificationsOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !notificationsRef.current?.contains(event.target)) {
        setNotificationsOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setNotificationsOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [notificationsOpen]);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !profileRef.current?.contains(event.target)) {
        setProfileMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setProfileMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [profileMenuOpen]);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
    } catch {
      // Logout is best effort: do not keep the user in the workspace if the
      // API cannot revoke the server session. The request has a short timeout.
    } finally {
      queryClient.clear();
      usePosCartStore.getState().clearCart();
      useBranchStore.getState().clearSelectedBranch();
      setSigningOut(false);
      router.replace(isStaff ? "/staff/login" : "/oceanicadminlogin");
    }
  }

  return (
    <div className="admin-theme min-h-screen bg-[#f8faf8] text-[#26372d] [&_h1]:[font-weight:700] [&_h2]:[font-weight:700] [&_h3]:[font-weight:700] [&_strong]:[font-weight:400] [&_b]:[font-weight:400]">
      {mobileOpen && <button className="fixed inset-0 z-30 bg-black/40 lg:hidden" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-[240px] flex-col border-r border-[#203a2d] bg-[#101a16] px-4 py-6 text-white transition-transform lg:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <Link className="mb-9 flex items-center gap-3 px-1" href={homeHref} onClick={() => setMobileOpen(false)} aria-label="Oceanic Tools Monger home">
          <Image src="/oceantoolslogo.png" alt="Oceanic Tools Monger Logo" width={245} height={236} priority className="size-9 shrink-0 object-contain" />
          <div className="flex flex-col justify-center">
            <span className="text-base font-extrabold tracking-tight text-white leading-none">Oceanic</span>
            <span className="text-[9px] font-bold tracking-[0.2em] text-[#8aab91] uppercase leading-none mt-1">Tools Monger</span>
          </div>
        </Link>
        <nav className="flex-1 space-y-5 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Admin pages">
          {navigationSections.map((section) => (
            <div key={section}>
              <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#aebfbc]">
                {section}
              </p>
              <div className="space-y-1">
                {visibleNavigation
                  .filter((item) => item.section === section)
                  .map((item) => {
                    const href = isStaff ? item.href.replace(/^\/admin/, "/staff") : item.href;
                    const active = isNavigationItemActive(item);

                    return (
                      <Link
                        key={item.href}
                        href={href}
                        onClick={() => setMobileOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={`group flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition-[background-color,color,box-shadow,transform] duration-150 ${active ? "bg-brand text-white shadow-[0_2px_8px_rgba(57,120,83,.24)]" : "text-[#aebfbc] hover:translate-x-0.5 hover:bg-white/10 hover:text-white"}`}
                      >
                        <span className={`transition-transform duration-150 ${active ? "scale-105" : "group-hover:scale-105"}`}>
                          <AdminNavIcon name={item.icon} />
                        </span>
                        {item.label}
                        {item.href === "/admin/orders" && onlineReturnCount > 0 && <span className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-[#d56f5c] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white" aria-label={`${onlineReturnCount} pending online return requests`} title={`${onlineReturnCount} pending online return requests`}>{onlineReturnCount > 99 ? "99+" : onlineReturnCount}</span>}
                        {item.href === "/admin/inventory" && stockAlertCount > 0 && <span className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-[#d56f5c] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white" aria-label={`${stockAlertCount} low or out of stock items`} title={`${stockAlertCount} low or out of stock items`}>{stockAlertCount > 99 ? "99+" : stockAlertCount}</span>}
                      </Link>
                    );
                  })}
              </div>
            </div>
          ))}
        </nav>
        <div className="mt-4 border-t border-[#263c31] px-3 pt-4">
          <p className="mb-3 text-xs text-[#aebfbc]">Stock, sales and money</p>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
            className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm text-[#aebfbc] transition-colors hover:bg-[#142b20] hover:text-white disabled:opacity-60"
          >
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10 17l5-5-5-5" />
              <path d="M15 12H3" />
              <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
            </svg>
            {signingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </aside>

      <div className="min-h-screen lg:ml-[240px]">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
          <button className="grid size-9 place-items-center rounded-xl border border-line text-[#415047] lg:hidden" aria-label="Open navigation" onClick={() => setMobileOpen(true)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
          <div className="flex items-center gap-2 text-sm text-muted">
            <span className="hidden sm:inline">Workspace</span><span className="hidden text-[#abb3ae] sm:inline">/</span>
            <strong className="font-medium text-[#3d4c44]">{current.label}</strong>
            <span className="rounded-full bg-[#edf5ef] px-2.5 py-1 text-xs font-medium text-brand">{branches.find((branch) => branch.id === selectedBranchId)?.name ?? "Select shop in Overview"}</span>
          </div>
          </div>
          <div className="flex items-center gap-3 sm:gap-4">
            <Link href="/admin/notes" aria-label="Open notes" title="Notes" className={`grid size-9 place-items-center rounded-lg transition-colors ${pathname.startsWith("/admin/notes") ? "bg-[#edf5ef] text-brand" : "text-[#76837b] hover:bg-[#f1f6f2]"}`}>
              <AdminNavIcon name="notes" />
            </Link>
            <span className="hidden items-center gap-1.5 text-xs text-[#738079] sm:flex"><i className="size-1.5 rounded-full bg-[#54a576]" />Live business data</span>
            {isOwner && <div className="relative" ref={notificationsRef}>
              <button type="button" className="relative grid size-9 cursor-pointer place-items-center rounded-lg text-[#76837b] hover:bg-[#f1f6f2]" aria-label={`${notificationsQuery.data?.unreadCount ?? 0} unread notifications`} aria-expanded={notificationsOpen} aria-haspopup="true" onClick={() => setNotificationsOpen((value) => !value)}>
                <AdminNavIcon name="notifications" />
                {(notificationsQuery.data?.unreadCount ?? 0) > 0 && <span className="absolute right-0.5 top-0.5 grid min-h-4 min-w-4 place-items-center rounded-full bg-[#d56f5c] px-1 text-[10px] text-white">{notificationsQuery.data?.unreadCount}</span>}
              </button>
              {notificationsOpen && <AdminPageEntrance className="absolute right-0 top-full z-40 mt-2 max-h-[450px] w-[min(360px,calc(100vw-28px))] overflow-auto rounded-[14px] border border-line bg-white p-3 shadow-xl">
                <div className="flex justify-between border-b border-line px-1 pb-2 text-sm"><strong>Notifications</strong><span className="text-muted">{notificationsQuery.data?.unreadCount ?? 0} unread</span></div>
                {notificationsQuery.data?.data.slice(0, 8).map((notice) => <button key={notice.id} type="button" className={`grid w-full cursor-pointer gap-1 border-b border-line p-2 text-left hover:bg-canvas ${notice.readAt ? "" : "bg-[#f7faf7]"}`} onClick={() => { setNotificationsOpen(false); if (!notice.readAt) markNotificationRead.mutate(notice.id); router.push("/admin/notifications"); }}><strong className="text-sm font-medium">{notice.title}</strong><span className="text-xs text-muted">{notice.message}</span><small className="text-[11px] text-muted">{Number.isFinite(new Date(notice.createdAt).getTime()) ? new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short" }).format(new Date(notice.createdAt)) : "Date unavailable"}</small></button>)}
                {!notificationsQuery.data?.data.length && <AdminEmptyState icon="bell" title="You’re all caught up" description="New business alerts will show up here." />}
                <Link href="/admin/notifications" onClick={() => setNotificationsOpen(false)} className="mt-2 block rounded-lg px-2 py-2 text-center text-sm font-medium text-brand hover:bg-[#f1f6f2]">View all notifications</Link>
              </AdminPageEntrance>}
            </div>}
            <span className="h-6 w-px bg-line" />
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                aria-expanded={profileMenuOpen}
                aria-haspopup="true"
                aria-label="User profile menu"
                className="grid size-8 cursor-pointer place-items-center rounded-full bg-[#153c2a] text-xs font-semibold text-[#dcebe0] ring-offset-2 transition hover:ring-2 hover:ring-brand focus:outline-none focus:ring-2 focus:ring-brand"
              >
                {(user?.name ?? "O").split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
              </button>
              {profileMenuOpen && (
                <AdminPageEntrance className="absolute right-0 top-full z-40 mt-2 w-64 overflow-hidden rounded-xl border border-line bg-white shadow-xl">
                  <div className="border-b border-line p-3">
                    <p className="truncate text-sm font-semibold text-[#162721]">{user?.name ?? "Administrator"}</p>
                    <p className="truncate text-xs text-[#68766e]">{user?.email ?? ""}</p>
                    <span className="mt-1.5 inline-block rounded-full bg-[#eef7f2] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#1f6b53]">
                      {isOwner ? "Business Owner" : isSenior ? "Senior Staff" : "Staff"}
                    </span>
                  </div>
                  <div className="p-1">
                    <Link
                      href={isStaff ? "/staff/change-password" : "/admin/change-password"}
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[#34413a] transition-colors hover:bg-[#f1f6f2]"
                    >
                      <AdminNavIcon name="lock" />
                      <span>Change password</span>
                    </Link>
                    {isOwner && (
                      <Link
                        href="/admin/settings"
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[#34413a] transition-colors hover:bg-[#f1f6f2]"
                      >
                        <AdminNavIcon name="settings" />
                        <span>Settings</span>
                      </Link>
                    )}
                    <Link
                      href="/store"
                      target="_blank"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[#34413a] transition-colors hover:bg-[#f1f6f2]"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                        <polyline points="15 3 21 3 21 9" />
                        <line x1="10" y1="14" x2="21" y2="3" />
                      </svg>
                      <span>View Storefront</span>
                    </Link>
                  </div>
                  <div className="border-t border-line p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        void handleSignOut();
                      }}
                      disabled={signingOut}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-red-700 transition-colors hover:bg-red-50 disabled:opacity-50"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                        <polyline points="16 17 21 12 16 7" />
                        <line x1="21" y1="12" x2="9" y2="12" />
                      </svg>
                      <span>{signingOut ? "Signing out…" : "Sign out"}</span>
                    </button>
                  </div>
                </AdminPageEntrance>
              )}
            </div>
          </div>
        </header>
        <AdminPageEntrance key={pathname}>{children}</AdminPageEntrance>
      </div>
    </div>
  );
}
