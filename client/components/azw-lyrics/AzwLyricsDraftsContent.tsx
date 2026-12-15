"use client";

import { useState } from "react";
import { useAzwLyricsBlog } from "./AzwLyricsBlogContext";
import { useAzwLyricsDrafts, useBulkUpdateAzwLyricsPublishStatus } from "@/lib/hooks/use-azw-lyrics";
import { AzwLyricsLyricsForm } from "./AzwLyricsLyricsForm";
import type { AzwLyricsLyricsApi } from "@/lib/api/azw-lyrics";

export function AzwLyricsDraftsContent() {
  const { activeBlog, labels } = useAzwLyricsBlog();
  const { data: drafts, isLoading } = useAzwLyricsDrafts(activeBlog?.id ?? null);
  const bulkPublish = useBulkUpdateAzwLyricsPublishStatus();

  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [editingLyrics, setEditingLyrics] = useState<AzwLyricsLyricsApi | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);

  const toggleOne = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (!drafts) return;
    setSelectedIds((prev) => (prev.size === drafts.length ? new Set() : new Set(drafts.map((d) => d.id))));
  };

  const handlePublishSelected = async () => {
    if (selectedIds.size === 0) return;
    if (!window.confirm(`Publish ${selectedIds.size} draft(s)?`)) return;
    await bulkPublish.mutateAsync({ lyrics_ids: Array.from(selectedIds), is_published: true });
    setSelectedIds(new Set());
  };

  return (
    <div className="min-h-screen bg-zinc-50 pb-8 pt-6 transition-colors duration-300 dark:bg-zinc-950">
      <div className="mx-auto max-w-4xl px-4">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">Drafts ({drafts?.length ?? 0})</h1>
          {!!drafts?.length && (
            <div className="flex items-center justify-between gap-3 sm:justify-end">
              <label className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-200">
                <input
                  type="checkbox"
                  checked={selectedIds.size === drafts.length}
                  onChange={toggleAll}
                  className="h-4 w-4 accent-blue-600"
                />
                Select all
              </label>
              <button
                type="button"
                onClick={handlePublishSelected}
                disabled={selectedIds.size === 0 || bulkPublish.isPending}
                className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {bulkPublish.isPending ? "Publishing…" : `Publish (${selectedIds.size})`}
              </button>
            </div>
          )}
        </div>

        {isLoading ? (
          <div className="rounded-xl bg-white p-6 text-center shadow-lg dark:bg-gray-800">
            <p className="text-sm text-gray-600 dark:text-gray-300">Loading…</p>
          </div>
        ) : !drafts || drafts.length === 0 ? (
          <div className="rounded-xl bg-white p-6 text-center shadow-lg dark:bg-gray-800">
            <p className="text-sm text-gray-600 dark:text-gray-300">No draft lyrics found.</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {drafts.map((lyrics) => (
              <li
                key={lyrics.id}
                className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800"
              >
                <input
                  type="checkbox"
                  checked={selectedIds.has(lyrics.id)}
                  onChange={() => toggleOne(lyrics.id)}
                  className="h-4 w-4 flex-shrink-0 accent-blue-600"
                />
                <span className="min-w-0 flex-1 truncate text-sm text-gray-800 dark:text-gray-100">
                  {lyrics.title}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingLyrics(lyrics);
                    setIsFormOpen(true);
                  }}
                  title="Edit lyrics"
                  aria-label="Edit lyrics"
                  className="flex-shrink-0 rounded-full p-1.5 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-900/30"
                >
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                    />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {activeBlog && (
        <AzwLyricsLyricsForm
          open={isFormOpen}
          onClose={() => setIsFormOpen(false)}
          blogId={activeBlog.id}
          labels={labels}
          lyrics={editingLyrics}
        />
      )}
    </div>
  );
}
