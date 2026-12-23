"use client";

import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useQueryClient, useIsFetching } from "@tanstack/react-query";
import { useAuth } from "@/lib/hooks/use-auth";
import { useTheme } from "@/contexts/ThemeContext";
import { AzwLyricsBlogProvider, useAzwLyricsBlog } from "./AzwLyricsBlogContext";
import { AzwLyricsAddLyricsProvider, useAzwLyricsAddLyrics } from "./AzwLyricsAddLyricsContext";
import { AzwLyricsChangeBlogDialog } from "./AzwLyricsChangeBlogDialog";
import { AzwLyricsLyricsForm } from "./AzwLyricsLyricsForm";
import { AzwLyricsResetLabelDrawer } from "./AzwLyricsResetLabelDrawer";
import { SearchableSelect } from "@/components/SearchableSelect";
import { HeaderTimeTracker } from "@/components/HeaderTimeTracker";
import { HeaderCountdownTimer } from "@/components/HeaderCountdownTimer";
import { HeaderDailyProductiveList } from "@/components/HeaderDailyProductiveList";
import { QuickTrackerDrawer, QuickTrackerTriggerIcon } from "@/components/QuickTrackerDrawer";
import { useMediaQuery } from "@/lib/hooks/use-media-query";

const LYRICS_FILTER_DEBOUNCE_MS = 400;

function AzwLyricsAppSwitcher() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  return (
    <div className="relative flex-shrink-0" ref={rootRef}>
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className="flex items-center gap-1 rounded-md px-1.5 py-1 text-lg font-bold text-zinc-900 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800"
      >
        AZW <span className="text-blue-600 dark:text-blue-400">Lyrics</span>
        <svg className="h-4 w-4 text-zinc-500 dark:text-zinc-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute left-0 z-50 mt-2 w-44 rounded-md border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-700 dark:bg-gray-800">
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="flex w-full items-center justify-between px-4 py-2 text-left text-sm text-blue-600 dark:text-blue-400"
          >
            AZW Lyrics
            <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
              <path
                fillRule="evenodd"
                d="M16.704 5.29a1 1 0 010 1.42l-7.5 7.5a1 1 0 01-1.42 0l-3.5-3.5a1 1 0 111.42-1.42L8.5 12.085l6.79-6.79a1 1 0 011.414 0z"
                clipRule="evenodd"
              />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              router.push("/dashboard");
            }}
            className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700"
          >
            Life Plan
          </button>
        </div>
      )}
    </div>
  );
}

function AzwLyricsHeader({ isSidebarOpen, onToggleSidebar }: { isSidebarOpen: boolean; onToggleSidebar: () => void }) {
  const { user, logout, token } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { activeBlog, labels } = useAzwLyricsBlog();
  const { isAddLyricsOpen, openAddLyrics, closeAddLyrics } = useAzwLyricsAddLyrics();
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isChangeBlogOpen, setIsChangeBlogOpen] = useState(false);
  const [isResetLabelOpen, setIsResetLabelOpen] = useState(false);
  const [quickTrackerDrawerOpen, setQuickTrackerDrawerOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const showHeaderTimeTracker = useMediaQuery("(min-width: 768px)");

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
    { label: "Recordings", href: "/azw-lyrics/recordings" },
    { label: "Search lyrics", href: "/azw-lyrics/search" },
    { label: "Songs by label", href: "/azw-lyrics/label-songs" },
    { label: "All lyrics list", href: "/azw-lyrics/all-lyrics" },
    { label: "Playlists & Videos", href: "/azw-lyrics/playlists" },
  ];

  // ----- Contextual header controls (mirrors the standalone AZW Lyrics app's
  // Header.tsx: the label-songs select, lyrics-list/all-lyrics/recordings
  // filters, search box, and reset-label button all live here, not on the
  // page body, driven by the URL so each page just reads its query params. -----
  const isLabelSongsPage = pathname === "/azw-lyrics/label-songs";
  const isSearchPage = pathname === "/azw-lyrics/search";
  const isAllLyricsPage = pathname === "/azw-lyrics/all-lyrics";
  const isRecordingsPage = pathname === "/azw-lyrics/recordings";
  const lyricsListMatch = pathname?.match(/^\/azw-lyrics\/lyrics-list\/([^/]+)/);
  const isLyricsListPage = Boolean(lyricsListMatch);
  const lyricsListLabelId = lyricsListMatch ? Number(lyricsListMatch[1]) : null;

  const labelIdFromUrl = searchParams.get("labelId");
  const qFromUrl = searchParams.get("q") ?? "";
  const statusFromUrl = searchParams.get("status") ?? "all";

  const [labelSongsLabelId, setLabelSongsLabelId] = useState<number | "">("");
  const [filterInput, setFilterInput] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const filterDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setLabelSongsLabelId(isLabelSongsPage && labelIdFromUrl ? Number(labelIdFromUrl) : "");
  }, [isLabelSongsPage, labelIdFromUrl]);

  useEffect(() => {
    setFilterInput(isLyricsListPage || isRecordingsPage || isAllLyricsPage ? qFromUrl : "");
  }, [isLyricsListPage, isRecordingsPage, isAllLyricsPage, qFromUrl]);

  useEffect(() => {
    setSearchInput(isSearchPage ? qFromUrl : "");
  }, [isSearchPage, qFromUrl]);

  useEffect(() => {
    return () => {
      if (filterDebounceRef.current) clearTimeout(filterDebounceRef.current);
    };
  }, []);

  const setQueryParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      const trimmed = value?.trim();
      if (trimmed) next.set(key, trimmed);
      else next.delete(key);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const handleFilterChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setFilterInput(value);
    if (filterDebounceRef.current) clearTimeout(filterDebounceRef.current);
    filterDebounceRef.current = setTimeout(() => {
      setQueryParams({ q: value });
      filterDebounceRef.current = null;
    }, LYRICS_FILTER_DEBOUNCE_MS);
  };

  const handleFilterSubmit = () => {
    if (filterDebounceRef.current) {
      clearTimeout(filterDebounceRef.current);
      filterDebounceRef.current = null;
    }
    setQueryParams({ q: filterInput });
  };

  const handleRecordingsStatusChange = (value: string | number) => {
    setQueryParams({ status: String(value) === "all" ? null : String(value) });
  };

  const handleSearchSubmit = () => {
    setQueryParams({ q: searchInput });
  };

  const handleLabelSongsSearch = () => {
    if (labelSongsLabelId) {
      router.push(`/azw-lyrics/label-songs?labelId=${labelSongsLabelId}`);
    }
  };

  const sendButtonClass =
    "flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-md text-blue-600 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:text-blue-400 dark:hover:bg-zinc-800";

  const isRefreshingLabelLyrics =
    useIsFetching({ queryKey: ["azw-lyrics-label-lyrics", lyricsListLabelId, token] }) > 0;
  const isRefreshingRecordings = useIsFetching({ queryKey: ["azw-lyrics-recordings", activeBlog?.id, token] }) > 0;

  const handleRefreshLabelLyrics = () => {
    queryClient.invalidateQueries({ queryKey: ["azw-lyrics-label-lyrics", lyricsListLabelId] });
  };

  const handleRefreshRecordings = () => {
    queryClient.invalidateQueries({ queryKey: ["azw-lyrics-recordings", activeBlog?.id] });
  };

  const renderRefreshButton = (isRefreshing: boolean, onClick: () => void) => (
    <button
      type="button"
      onClick={onClick}
      disabled={isRefreshing}
      title="Refresh"
      aria-label="Refresh"
      className={sendButtonClass}
    >
      <svg className={`h-5 w-5 ${isRefreshing ? "animate-spin" : ""}`} fill="none" stroke="currentColor" viewBox="3 3 18 18">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
        />
      </svg>
    </button>
  );

  const recordingsStatusOptions = [
    { value: "all", label: "All" },
    { value: "draft", label: "Draft" },
    { value: "published", label: "Published" },
  ];

  const resetTargetLabelId = isLabelSongsPage ? labelIdFromUrl : isLyricsListPage ? String(lyricsListLabelId) : null;
  const shownLabel = resetTargetLabelId ? labels.find((l) => String(l.id) === resetTargetLabelId) : undefined;

  const resetLabelButton = shownLabel && (
    <button
      type="button"
      onClick={() => setIsResetLabelOpen(true)}
      title="Remove this label from the songs shown"
      aria-label="Remove this label from the songs shown"
      className={`${sendButtonClass} !text-red-600 dark:!text-red-400`}
    >
      <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
    </button>
  );

  const labelOptions = labels.map((label) => ({ value: label.id, label: label.name }));

  const sendIcon = (
    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="1 1 22 22">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
    </svg>
  );

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-50 flex h-12 items-center gap-2 border-b-2 border-zinc-400 bg-white/80 px-2 shadow-[0_1px_0_0_rgba(0,0,0,0.08)] backdrop-blur-sm dark:border-zinc-500 dark:bg-zinc-900/80 dark:shadow-[0_1px_0_0_rgba(255,255,255,0.1)] md:px-6">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          aria-label="Toggle sidebar"
        >
          <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} viewBox="0 0 24 24">
            {isSidebarOpen ? <path d="M6 18L18 6M6 6l12 12" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
          </svg>
        </button>

        <AzwLyricsAppSwitcher />

        <div className="flex min-w-0 flex-1 items-center justify-center gap-3 lg:gap-4">
          {user && showHeaderTimeTracker && (
            <div className="flex shrink-0 items-center gap-3 lg:gap-4">
              <div className="flex items-center gap-1.5">
                <HeaderTimeTracker inline />
                <button
                  type="button"
                  onClick={() => setQuickTrackerDrawerOpen(true)}
                  aria-label="Resume tracking a project"
                  title="Resume tracking a project"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  <QuickTrackerTriggerIcon className="h-4 w-4" />
                </button>
              </div>
              <HeaderDailyProductiveList />
              <HeaderCountdownTimer inline />
            </div>
          )}
          {isLabelSongsPage && (
            <div className="flex min-w-0 flex-1 items-stretch gap-1.5">
              <div className="min-w-0 flex-1">
                <SearchableSelect
                  value={labelSongsLabelId}
                  onChange={(value) => setLabelSongsLabelId(Number(value))}
                  options={labelOptions}
                  placeholder="Search or filter label"
                  className="text-sm"
                />
              </div>
              <button
                type="button"
                onClick={handleLabelSongsSearch}
                disabled={!labelSongsLabelId}
                title="Search"
                aria-label="Search"
                className={sendButtonClass}
              >
                {sendIcon}
              </button>
              {resetLabelButton}
            </div>
          )}

          {isLyricsListPage && (
            <div className="flex min-w-0 flex-1 items-stretch gap-1.5">
              <input
                type="text"
                value={filterInput}
                onChange={handleFilterChange}
                placeholder="Search by title or content…"
                className="h-9 min-w-0 flex-1 rounded-md border border-zinc-300 px-2.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
              <button type="button" onClick={handleFilterSubmit} title="Search" aria-label="Search" className={sendButtonClass}>
                {sendIcon}
              </button>
              {renderRefreshButton(isRefreshingLabelLyrics, handleRefreshLabelLyrics)}
              {resetLabelButton}
            </div>
          )}

          {isAllLyricsPage && (
            <input
              type="text"
              value={filterInput}
              onChange={handleFilterChange}
              placeholder="Search title or lyrics…"
              className="h-9 w-full min-w-0 flex-1 rounded-md border border-zinc-300 px-2.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
          )}

          {isRecordingsPage && (
            <div className="flex min-w-0 flex-1 items-stretch gap-1.5">
              <div className="w-28 flex-shrink-0">
                <SearchableSelect
                  value={statusFromUrl}
                  onChange={handleRecordingsStatusChange}
                  options={recordingsStatusOptions}
                  className="text-sm"
                />
              </div>
              <input
                type="text"
                value={filterInput}
                onChange={handleFilterChange}
                placeholder="Search by title…"
                className="h-9 min-w-0 flex-1 rounded-md border border-zinc-300 px-2.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
              {renderRefreshButton(isRefreshingRecordings, handleRefreshRecordings)}
            </div>
          )}

          {isSearchPage && (
            <div className="flex min-w-0 flex-1 items-stretch gap-1.5">
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSearchSubmit();
                }}
                placeholder="Search in titles, verses, or chorus…"
                className="h-9 min-w-0 flex-1 rounded-md border border-zinc-300 px-2.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
              <button
                type="button"
                onClick={handleSearchSubmit}
                disabled={!searchInput.trim()}
                title="Search"
                aria-label="Search"
                className={sendButtonClass}
              >
                {sendIcon}
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-shrink-0 items-center gap-2">
          {user && (
            <button
              type="button"
              onClick={openAddLyrics}
              title="Add lyrics"
              aria-label="Add lyrics"
              className={sendButtonClass}
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 5v14M5 12h14" />
              </svg>
            </button>
          )}

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setIsUserMenuOpen((open) => !open)}
              className="flex items-center gap-2 rounded-md p-1 text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-white">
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
        </div>
      </header>

      <AzwLyricsChangeBlogDialog isOpen={isChangeBlogOpen} onClose={() => setIsChangeBlogOpen(false)} />

      <QuickTrackerDrawer open={quickTrackerDrawerOpen} onClose={() => setQuickTrackerDrawerOpen(false)} />

      {activeBlog && (
        <AzwLyricsLyricsForm open={isAddLyricsOpen} onClose={closeAddLyrics} blogId={activeBlog.id} labels={labels} lyrics={null} />
      )}

      {shownLabel && (
        <AzwLyricsResetLabelDrawer
          open={isResetLabelOpen}
          onClose={() => setIsResetLabelOpen(false)}
          labelId={shownLabel.id}
          labelName={shownLabel.name}
        />
      )}
    </>
  );
}

function AzwLyricsSidebar({ onNavigate }: { onNavigate: () => void }) {
  const { labels } = useAzwLyricsBlog();
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-0.5">
      <Link
        href="/azw-lyrics"
        onClick={onNavigate}
        className={`rounded-md px-2 py-1 text-base transition-colors ${
          pathname === "/azw-lyrics"
            ? "bg-blue-600 text-white"
            : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
        }`}
      >
        Home
      </Link>
      {labels.map((label) => {
        const href = `/azw-lyrics/lyrics-list/${label.id}`;
        return (
          <Link
            key={label.id}
            href={href}
            onClick={onNavigate}
            className={`break-words rounded-md px-2 py-1 text-base leading-snug transition-colors ${
              pathname === href
                ? "bg-blue-600 text-white"
                : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            }`}
          >
            {label.name}
          </Link>
        );
      })}
    </nav>
  );
}

export function AzwLyricsLayout({ children }: { children: ReactNode }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth >= 768;
  });

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 768) setIsSidebarOpen(false);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return (
    <AzwLyricsBlogProvider>
      <AzwLyricsAddLyricsProvider>
        <div className="azw-lyrics-scope min-h-screen w-full bg-zinc-50 dark:bg-zinc-950">
          <Suspense fallback={null}>
            <AzwLyricsHeader isSidebarOpen={isSidebarOpen} onToggleSidebar={() => setIsSidebarOpen((open) => !open)} />
          </Suspense>

          {isSidebarOpen && (
            <div
              className="fixed inset-0 z-40 bg-black/40 md:hidden"
              onClick={() => setIsSidebarOpen(false)}
              aria-hidden="true"
            />
          )}

          <aside
            className={`fixed bottom-0 left-0 top-12 z-40 w-[200px] overflow-y-auto border-r border-zinc-200 bg-white p-2 transition-transform duration-300 ease-in-out dark:border-zinc-800 dark:bg-zinc-900 ${
              isSidebarOpen ? "translate-x-0" : "-translate-x-full"
            }`}
          >
            <AzwLyricsSidebar
              onNavigate={() => {
                if (window.innerWidth < 768) setIsSidebarOpen(false);
              }}
            />
          </aside>

          <main
            className={`min-h-screen pt-12 transition-all duration-300 ease-in-out ${isSidebarOpen ? "md:ml-[200px]" : "md:ml-0"}`}
          >
            <Suspense fallback={<div className="p-4 text-sm text-zinc-500 dark:text-zinc-400 md:p-6">Loading…</div>}>
              {children}
            </Suspense>
          </main>
        </div>
      </AzwLyricsAddLyricsProvider>
    </AzwLyricsBlogProvider>
  );
}
