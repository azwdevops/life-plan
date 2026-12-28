"use client";

import { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/hooks/use-auth";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  isLoggedIn?: boolean;
}

// Every page mounts its own <Sidebar>, so navigation destroys and recreates this
// component. Module-level (not component-level) state survives that remount,
// letting us restore the nav's scroll position instead of snapping back to top.
let lastScrollTop = 0;

export function Sidebar({ isOpen, onClose, isLoggedIn = false }: SidebarProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const isAdmin = user?.groups?.includes("admin");
  const navRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    if (navRef.current) {
      navRef.current.scrollTop = lastScrollTop;
    }
  }, []);

  const [expandedMenus, setExpandedMenus] = useState<string[]>(() => {
    // Auto-expand menus if we're on their pages
    const initial: string[] = [];
    if (pathname.startsWith("/investments")) initial.push("investments");
    if (
      pathname.startsWith("/accounts") ||
      pathname.startsWith("/assets") ||
      pathname.startsWith("/liabilities") ||
      pathname.startsWith("/money-flow") ||
      pathname.startsWith("/expenses") ||
      pathname.startsWith("/income") ||
      pathname.startsWith("/transfers") ||
      pathname.startsWith("/journal") ||
      pathname.startsWith("/reports")
    ) {
      initial.push("finance");
    }
    if (
      pathname.startsWith("/personal-growth") ||
      pathname.startsWith("/exercise") ||
      pathname.startsWith("/game/self-discovery") ||
      pathname.startsWith("/productivity") ||
      pathname.startsWith("/developer-growth") ||
      pathname.startsWith("/game/revision")
    ) {
      initial.push("personalGrowth");
    }
    if (pathname.startsWith("/music-business")) initial.push("musicBusiness");
    if (pathname.startsWith("/ops-guardian")) initial.push("opsGuardian");
    if (
      pathname.startsWith("/support-settings") ||
      pathname.startsWith("/settings") ||
      pathname.startsWith("/admin/users") ||
      pathname.startsWith("/privacy") ||
      pathname.startsWith("/terms")
    ) {
      initial.push("supportSettings");
    }
    return initial;
  });

  type NavItem =
    | { icon: string; label: string; href: string; type: "link" }
    | { icon: string; label: string; href: null; type: "expandable"; subMenuKey: string; matchPrefixes: string[] };

  const navItems: NavItem[] = [
    { icon: "📊", label: "Dashboard", href: "/dashboard", type: "link" as const },
    { icon: "💳", label: "Finance", href: null, type: "expandable" as const, subMenuKey: "finance", matchPrefixes: ["/accounts", "/assets", "/liabilities", "/money-flow", "/expenses", "/income", "/transfers", "/journal", "/reports"] },
    { icon: "💼", label: "Investments", href: null, type: "expandable" as const, subMenuKey: "investments", matchPrefixes: ["/investments"] },
    ...(isLoggedIn
      ? [
          { icon: "🌱", label: "Personal Growth", href: null, type: "expandable" as const, subMenuKey: "personalGrowth", matchPrefixes: ["/personal-growth", "/exercise", "/game/self-discovery", "/productivity", "/developer-growth", "/game/revision"] },
          { icon: "🎵", label: "Music Business", href: null, type: "expandable" as const, subMenuKey: "musicBusiness", matchPrefixes: ["/music-business"] },
        ]
      : []),
    ...(isAdmin
      ? [
          { icon: "🛡️", label: "Ops Guardian", href: null, type: "expandable" as const, subMenuKey: "opsGuardian", matchPrefixes: ["/ops-guardian"] },
        ]
      : []),
    { icon: "🛠️", label: "Support & Settings", href: null, type: "expandable" as const, subMenuKey: "supportSettings", matchPrefixes: ["/support-settings", "/settings", "/admin/users", "/privacy", "/terms"] },
  ].sort((a, b) => a.label.localeCompare(b.label));

  const subMenuItems = {
    investments: [
      { icon: "🎮", label: "Investment Game", href: "/investments" },
      { icon: "📍", label: "Plot Prospects", href: "/investments/plots" },
      { icon: "📐", label: "Feasibility Analysis", href: "/investments/feasibility" },
      { icon: "📑", label: "Shares Feasibility", href: "/investments/shares-feasibility" },
    ] as Array<{ icon: string; label: string; href: string }>,
    finance: (
      [
        { icon: "🏦", label: "Accounts", href: "/accounts" },
        { icon: "💵", label: "Current Assets", href: "/assets" },
        { icon: "🏛️", label: "Fixed Assets", href: "/assets/fixed" },
        { icon: "📆", label: "Long Term", href: "/liabilities" },
        { icon: "🗓️", label: "Short Term", href: "/liabilities/short-term" },
        { icon: "💸", label: "Expenses", href: "/money-flow" },
        { icon: "💰", label: "Income", href: "/income" },
        { icon: "🔁", label: "Transfers", href: "/transfers" },
        { icon: "📓", label: "Journal", href: "/journal" },
        { icon: "🤖", label: "AI Posting", href: "/money-flow/ai-posting" },
        { icon: "📈", label: "Reports", href: "/reports" },
      ] as Array<{ icon: string; label: string; href: string }>
    ).sort((a, b) => a.label.localeCompare(b.label)),
    personalGrowth: (
      [
        { icon: "🏃", label: "Exercise", href: "/personal-growth" },
        { icon: "🧭", label: "Self Discovery", href: "/game/self-discovery" },
        { icon: "📖", label: "Reading", href: "/personal-growth/reading" },
        { icon: "✍️", label: "AZW Books", href: "/personal-growth/books" },
        { icon: "⏱️", label: "Time tracking", href: "/productivity" },
        { icon: "📝", label: "Blog", href: "/productivity/blog" },
        { icon: "🗓️", label: "AI schedule", href: "/productivity/schedule" },
        { icon: "📌", label: "Pending work", href: "/productivity/pending" },
        { icon: "🎯", label: "Discipline", href: "/productivity/discipline" },
        ...(isAdmin ? [{ icon: "📚", label: "Developer Growth", href: "/developer-growth" }] : []),
      ] as Array<{ icon: string; label: string; href: string }>
    ).sort((a, b) => a.label.localeCompare(b.label)),
    musicBusiness: [
      { icon: "📺", label: "YouTube", href: "/music-business/youtube" },
      { icon: "🎬", label: "YouTube Videos", href: "/music-business/videos" },
      { icon: "🎞️", label: "Playlists & Videos", href: "/music-business/playlists-videos" },
      { icon: "📣", label: "Video Promotion", href: "/music-business/promotion" },
      { icon: "📚", label: "Published Books", href: "/music-business/books" },
    ] as Array<{ icon: string; label: string; href: string }>,
    opsGuardian: [
      { icon: "📁", label: "Projects", href: "/ops-guardian/projects" },
      { icon: "✅", label: "Deploy Checklist", href: "/ops-guardian/deploy-checklist" },
      { icon: "📜", label: "Logs", href: "/ops-guardian/logs" },
      { icon: "🖥️", label: "System Monitor", href: "/ops-guardian/system-monitor" },
      { icon: "🐞", label: "Issue Tracking", href: "/ops-guardian/issues" },
      { icon: "💾", label: "Backup Management", href: "/ops-guardian/backup-management" },
    ] as Array<{ icon: string; label: string; href: string }>,
    supportSettings: [
      { icon: "💬", label: "Feedback", href: "/support-settings" },
      { icon: "⚙️", label: "Settings", href: "/settings" },
      { icon: "🔒", label: "Privacy Policy", href: "/privacy" },
      { icon: "📜", label: "Terms of Service", href: "/terms" },
      ...(isAdmin
        ? [{ icon: "👥", label: "Users", href: "/admin/users" }]
        : []),
    ] as Array<{ icon: string; label: string; href: string }>,
  };

  const toggleMenu = (menuKey: string) => {
    setExpandedMenus((prev) =>
      prev.includes(menuKey)
        ? prev.filter((key) => key !== menuKey)
        : [...prev, menuKey]
    );
  };

  return (
    <>
      {/* Overlay for mobile */}
      {isOpen && (
        <div
          data-app-sidebar-backdrop
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        id="app-site-sidebar"
        className={`fixed left-0 top-16 bottom-0 z-40 flex w-60 flex-col transform border-r border-zinc-200 bg-white transition-transform duration-300 ease-in-out dark:border-zinc-800 dark:bg-zinc-900 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <nav
          ref={navRef}
          onScroll={(e) => {
            lastScrollTop = e.currentTarget.scrollTop;
          }}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-4 pr-4 pl-0.5 [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-zinc-300 dark:[&::-webkit-scrollbar-thumb]:bg-zinc-700"
        >
          <div className="pb-6">
            <ul className="space-y-0.5">
              {navItems.map((item) => {
                if (item.type === "expandable" && item.subMenuKey) {
                  const isActive = item.matchPrefixes.some((prefix) => pathname.startsWith(prefix));
                  return (
                    <li key={item.label}>
                      <button
                        onClick={() => toggleMenu(item.subMenuKey)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 transition-colors ${
                          isActive
                            ? "bg-blue-600 text-white dark:bg-blue-600 dark:text-white"
                            : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-base">{item.icon}</span>
                          <span className="text-base font-bold">{item.label}</span>
                        </div>
                        <span
                          className={`transition-transform ${expandedMenus.includes(item.subMenuKey) ? "rotate-90" : ""}`}
                        >
                          ▶
                        </span>
                      </button>
                      {expandedMenus.includes(item.subMenuKey) && (
                        <ul className="mt-1 ml-8 space-y-0.5 border-l-2 border-zinc-200 pl-0 dark:border-zinc-700">
                          {subMenuItems[item.subMenuKey as keyof typeof subMenuItems].map((subItem) => {
                            const isSubActive =
                              pathname === subItem.href ||
                              pathname.startsWith(`${subItem.href}/`) ||
                              (subItem.href === "/developer-growth" && pathname.startsWith("/game/revision"));
                            return (
                              <li key={subItem.label}>
                                <Link
                                  href={subItem.href}
                                  className={`flex items-center gap-2 rounded-lg px-2 py-1 transition-colors ${
                                    isSubActive
                                      ? "bg-blue-600 text-white dark:bg-blue-600 dark:text-white"
                                      : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                                  }`}
                                  onClick={() => {
                                    if (typeof window !== "undefined" && window.innerWidth < 1024) {
                                      onClose();
                                    }
                                  }}
                                >
                                  <span className="text-sm">{subItem.icon}</span>
                                  <span className="text-sm font-medium">{subItem.label}</span>
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </li>
                  );
                } else if (item.type === "link") {
                  const href = item.href;
                  const isActive = pathname === href || pathname.startsWith(`${href}/`);
                  return (
                    <li key={item.label}>
                      <Link
                        href={href}
                        className={`flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors ${
                          isActive
                            ? "bg-blue-600 text-white dark:bg-blue-600 dark:text-white"
                            : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                        }`}
                        onClick={() => {
                          if (typeof window !== "undefined" && window.innerWidth < 1024) {
                            onClose();
                          }
                        }}
                      >
                        <span className="text-base">{item.icon}</span>
                        <span className="text-base font-bold">{item.label}</span>
                      </Link>
                    </li>
                  );
                }
              })}
            </ul>
          </div>
        </nav>
      </aside>
    </>
  );
}

