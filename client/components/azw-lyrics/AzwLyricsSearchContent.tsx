"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAzwLyricsBlog } from "./AzwLyricsBlogContext";
import { useAzwLyricsSearch } from "@/lib/hooks/use-azw-lyrics";
import { AzwLyricsLyricsForm } from "./AzwLyricsLyricsForm";
import type { AzwLyricsLyricsApi } from "@/lib/api/azw-lyrics";

export function AzwLyricsSearchContent() {
  const { activeBlog, labels } = useAzwLyricsBlog();
  const searchParams = useSearchParams();
  const query = (searchParams.get("q") ?? "").trim();
  const { data: results, isLoading } = useAzwLyricsSearch(activeBlog?.id ?? null, query);
  const [editingLyrics, setEditingLyrics] = useState<AzwLyricsLyricsApi | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);

  return (
    <div className="min-h-screen bg-zinc-50 pb-8 pt-6 transition-colors duration-300 dark:bg-zinc-950">
      <div className="mx-auto max-w-4xl px-4">
        {query && (
          <>
            <h2 className="mb-3 text-sm text-zinc-600 dark:text-zinc-400">
              {isLoading ? "Searching…" : `${results?.length ?? 0} result(s) found for "${query}"`}
            </h2>

            {!isLoading && (!results || results.length === 0) && (
              <div className="rounded-xl bg-white p-6 text-center shadow-lg dark:bg-gray-800">
                <p className="text-sm text-gray-600 dark:text-gray-300">No lyrics found.</p>
              </div>
            )}

            {!isLoading && !!results?.length && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {results.map((lyrics) => (
                  <div
                    key={lyrics.id}
                    className="flex flex-col gap-2 rounded-xl bg-white p-4 shadow-lg dark:bg-gray-800"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="min-w-0 truncate text-sm font-semibold text-blue-600 dark:text-blue-400">
                        {lyrics.title}
                      </h3>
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
                    <div
                      className="prose prose-sm line-clamp-3 max-w-none text-gray-600 dark:prose-invert dark:text-gray-300"
                      dangerouslySetInnerHTML={{ __html: lyrics.verses }}
                    />
                    {lyrics.labels.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {lyrics.labels.map((label) => (
                          <span
                            key={label.id}
                            className="rounded-full border border-zinc-300 px-2 py-0.5 text-xs text-zinc-600 dark:border-zinc-600 dark:text-zinc-300"
                          >
                            {label.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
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
