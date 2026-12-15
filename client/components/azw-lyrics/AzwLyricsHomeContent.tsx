"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAzwLyricsBlog } from "./AzwLyricsBlogContext";
import {
  useCreateAzwLyricsLabel,
  useDeleteAzwLyricsLabel,
  useScrapeAzwLyrics,
  useUpdateAzwLyricsLabel,
} from "@/lib/hooks/use-azw-lyrics";
import type { AzwLyricsLabelApi } from "@/lib/api/azw-lyrics";
import { RightDrawer } from "@/components/RightDrawer";
import { useAzwLyricsAddLyrics } from "./AzwLyricsAddLyricsContext";

function ActionsMenu({ items }: { items: { label: string; onClick: () => void; destructive?: boolean; disabled?: boolean }[] }) {
  const [open, setOpen] = useState(false);
  const [menuFixed, setMenuFixed] = useState<{ top: number; right: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const updateMenuPosition = () => {
    const el = buttonRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setMenuFixed({ top: r.bottom + 4, right: window.innerWidth - r.right });
  };

  useLayoutEffect(() => {
    if (!open) {
      setMenuFixed(null);
      return;
    }
    updateMenuPosition();
    const onScrollOrResize = () => updateMenuPosition();
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  return (
    <div ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="More actions"
        onClick={() => setOpen((o) => !o)}
        className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
      >
        <svg className="h-4 w-4" viewBox="0 0 17 17" fill="currentColor" aria-hidden>
          <path d="M16 2v2h-11v-2h11zM5 9h11v-2h-11v2zM5 14h11v-2h-11v2zM2 2c-0.552 0-1 0.447-1 1s0.448 1 1 1 1-0.447 1-1-0.448-1-1-1zM2 7c-0.552 0-1 0.447-1 1s0.448 1 1 1 1-0.447 1-1-0.448-1-1-1zM2 12c-0.552 0-1 0.447-1 1s0.448 1 1 1 1-0.447 1-1-0.448-1-1-1z" />
        </svg>
      </button>
      {open && menuFixed ? (
        <ul
          className="fixed z-[70] min-w-36 rounded-lg border border-zinc-200 bg-white py-1 text-sm shadow-lg dark:border-zinc-600 dark:bg-zinc-900"
          style={{ top: menuFixed.top, right: menuFixed.right }}
          role="menu"
        >
          {items.map((item) => (
            <li role="none" key={item.label}>
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                className={`w-full px-3 py-2 text-left hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-zinc-800 ${
                  item.destructive ? "text-red-600 dark:text-red-400" : "text-zinc-800 dark:text-zinc-200"
                }`}
                onClick={() => {
                  setOpen(false);
                  item.onClick();
                }}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ActionCard({
  icon,
  title,
  subtitle,
  onClick,
  href,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onClick?: () => void;
  href?: string;
}) {
  const className =
    "group flex flex-col items-center rounded-xl bg-white p-6 text-center shadow-lg transition-transform hover:-translate-y-1 dark:bg-gray-800 sm:p-8";
  const content = (
    <>
      <span className="mb-4 text-blue-600 transition-transform group-hover:scale-110 dark:text-blue-400">{icon}</span>
      <span className="mb-1 text-lg font-semibold text-gray-800 dark:text-gray-100">{title}</span>
      <span className="text-sm text-gray-600 dark:text-gray-300">{subtitle}</span>
    </>
  );

  if (href) {
    return (
      <Link href={href} className={className}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  );
}

export function AzwLyricsHomeContent() {
  const { activeBlog, labels, isLoading, blogs } = useAzwLyricsBlog();
  const { openAddLyrics } = useAzwLyricsAddLyrics();

  const [isLabelsDrawerOpen, setIsLabelsDrawerOpen] = useState(false);
  const [isScrapeOpen, setIsScrapeOpen] = useState(false);

  if (isLoading) {
    return <div className="p-4 text-sm text-gray-500 dark:text-gray-400 md:p-6">Loading…</div>;
  }

  return (
    <div className="min-h-screen bg-zinc-50 pb-8 pt-6 transition-colors duration-300 dark:bg-zinc-950">
      <div className="mx-auto max-w-4xl px-4">
        {blogs.length === 0 ? (
          <div className="rounded-xl bg-white p-6 text-center shadow-lg dark:bg-gray-800">
            <p className="text-sm text-gray-600 dark:text-gray-300">
              No blogs yet. Open the menu in the top right and choose &ldquo;Change Blog&rdquo; to create one.
            </p>
          </div>
        ) : activeBlog ? (
          <>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 sm:gap-8">
              <ActionCard
                icon={
                  <svg className="h-10 w-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v14M5 12h14" />
                  </svg>
                }
                title="Add Lyrics"
                subtitle="Create new lyrics entries"
                onClick={openAddLyrics}
              />
              <ActionCard
                icon={
                  <svg className="h-10 w-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M7 7h.01M7 3h5.586a1 1 0 01.707.293l7.414 7.414a1 1 0 010 1.414l-7.586 7.586a1 1 0 01-1.414 0L4.293 12.293A1 1 0 014 11.586V5a2 2 0 012-2z"
                    />
                  </svg>
                }
                title="View Labels"
                subtitle="View and manage categories"
                onClick={() => setIsLabelsDrawerOpen(true)}
              />
              <ActionCard
                icon={
                  <svg className="h-10 w-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.8}
                      d="M21 12a9 9 0 11-18 0 9 9 0 0118 0zM3.6 9h16.8M3.6 15h16.8M12 3a14.5 14.5 0 010 18M12 3a14.5 14.5 0 000 18"
                    />
                  </svg>
                }
                title="Scrape Lyrics"
                subtitle="Extract lyrics from URLs"
                onClick={() => setIsScrapeOpen(true)}
              />
              <ActionCard
                icon={
                  <svg className="h-10 w-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.8}
                      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                    />
                  </svg>
                }
                title="Search Lyrics"
                subtitle="Find lyrics by title"
                href="/azw-lyrics/search"
              />
              <ActionCard
                icon={
                  <svg className="h-10 w-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.8}
                      d="M19 11a7 7 0 01-14 0m7 7v3m-4 0h8M12 3a3 3 0 00-3 3v5a3 3 0 006 0V6a3 3 0 00-3-3z"
                    />
                  </svg>
                }
                title="Song Recording"
                subtitle="Track songs to record"
                href="/azw-lyrics/recordings"
              />
            </div>
          </>
        ) : (
          <div className="rounded-xl bg-white p-6 text-center shadow-lg dark:bg-gray-800">
            <p className="text-sm text-gray-600 dark:text-gray-300">
              No blog selected. Open the menu in the top right and choose &ldquo;Change Blog&rdquo;.
            </p>
          </div>
        )}
      </div>

      <RightDrawer open={isLabelsDrawerOpen} onClose={() => setIsLabelsDrawerOpen(false)} title="Labels">
        {activeBlog && <AzwLyricsLabelsPanel blogId={activeBlog.id} labels={labels} />}
      </RightDrawer>

      <RightDrawer open={isScrapeOpen} onClose={() => setIsScrapeOpen(false)} title="Scrape lyrics">
        {activeBlog && <AzwLyricsScrapeLyricsPanel blogId={activeBlog.id} onDone={() => setIsScrapeOpen(false)} />}
      </RightDrawer>
    </div>
  );
}

function AzwLyricsScrapeLyricsPanel({ blogId }: { blogId: number; onDone?: () => void }) {
  const scrapeLyrics = useScrapeAzwLyrics();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [successTitle, setSuccessTitle] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessTitle(null);
    const trimmed = url.trim();
    if (!trimmed) return;
    try {
      const lyrics = await scrapeLyrics.mutateAsync({ url: trimmed, blog_id: blogId });
      setUrl("");
      setSuccessTitle(lyrics.title);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to scrape lyrics");
    }
  };

  return (
    <div className="p-4">
      <p className="mb-3 text-xs text-gray-500 dark:text-gray-400">
        Fetches a webpage and adds its lyrics here as a new draft for you to review.
      </p>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.com/lyrics-page"
          autoFocus
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
        />
        <button
          type="submit"
          disabled={scrapeLyrics.isPending || !url.trim()}
          className="self-start rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {scrapeLyrics.isPending ? "Scraping…" : "Scrape Lyrics"}
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
      {successTitle && (
        <p className="mt-2 text-sm text-green-600 dark:text-green-400">
          Added &ldquo;{successTitle}&rdquo; as a draft.
        </p>
      )}
    </div>
  );
}

function AzwLyricsLabelsPanel({ blogId, labels }: { blogId: number; labels: AzwLyricsLabelApi[] }) {
  const createLabel = useCreateAzwLyricsLabel();
  const updateLabel = useUpdateAzwLyricsLabel();
  const deleteLabel = useDeleteAzwLyricsLabel();

  const [newLabelName, setNewLabelName] = useState("");
  const [editingLabel, setEditingLabel] = useState<AzwLyricsLabelApi | null>(null);
  const [editingName, setEditingName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleCreateLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const name = newLabelName.trim();
    if (!name) return;
    try {
      await createLabel.mutateAsync({ name, blog_id: blogId });
      setNewLabelName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create label");
    }
  };

  const startEditing = (label: AzwLyricsLabelApi) => {
    setEditingLabel(label);
    setEditingName(label.name);
  };

  const handleUpdateLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLabel) return;
    setError(null);
    try {
      await updateLabel.mutateAsync({ labelId: editingLabel.id, data: { name: editingName.trim() } });
      setEditingLabel(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update label");
    }
  };

  const handleDeleteLabel = async (label: AzwLyricsLabelApi) => {
    setError(null);
    try {
      await deleteLabel.mutateAsync(label.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete label");
    }
  };

  return (
    <div>
      {labels.length === 0 && (
        <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">No labels yet for this blog.</p>
      )}

      <ul className="mb-4 divide-y divide-gray-200 dark:divide-gray-700">
        {labels.map((label) => (
          <li key={label.id} className="flex items-center justify-between gap-2 py-2">
            {editingLabel?.id === label.id ? (
              <form onSubmit={handleUpdateLabel} className="flex flex-1 items-center gap-2">
                <input
                  type="text"
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  autoFocus
                  className="flex-1 rounded-md border border-gray-300 px-2 py-1 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
                />
                <button
                  type="submit"
                  disabled={updateLabel.isPending}
                  className="rounded-md bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingLabel(null)}
                  className="rounded-md px-3 py-1 text-xs font-medium text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <>
                <span className="flex-1 truncate text-sm text-gray-800 dark:text-gray-100">{label.name}</span>
                <ActionsMenu
                  items={[
                    { label: "Edit label", onClick: () => startEditing(label) },
                    { label: "Delete label", onClick: () => void handleDeleteLabel(label), destructive: true },
                  ]}
                />
              </>
            )}
          </li>
        ))}
      </ul>

      <form onSubmit={handleCreateLabel} className="flex gap-2">
        <input
          type="text"
          value={newLabelName}
          onChange={(e) => setNewLabelName(e.target.value)}
          placeholder="New label name…"
          className="flex-1 rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
        />
        <button
          type="submit"
          disabled={createLabel.isPending || !newLabelName.trim()}
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          Add
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
