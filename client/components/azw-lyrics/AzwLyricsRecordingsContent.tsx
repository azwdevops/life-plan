"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAzwLyricsBlog } from "./AzwLyricsBlogContext";
import { useAzwLyricsRecordings, useBulkUpdateAzwLyricsPublishStatus } from "@/lib/hooks/use-azw-lyrics";
import { AzwLyricsLyricsForm } from "./AzwLyricsLyricsForm";
import type { AzwLyricsLyricsApi } from "@/lib/api/azw-lyrics";

type PublishAction = "publish" | "draft";
type StatusFilter = "all" | "published" | "draft";

export function AzwLyricsRecordingsContent() {
  const { activeBlog, labels } = useAzwLyricsBlog();
  const { data: recordings, isLoading } = useAzwLyricsRecordings(activeBlog?.id ?? null);
  const bulkPublish = useBulkUpdateAzwLyricsPublishStatus();
  const searchParams = useSearchParams();
  const statusFilter = (searchParams.get("status") ?? "all") as StatusFilter;
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();

  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [action, setAction] = useState<PublishAction>("publish");
  const [editingLyrics, setEditingLyrics] = useState<AzwLyricsLyricsApi | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);

  const filteredRecordings = useMemo(() => {
    if (!recordings) return [];
    let result = recordings;
    if (statusFilter === "published") result = result.filter((item) => item.is_published);
    else if (statusFilter === "draft") result = result.filter((item) => !item.is_published);
    if (q) result = result.filter((item) => item.title.toLowerCase().includes(q));
    return result;
  }, [recordings, statusFilter, q]);

  const toggleOne = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelectedIds((prev) =>
      prev.size === filteredRecordings.length ? new Set() : new Set(filteredRecordings.map((r) => r.id))
    );
  };

  const handleApply = async () => {
    if (selectedIds.size === 0) return;
    const confirmMessage =
      action === "publish" ? `Publish ${selectedIds.size} lyric(s)?` : `Move ${selectedIds.size} lyric(s) to draft?`;
    if (!window.confirm(confirmMessage)) return;
    await bulkPublish.mutateAsync({ lyrics_ids: Array.from(selectedIds), is_published: action === "publish" });
    setSelectedIds(new Set());
  };

  return (
    <div className="min-h-screen bg-zinc-50 pb-8 pt-6 transition-colors duration-300 dark:bg-zinc-950">
      <div className="mx-auto max-w-5xl px-4">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Recordings ({filteredRecordings.length})
          </h1>
          {!!filteredRecordings.length && (
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={toggleAll}
                className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                {selectedIds.size === filteredRecordings.length ? "Unselect all" : "Select all"}
              </button>
              <select
                value={action}
                onChange={(e) => setAction(e.target.value as PublishAction)}
                className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              >
                <option value="publish">Publish</option>
                <option value="draft">Make draft</option>
              </select>
              <button
                type="button"
                onClick={handleApply}
                disabled={selectedIds.size === 0 || bulkPublish.isPending}
                className="col-span-2 rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 sm:col-span-1"
              >
                {bulkPublish.isPending ? "Applying…" : `Apply (${selectedIds.size})`}
              </button>
            </div>
          )}
        </div>

        {isLoading ? (
          <div className="rounded-xl bg-white p-6 text-center shadow-lg dark:bg-gray-800">
            <p className="text-sm text-gray-600 dark:text-gray-300">Loading…</p>
          </div>
        ) : filteredRecordings.length === 0 ? (
          <div className="rounded-xl bg-white p-6 text-center shadow-lg dark:bg-gray-800">
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {q || statusFilter !== "all" ? "No recordings match this filter." : "No songs labelled “Suno” found."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filteredRecordings.map((lyrics) => (
              <div
                key={lyrics.id}
                className="flex flex-col gap-2 rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(lyrics.id)}
                    onChange={() => toggleOne(lyrics.id)}
                    className="h-4 w-4 flex-shrink-0 accent-blue-600"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm text-gray-800 dark:text-gray-100">
                    {lyrics.title}
                  </span>
                  <span
                    className={`flex-shrink-0 text-xs font-medium ${
                      lyrics.is_published
                        ? "text-green-600 dark:text-green-400"
                        : "text-orange-600 dark:text-orange-400"
                    }`}
                  >
                    {lyrics.is_published ? "Published" : "Draft"}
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
                </div>
              </div>
            ))}
          </div>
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
