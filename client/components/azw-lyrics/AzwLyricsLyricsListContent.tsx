"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAzwLyricsBlog } from "./AzwLyricsBlogContext";
import { useAzwLyricsLabelLyrics } from "@/lib/hooks/use-azw-lyrics";
import { AzwLyricsLyricsForm } from "./AzwLyricsLyricsForm";
import type { AzwLyricsLyricsApi } from "@/lib/api/azw-lyrics";

function stripHtml(html: string): string {
  if (!html) return "";
  if (typeof window === "undefined") return html.replace(/<[^>]+>/g, "");
  const doc = new DOMParser().parseFromString(html, "text/html");
  return doc.body.textContent ?? "";
}

// Each lyrics item fills the viewport below the header (minus a bit of
// breathing room) rather than sitting in a boxed card, so verses/chorus are
// readable at a glance without scrolling the whole page - matches the
// standalone AZW Lyrics app's lyrics-list view.
const ITEM_HEIGHT = "calc(100vh - 3rem - 40px)";

export function AzwLyricsLyricsListContent({ labelId }: { labelId: number }) {
  const { activeBlog, labels } = useAzwLyricsBlog();
  const { data: lyricsList, isLoading } = useAzwLyricsLabelLyrics(labelId);
  const searchParams = useSearchParams();
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingLyrics, setEditingLyrics] = useState<AzwLyricsLyricsApi | null>(null);

  const filteredLyricsList = useMemo(() => {
    if (!lyricsList) return [];
    if (!q) return lyricsList;
    return lyricsList.filter((lyrics) =>
      `${lyrics.title} ${stripHtml(lyrics.verses)} ${stripHtml(lyrics.chorus)}`.toLowerCase().includes(q)
    );
  }, [lyricsList, q]);

  const openEdit = (lyrics: AzwLyricsLyricsApi) => {
    setEditingLyrics(lyrics);
    setIsFormOpen(true);
  };

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-zinc-50 dark:bg-zinc-950">
        <p className="text-sm text-gray-600 dark:text-gray-300">Loading…</p>
      </div>
    );
  }

  if (!filteredLyricsList || filteredLyricsList.length === 0) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-zinc-50 px-4 text-center dark:bg-zinc-950">
        <p className="text-sm text-gray-600 dark:text-gray-300">
          {q ? "No lyrics match this filter." : "No lyrics in this label yet."}
        </p>
      </div>
    );
  }

  return (
    <div className="w-full bg-zinc-50 dark:bg-zinc-950">
      {filteredLyricsList.map((lyrics) => (
        <div
          key={lyrics.id}
          className="flex w-full flex-col border-b-4 border-indigo-500 last:border-b-0 md:flex-row dark:border-indigo-400"
          style={{ height: ITEM_HEIGHT }}
        >
          <div className="order-2 flex-[0.85] overflow-y-auto bg-gradient-to-br from-gray-50 to-gray-100 p-4 dark:from-zinc-800 dark:to-zinc-900 md:order-1 md:p-6">
            <div className="mb-2 flex items-start justify-between gap-2">
              <h2 className="min-w-0 truncate text-xl font-bold text-indigo-600 dark:text-white">
                {lyrics.title}
                {!lyrics.is_published && (
                  <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                    Draft
                  </span>
                )}
              </h2>
              <button
                type="button"
                onClick={() => openEdit(lyrics)}
                title="Edit lyrics"
                aria-label="Edit lyrics"
                className="flex-shrink-0 rounded-full p-2 text-indigo-600 hover:bg-indigo-100 dark:text-indigo-400 dark:hover:bg-indigo-900/30"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                  />
                </svg>
              </button>
            </div>
            <div
              className="text-3xl leading-none text-gray-700 [&_br]:hidden [&_em]:italic [&_p]:mb-16 [&_strong]:font-bold dark:text-gray-200"
              dangerouslySetInnerHTML={{ __html: lyrics.verses }}
            />
          </div>

          <div className="order-1 flex-[0.15] overflow-y-auto bg-gradient-to-br from-gray-200 to-gray-300 p-4 text-center dark:from-zinc-700 dark:to-zinc-600 md:order-2">
            {lyrics.has_chorus && lyrics.chorus ? (
              <>
                <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-700 dark:text-gray-100">
                  Chorus
                </h3>
                <div
                  className="mx-auto text-3xl leading-none text-gray-700 [&_br]:hidden [&_em]:italic [&_p]:mb-16 [&_strong]:font-bold dark:text-gray-100"
                  dangerouslySetInnerHTML={{ __html: lyrics.chorus }}
                />
              </>
            ) : (
              <p className="text-sm italic text-gray-400 dark:text-gray-500">No chorus</p>
            )}
          </div>
        </div>
      ))}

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
