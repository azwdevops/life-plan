"use client";

import { useSearchParams } from "next/navigation";
import { useAzwLyricsLabelLyricsTitles } from "@/lib/hooks/use-azw-lyrics";

export function AzwLyricsLabelSongsContent() {
  const searchParams = useSearchParams();
  const labelIdParam = searchParams.get("labelId");
  const labelId = labelIdParam ? Number(labelIdParam) : null;
  const { data: titles, isLoading } = useAzwLyricsLabelLyricsTitles(labelId);

  return (
    <div className="min-h-screen bg-zinc-50 pb-8 pt-6 transition-colors duration-300 dark:bg-zinc-950">
      <div className="mx-auto max-w-5xl px-4">
        {!labelId ? (
          <div className="rounded-xl bg-white p-6 text-center shadow-lg dark:bg-gray-800">
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Select a label in the header and click the search icon to see its songs.
            </p>
          </div>
        ) : isLoading ? (
          <div className="rounded-xl bg-white p-6 text-center shadow-lg dark:bg-gray-800">
            <p className="text-sm text-gray-600 dark:text-gray-300">Loading…</p>
          </div>
        ) : !titles || titles.length === 0 ? (
          <div className="rounded-xl bg-white p-6 text-center shadow-lg dark:bg-gray-800">
            <p className="text-sm text-gray-600 dark:text-gray-300">No songs found for this label.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {titles.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-zinc-300 bg-white px-4 py-3 text-sm text-zinc-800 shadow-sm odd:bg-white even:bg-zinc-50 dark:border-zinc-600 dark:text-zinc-200 odd:dark:bg-zinc-800/60 even:dark:bg-zinc-800"
              >
                {item.title}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
