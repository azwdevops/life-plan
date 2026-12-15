"use client";

import { useMemo, useState } from "react";
import {
  useAzwLyricsVideoTimestamps,
  useCreateAzwLyricsVideoTimestamp,
  useDeleteAzwLyricsVideoTimestamp,
  useUpdateAzwLyricsVideoTimestamp,
} from "@/lib/hooks/use-azw-lyrics";
import type { AzwLyricsVideoTimestampApi } from "@/lib/api/azw-lyrics";

function formatSecondsAsTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

function parseSecondsListInput(input: string): number[] {
  const parts = input.split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean);
  const out: number[] = [];
  for (const p of parts) {
    const n = parseInt(p, 10);
    if (Number.isFinite(n) && n >= 0) out.push(n);
  }
  return [...new Set(out)].sort((a, b) => a - b);
}

interface Props {
  videoId: number;
  blogId: number;
  filterQuery?: string;
  onTimestampPlay: (seconds: number) => void;
}

export function AzwLyricsVideoTimestamps({ videoId, blogId, filterQuery = "", onTimestampPlay }: Props) {
  const { data: timestamps, isLoading } = useAzwLyricsVideoTimestamps(videoId, blogId);
  const createTimestamp = useCreateAzwLyricsVideoTimestamp();
  const updateTimestamp = useUpdateAzwLyricsVideoTimestamp();
  const deleteTimestamp = useDeleteAzwLyricsVideoTimestamp();

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [secondsInput, setSecondsInput] = useState("");
  const [activePlay, setActivePlay] = useState<{ rowId: number; sec: number } | null>(null);

  const visibleRows = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!timestamps) return [];
    if (!q) return timestamps;
    return timestamps.filter((row) => {
      if (row.name.toLowerCase().includes(q)) return true;
      return row.seconds_list.some((sec) => String(sec).includes(q) || formatSecondsAsTime(sec).toLowerCase().includes(q));
    });
  }, [timestamps, filterQuery]);

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setName("");
    setSecondsInput("");
  };

  const openAddForm = () => {
    setEditingId(null);
    setName("");
    setSecondsInput("");
    setFormOpen(true);
  };

  const openEditForm = (row: AzwLyricsVideoTimestampApi) => {
    setEditingId(row.id);
    setName(row.name);
    setSecondsInput(row.seconds_list.join(", "));
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cues = parseSecondsListInput(secondsInput);
    if (!name.trim() || cues.length === 0) return;

    if (editingId !== null) {
      await updateTimestamp.mutateAsync({ timestampId: editingId, data: { blog_id: blogId, name: name.trim(), seconds_list: cues } });
    } else {
      await createTimestamp.mutateAsync({ video_id: videoId, blog_id: blogId, name: name.trim(), seconds_list: cues });
    }
    closeForm();
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm("Delete this timestamp?")) return;
    await deleteTimestamp.mutateAsync({ timestampId: id, blogId });
  };

  return (
    <div className="flex w-full shrink-0 flex-col border-t border-zinc-200 pt-3 dark:border-zinc-700 lg:h-full lg:w-72 lg:flex-1 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
      <p className="mb-1 shrink-0 text-xs font-semibold text-zinc-600 dark:text-zinc-300">Timestamps</p>
      <div className="mb-1 flex max-h-[min(50vh,22rem)] min-h-0 flex-1 flex-col gap-1 overflow-y-auto lg:max-h-none">
        {isLoading ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Loading…</p>
        ) : visibleRows.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {timestamps && timestamps.length > 0 ? "No matches." : "No timestamps yet."}
          </p>
        ) : (
          visibleRows.map((row) => {
            const rowActive = activePlay?.rowId === row.id;
            return (
              <div
                key={row.id}
                className={`flex items-start gap-1 rounded px-1 py-1 text-xs ${
                  rowActive ? "bg-blue-100 ring-1 ring-blue-400 dark:bg-blue-900/50 dark:ring-blue-500" : "bg-zinc-100 dark:bg-zinc-800"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-zinc-800 dark:text-zinc-100" title={row.name}>
                    {row.name}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1">
                    {row.seconds_list.map((sec) => {
                      const cueActive = rowActive && activePlay?.sec === sec;
                      return (
                        <button
                          key={`${row.id}-${sec}`}
                          type="button"
                          onClick={() => {
                            setActivePlay({ rowId: row.id, sec });
                            onTimestampPlay(sec);
                          }}
                          className={`rounded px-1.5 py-0.5 font-mono text-[0.65rem] tabular-nums ${
                            cueActive
                              ? "bg-amber-200 text-amber-900 dark:bg-amber-900/70 dark:text-amber-200"
                              : "bg-white text-zinc-600 hover:bg-zinc-50 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          }`}
                        >
                          ▶ {formatSecondsAsTime(sec)}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex shrink-0 gap-0.5">
                  <button
                    type="button"
                    onClick={() => openEditForm(row)}
                    aria-label={`Edit ${row.name}`}
                    className="rounded p-1 text-zinc-500 hover:bg-zinc-200 dark:text-zinc-400 dark:hover:bg-zinc-700"
                  >
                    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                      />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(row.id)}
                    aria-label={`Delete ${row.name}`}
                    className="rounded p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30"
                  >
                    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                      />
                    </svg>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {formOpen ? (
        <form onSubmit={handleSubmit} className="flex shrink-0 flex-col gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 p-2 dark:border-zinc-700 dark:bg-zinc-800">
          <input
            autoFocus
            type="text"
            placeholder="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="rounded border border-zinc-300 px-2 py-1 text-xs dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <input
            type="text"
            placeholder="Seconds, e.g. 30, 90"
            value={secondsInput}
            onChange={(e) => setSecondsInput(e.target.value)}
            required
            className="rounded border border-zinc-300 px-2 py-1 text-xs dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <div className="flex justify-end gap-1.5">
            <button type="button" onClick={closeForm} className="rounded px-2 py-1 text-xs text-zinc-600 hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-zinc-700">
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim() || parseSecondsListInput(secondsInput).length === 0}
              className="rounded bg-blue-600 px-2 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              Save
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={openAddForm}
          className="self-start rounded-md border border-zinc-300 px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          + Add
        </button>
      )}
    </div>
  );
}
