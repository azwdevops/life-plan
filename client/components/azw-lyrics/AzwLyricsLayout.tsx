"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/hooks/use-auth";
import { useTheme } from "@/contexts/ThemeContext";
import { AzwLyricsBlogProvider, useAzwLyricsBlog } from "./AzwLyricsBlogContext";
import { AzwLyricsChangeBlogDialog } from "./AzwLyricsChangeBlogDialog";
import { AzwLyricsImportDialog } from "./AzwLyricsImportDialog";

const GRADIENT = "linear-gradient(135deg, #3b82f6 0%, #6366f1 50%, #8b5cf6 100%)";

function AzwLyricsHeader({ onToggleSidebar }: { onToggleSidebar: () => void }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { activeBlog } = useAzwLyricsBlog();
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isChangeBlogOpen, setIsChangeBlogOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    if (isUserMenuOpen) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isUserMenuOpen]);

  const navLinks = [
    { label: "Drafts", href: "/azw-lyrics/drafts" },
    { label: "Search lyrics", href: "/azw-lyrics/search" },
    { label: "Songs by label", href: "/azw-lyrics/label-songs" },
    { label: "All lyrics list", href: "/azw-lyrics/all-lyrics" },
    { label: "Playlists & Videos", href: "/azw-lyrics/playlists" },
  ];

  return (
    <>
      <header
        className="fixed top-0 left-0 right-0 z-50 flex h-12 items-center gap-2 px-2 shadow-lg md:px-6"
        style={{ background: GRADIENT }}
      >
        <button
          type="button"
          onClick={onToggleSidebar}
          className="rounded-md p-2 text-white hover:bg-white/10 md:hidden"
          aria-label="Toggle menu"
        >
          <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <Link href="/azw-lyrics" className="hidden flex-shrink-0 text-lg font-bold text-white sm:inline-block">
          AZW <span className="text-yellow-400">Lyrics</span>
        </Link>

        <span className="flex-1 truncate text-center text-sm font-medium text-white/90">{activeBlog?.name}</span>

        <Link
          href="/dashboard"
          className="flex-shrink-0 rounded-md px-2 py-1.5 text-sm font-medium text-white hover:bg-white/10 md:px-3"
        >
          ← Back to Life Plan
        </Link>

        <div className="relative flex-shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={() => setIsUserMenuOpen((open) => !open)}
            className="flex items-center gap-2 rounded-md p-1 text-white hover:bg-white/10"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20">
              <span className="text-sm font-medium">{user?.first_name?.charAt(0).toUpperCase()}</span>
            </div>
          </button>

          {isUserMenuOpen && (
            <div className="absolute right-0 z-50 mt-2 w-56 rounded-md border border-gray-200 bg-white shadow-lg dark:border-gray-700 dark:bg-gray-800">
              <div className="py-1">
                {navLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setIsUserMenuOpen(false)}
                    className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700"
                  >
                    {link.label}
                  </Link>
                ))}
                <div className="my-1 border-t border-gray-200 dark:border-gray-700" />
                <button
                  type="button"
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    toggleTheme();
                  }}
                  className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700"
                >
                  {theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    setIsChangeBlogOpen(true);
                  }}
                  className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700"
                >
                  Change Blog
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    logout();
                  }}
                  className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700"
                >
                  Logout
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      <AzwLyricsChangeBlogDialog isOpen={isChangeBlogOpen} onClose={() => setIsChangeBlogOpen(false)} />
    </>
  );
}

export function AzwLyricsLayout({ children }: { children: ReactNode }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  return (
    <AzwLyricsBlogProvider>
      <div className="min-h-screen w-full bg-gray-50 dark:bg-gray-900">
        <AzwLyricsHeader onToggleSidebar={() => setIsSidebarOpen((open) => !open)} />

        {isSidebarOpen && (
          <div
            className="fixed inset-0 z-40 bg-black/40 md:hidden"
            onClick={() => setIsSidebarOpen(false)}
            aria-hidden="true"
          />
        )}

        <aside
          className={`fixed bottom-0 left-0 top-12 z-40 w-[200px] overflow-y-auto p-2 text-lg transition-transform duration-300 ease-in-out md:translate-x-0 ${
            isSidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
          style={{ background: GRADIENT }}
        >
          <nav className="flex flex-col gap-1">
            <Link
              href="/azw-lyrics"
              onClick={() => setIsSidebarOpen(false)}
              className="rounded-md px-3 py-1.5 text-white transition-colors hover:text-yellow-300"
            >
              Home
            </Link>
          </nav>
        </aside>

        <main className="min-h-screen pt-12 transition-all duration-300 ease-in-out md:ml-[200px]">{children}</main>
      </div>
    </AzwLyricsBlogProvider>
  );
}
