"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAzwLyricsBlog } from "./AzwLyricsBlogContext";
import {
  useAzwLyrics,
  useAzwLyricsLyricsTitles,
  useBulkAddAzwLyricsLabel,
  useBulkUpdateAzwLyricsPublishStatus,
} from "@/lib/hooks/use-azw-lyrics";
import { AzwLyricsLyricsForm } from "./AzwLyricsLyricsForm";
import { getAzwLyricsBeatNumber } from "./azwLyricsBeatNumbers";

type PublishAction = "publish" | "draft" | "label";
type StatusFilter = "all" | "published" | "draft";

function stripHtml(html: string): string {
  if (!html) return "";
  if (typeof window === "undefined") return html.replace(/<[^>]+>/g, "");
  const doc = new DOMParser().parseFromString(html, "text/html");
  return doc.body.textContent ?? "";
}

export function AzwLyricsAllLyricsContent() {
  const { activeBlog, labels } = useAzwLyricsBlog();
  const { data: lyrics, isLoading } = useAzwLyricsLyricsTitles(activeBlog?.id ?? null);
  const bulkPublish = useBulkUpdateAzwLyricsPublishStatus();
  const bulkAddLabel = useBulkAddAzwLyricsLabel();

  const searchParams = useSearchParams();
  const search = (searchParams.get("q") ?? "").trim();

  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [action, setAction] = useState<PublishAction>("publish");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [actionLabelId, setActionLabelId] = useState<number | "">("");
  const [editingLyricsId, setEditingLyricsId] = useState<number | null>(null);

  const { data: editingLyrics } = useAzwLyrics(editingLyricsId);

  const filtered = useMemo(() => {
    if (!lyrics) return [];
    let result = lyrics;
    if (statusFilter === "published") result = result.filter((item) => item.is_published);
    else if (statusFilter === "draft") result = result.filter((item) => !item.is_published);
    const q = search.trim().toLowerCase();
    if (q) {
      result = result.filter((item) =>
        `${item.title} ${stripHtml(item.verses)} ${stripHtml(item.chorus)}`.toLowerCase().includes(q)
      );
    }
    return result;
  }, [lyrics, statusFilter, search]);

  const toggleOne = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelectedIds((prev) => (prev.size === filtered.length ? new Set() : new Set(filtered.map((item) => item.id))));
  };

  const handleApply = async () => {
    if (selectedIds.size === 0) return;

    if (action === "label") {
      if (!actionLabelId) return;
      const label = labels.find((l) => l.id === actionLabelId);
      if (!label) return;
      if (!window.confirm(`Add the label "${label.name}" to ${selectedIds.size} lyric(s)?`)) return;
      await bulkAddLabel.mutateAsync({
        lyrics_ids: Array.from(selectedIds),
        label_id: label.id,
        beat_number: getAzwLyricsBeatNumber([label.name]) || null,
      });
      setSelectedIds(new Set());
      return;
    }

    const confirmMessage =
      action === "publish" ? `Publish ${selectedIds.size} lyric(s)?` : `Move ${selectedIds.size} lyric(s) to draft?`;
    if (!window.confirm(confirmMessage)) return;
    await bulkPublish.mutateAsync({ lyrics_ids: Array.from(selectedIds), is_published: action === "publish" });
    setSelectedIds(new Set());
  };

  const isApplying = bulkPublish.isPending || bulkAddLabel.isPending;

  return (
    <div className="min-h-screen bg-zinc-50 pb-8 pt-6 transition-colors duration-300 dark:bg-zinc-950">
      <div className="mx-auto max-w-5xl px-4">
        <div className="mb-3">
          <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">All lyrics ({filtered.length})</h1>
        </div>

        {!!lyrics?.length && (
          <div className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            >
              <option value="all">All</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
            </select>
            <button
              type="button"
              onClick={toggleAll}
              disabled={filtered.length === 0}
              className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              {selectedIds.size === filtered.length && filtered.length > 0 ? "Unselect all" : "Select all"}
            </button>
            <select
              value={action}
              onChange={(e) => setAction(e.target.value as PublishAction)}
              className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            >
              <option value="publish">Publish</option>
              <option value="draft">Make draft</option>
              <option value="label">Set label</option>
            </select>
            {action === "label" && (
              <select
                value={actionLabelId}
                onChange={(e) => setActionLabelId(e.target.value ? Number(e.target.value) : "")}
                className="col-span-2 rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 sm:col-span-1"
              >
                <option value="">Select label…</option>
                {labels.map((label) => (
                  <option key={label.id} value={label.id}>
                    {label.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={handleApply}
              disabled={selectedIds.size === 0 || isApplying || (action === "label" && !actionLabelId)}
              className="col-span-2 rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 sm:col-span-1"
            >
              {isApplying ? "Applying…" : `Apply (${selectedIds.size})`}
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="rounded-xl bg-white p-6 text-center shadow-lg dark:bg-gray-800">
            <p className="text-sm text-gray-600 dark:text-gray-300">Loading…</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl bg-white p-6 text-center shadow-lg dark:bg-gray-800">
            <p className="text-sm text-gray-600 dark:text-gray-300">No lyrics found for this filter.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800"
              >
                <input
                  type="checkbox"
                  checked={selectedIds.has(item.id)}
                  onChange={() => toggleOne(item.id)}
                  className="h-4 w-4 flex-shrink-0 accent-blue-600"
                />
                <span className="min-w-0 flex-1 truncate text-sm text-gray-800 dark:text-gray-100">
                  {item.title}
                </span>
                <span
                  className={`flex-shrink-0 text-xs font-medium ${
                    item.is_published ? "text-green-600 dark:text-green-400" : "text-orange-600 dark:text-orange-400"
                  }`}
                >
                  {item.is_published ? "Published" : "Draft"}
                </span>
                <button
                  type="button"
                  onClick={() => setEditingLyricsId(item.id)}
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
            ))}
          </div>
        )}
      </div>

      {activeBlog && (
        <AzwLyricsLyricsForm
          open={editingLyricsId !== null}
          onClose={() => setEditingLyricsId(null)}
          blogId={activeBlog.id}
          labels={labels}
          lyrics={editingLyrics ?? null}
        />
      )}
    </div>
  );
}
