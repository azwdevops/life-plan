"use client";

import { useEffect, useMemo, useState } from "react";
import { useYoutubeTimestampMutations, useYoutubeTimestamps } from "@/lib/hooks/use-youtube-timestamps";
import type { YoutubeWatchTimestamp, YoutubeWatchVideo } from "@/lib/api/youtube-watch-videos";
import { formatTime, parseTime } from "@/lib/time";
import { buildQueue } from "@/lib/timestamp-queue";
import { useYoutubePlayer, type LoopMode } from "@/contexts/YoutubePlayerContext";
import { YoutubeActionsMenu as ActionsMenu } from "./YoutubeActionsMenu";

function parseEndInput(input: string): { value: number | null; valid: boolean } {
  if (!input.trim()) return { value: null, valid: true };
  const value = parseTime(input);
  return { value, valid: value !== null };
}

const NEXT_LOOP: Record<LoopMode, LoopMode> = { off: "once", once: "infinite", infinite: "off" };

const LOOP_TITLE: Record<LoopMode, string> = {
  off: "Loop: off",
  once: "Loop: replay once",
  infinite: "Loop: continuously",
};

const LOOP_COLOR: Record<LoopMode, string> = {
  off: "text-zinc-400 dark:text-zinc-500",
  once: "text-purple-600 dark:text-purple-400",
  infinite: "text-green-600 dark:text-green-400",
};

function cueKey(rowId: number, sec: number): string {
  return `${rowId}-${sec}`;
}

interface Props {
  videoId: number;
  video?: YoutubeWatchVideo;
  filterQuery?: string;
  getCurrentTime?: () => number;
}

export function YoutubeVideoTimestamps({ videoId, video, filterQuery = "", getCurrentTime }: Props) {
  const { playSegment, setSegmentLoop, isPlaying, pausePlayback, resumePlayback, stopPlayback, queue, startQueue } =
    useYoutubePlayer();
  const { data: timestamps, isLoading } = useYoutubeTimestamps(videoId);
  const {
    create: createTimestamp,
    update: updateTimestamp,
    remove: deleteTimestamp,
    bulkRemove: bulkDeleteTimestamps,
  } = useYoutubeTimestampMutations();

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [secondsInput, setSecondsInput] = useState("");
  const [endInput, setEndInput] = useState("");
  const [loops, setLoops] = useState<Record<string, LoopMode>>({});
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [activePlay, setActivePlay] = useState<{ rowId: number; sec: number } | null>(null);
  const queueItem = queue ? queue.items[queue.index] : null;
  const active = queueItem ? { rowId: queueItem.timestampId, sec: queueItem.start } : activePlay;

  const playAll = (ids: number[] | null) => {
    if (!video || !timestamps) return;
    const items = buildQueue([video], timestamps.map((row) => ({ ...row, video_id: video.id })));
    setActivePlay(null);
    setLoops({});
    startQueue(ids ? items.filter((item) => ids.includes(item.timestampId)) : items);
  };

  const visibleRows = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!timestamps) return [];
    if (!q) return timestamps;
    return timestamps.filter((row) => {
      if (row.name.toLowerCase().includes(q)) return true;
      return row.seconds_list.some((sec) => String(sec).includes(q) || formatTime(sec).toLowerCase().includes(q));
    });
  }, [timestamps, filterQuery]);

  useEffect(() => {
    setSelectMode(false);
    setSelectedIds([]);
  }, [videoId]);

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds([]);
  };

  const toggleSelected = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectedVisibleIds = visibleRows.filter((row) => selectedIds.includes(row.id)).map((row) => row.id);

  const allVisibleSelected = visibleRows.length > 0 && visibleRows.every((row) => selectedIds.includes(row.id));

  const toggleSelectAllVisible = () => {
    setSelectedIds(allVisibleSelected ? [] : visibleRows.map((row) => row.id));
  };

  const handleBulkDelete = async () => {
    if (selectedVisibleIds.length === 0) return;
    if (!window.confirm(`Delete ${selectedVisibleIds.length} timestamp${selectedVisibleIds.length === 1 ? "" : "s"}?`)) return;
    await bulkDeleteTimestamps.mutateAsync(selectedVisibleIds);
    exitSelectMode();
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setName("");
    setSecondsInput("");
    setEndInput("");
  };

  const playCue = (row: YoutubeWatchTimestamp, sec: number, loop: LoopMode) => {
    const end = row.end_seconds !== null && row.end_seconds > sec ? row.end_seconds : null;
    setActivePlay({ rowId: row.id, sec });
    setLoops({ [cueKey(row.id, sec)]: loop });
    playSegment(sec, end, loop);
  };

  const togglePlay = (row: YoutubeWatchTimestamp, sec: number, loop: LoopMode) => {
    const isActive = active?.rowId === row.id && active.sec === sec;
    if (!isActive) {
      playCue(row, sec, loop);
      return;
    }
    if (isPlaying) {
      pausePlayback();
      return;
    }
    const reachedEnd = !queue && row.end_seconds !== null && (getCurrentTime?.() ?? 0) >= row.end_seconds - 0.5;
    if (reachedEnd) playCue(row, sec, loop);
    else resumePlayback();
  };

  const stopCue = (sec: number) => {
    stopPlayback(sec);
    setActivePlay(null);
    setLoops({});
  };

  const cycleLoop = (row: YoutubeWatchTimestamp, sec: number) => {
    const key = cueKey(row.id, sec);
    const next = NEXT_LOOP[loops[key] ?? "off"];
    if (!queue && activePlay?.rowId === row.id && activePlay.sec === sec) {
      setLoops({ [key]: next });
      setSegmentLoop(next);
      return;
    }
    playCue(row, sec, next);
  };

  const openAddForm = () => {
    setEditingId(null);
    setName("");
    setSecondsInput("");
    setEndInput("");
    setFormOpen(true);
  };

  const openEditForm = (row: YoutubeWatchTimestamp) => {
    setEditingId(row.id);
    setName(row.name);
    setSecondsInput(formatTime(row.seconds_list[0]));
    setEndInput(row.end_seconds !== null ? formatTime(row.end_seconds) : "");
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const start = parseTime(secondsInput);
    const end = parseEndInput(endInput);
    if (!name.trim() || start === null || !end.valid || (end.value !== null && end.value <= start)) return;
    const cues = [start];

    if (editingId !== null) {
      await updateTimestamp.mutateAsync({
        timestampId: editingId,
        data: { name: name.trim(), seconds_list: cues, end_seconds: end.value },
      });
    } else {
      await createTimestamp.mutateAsync({
        video_id: videoId,
        name: name.trim(),
        seconds_list: cues,
        end_seconds: end.value,
      });
    }
    closeForm();
  };

  const handlePickNow = () => {
    if (!getCurrentTime) return;
    setSecondsInput(formatTime(getCurrentTime()));
  };

  const handlePickEndNow = () => {
    if (!getCurrentTime) return;
    setEndInput(formatTime(getCurrentTime()));
  };

  const handleDuplicate = async (row: YoutubeWatchTimestamp) => {
    await createTimestamp.mutateAsync({
      video_id: videoId,
      name: row.name,
      seconds_list: row.seconds_list,
      end_seconds: row.end_seconds,
    });
  };

  const parsedStart = parseTime(secondsInput);
  const startInvalid = secondsInput.trim() !== "" && parsedStart === null;
  const parsedEnd = parseEndInput(endInput);
  const endInvalid =
    !parsedEnd.valid || (parsedEnd.value !== null && parsedStart !== null && parsedEnd.value <= parsedStart);

  const handleDelete = async (id: number) => {
    if (!window.confirm("Delete this timestamp?")) return;
    await deleteTimestamp.mutateAsync(id);
  };

  return (
    <div className="w-full border-t border-zinc-200 pt-3 dark:border-zinc-700 lg:relative lg:min-w-0 lg:flex-1 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
    <div className="flex w-full flex-col lg:absolute lg:inset-y-0 lg:left-4 lg:right-0 lg:w-auto">
      <div className="mb-1 flex shrink-0 items-center justify-between gap-2">
        <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">Timestamps</p>
        {(timestamps?.length ?? 0) > 0 && (
          <div className="flex items-center gap-1">
            {!selectMode && video && (
              <button
                type="button"
                onClick={() => playAll(null)}
                className="rounded px-1.5 py-0.5 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-900/30"
              >
                Play all
              </button>
            )}
            <button
              type="button"
              onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
              className="rounded px-1.5 py-0.5 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-900/30"
            >
              {selectMode ? "Cancel" : "Select"}
            </button>
          </div>
        )}
      </div>
      {selectMode && (
        <div className="mb-1 flex shrink-0 items-center justify-between gap-2 rounded bg-zinc-100 px-1.5 py-1 text-xs dark:bg-zinc-800">
          <label className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-200">
            <input
              type="checkbox"
              checked={allVisibleSelected}
              onChange={toggleSelectAllVisible}
              className="h-3.5 w-3.5 accent-blue-600"
            />
            All
          </label>
          {video && (
            <button
              type="button"
              onClick={() => {
                playAll(selectedVisibleIds);
                exitSelectMode();
              }}
              disabled={selectedVisibleIds.length === 0}
              className="ml-auto rounded bg-blue-600 px-2 py-0.5 font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Play{selectedVisibleIds.length > 0 ? ` (${selectedVisibleIds.length})` : ""}
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleBulkDelete()}
            disabled={selectedVisibleIds.length === 0 || bulkDeleteTimestamps.isPending}
            className="rounded bg-red-600 px-2 py-0.5 font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Delete{selectedVisibleIds.length > 0 ? ` (${selectedVisibleIds.length})` : ""}
          </button>
        </div>
      )}
      <div className="mb-1 flex max-h-[min(50vh,22rem)] min-h-0 flex-1 flex-col gap-1 overflow-y-auto lg:max-h-none">
        {isLoading ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Loading…</p>
        ) : visibleRows.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {timestamps && timestamps.length > 0 ? "No matches." : "No timestamps yet."}
          </p>
        ) : (
          visibleRows.map((row) => {
            const rowActive = active?.rowId === row.id;
            return (
              <div
                key={row.id}
                onClick={selectMode ? () => toggleSelected(row.id) : undefined}
                className={`flex items-start gap-1 rounded px-1 py-1 text-xs ${selectMode ? "cursor-pointer" : ""} ${
                  rowActive ? "bg-blue-100 ring-1 ring-blue-400 dark:bg-blue-900/50 dark:ring-blue-500" : "bg-zinc-100 dark:bg-zinc-800"
                }`}
              >
                {selectMode && (
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(row.id)}
                    onChange={() => toggleSelected(row.id)}
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`Select ${row.name}`}
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-blue-600"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-zinc-800 dark:text-zinc-100" title={row.name}>
                    {row.name}
                    {row.end_seconds !== null && (
                      <span className="ml-1.5 font-mono text-[0.65rem] font-normal tabular-nums text-zinc-500 dark:text-zinc-400">
                        ends {formatTime(row.end_seconds)}
                      </span>
                    )}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1">
                    {row.seconds_list.map((sec) => {
                      const cueActive = rowActive && active?.sec === sec;
                      const loop = loops[cueKey(row.id, sec)] ?? "off";
                      const cuePlaying = cueActive && isPlaying;
                      return (
                        <span
                          key={cueKey(row.id, sec)}
                          className={`inline-flex items-stretch overflow-hidden rounded text-xs ${
                            cueActive
                              ? "bg-amber-200 text-amber-900 dark:bg-amber-900/70 dark:text-amber-200"
                              : "bg-white text-zinc-600 dark:bg-zinc-900 dark:text-zinc-300"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              togglePlay(row, sec, loop);
                            }}
                            title={cuePlaying ? "Pause" : "Play"}
                            aria-label={cuePlaying ? "Pause" : "Play"}
                            className="flex items-center gap-1 px-2 py-1.5 font-mono tabular-nums hover:bg-black/5 dark:hover:bg-white/10"
                          >
                            {cuePlaying ? (
                              <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
                                <path d="M6 5h4v14H6zM14 5h4v14h-4z" />
                              </svg>
                            ) : (
                              <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
                                <path d="M8 5v14l11-7z" />
                              </svg>
                            )}
                            {formatTime(sec)}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              cycleLoop(row, sec);
                            }}
                            title={LOOP_TITLE[loop]}
                            aria-label={LOOP_TITLE[loop]}
                            className={`relative flex items-center px-1 hover:bg-black/5 dark:hover:bg-white/10 ${
                              LOOP_COLOR[loop]
                            }`}
                          >
                            <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3" />
                              {loop === "once" && (
                                <text
                                  x="12"
                                  y="17"
                                  textAnchor="middle"
                                  fontSize="14"
                                  fontWeight="900"
                                  fill="#16a34a"
                                  stroke="#16a34a"
                                  strokeWidth="0.8"
                                >
                                  1
                                </text>
                              )}
                            </svg>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              stopCue(sec);
                            }}
                            disabled={!cueActive}
                            title="Stop"
                            aria-label="Stop"
                            className="flex items-center px-1.5 hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent dark:hover:bg-white/10"
                          >
                            <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
                              <path d="M6 6h12v12H6z" />
                            </svg>
                          </button>
                        </span>
                      );
                    })}
                  </div>
                </div>
                {!selectMode && (
                  <div onClick={(e) => e.stopPropagation()}>
                    <ActionsMenu
                      items={[
                        { label: "Edit", onClick: () => openEditForm(row) },
                        { label: "Duplicate", onClick: () => void handleDuplicate(row), disabled: createTimestamp.isPending },
                        { label: "Delete", onClick: () => void handleDelete(row.id), destructive: true },
                      ]}
                    />
                  </div>
                )}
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
          <div className="flex items-stretch gap-1.5">
            <input
              type="text"
              placeholder="Start (1:23)"
              value={secondsInput}
              onChange={(e) => setSecondsInput(e.target.value)}
              required
              aria-invalid={startInvalid}
              className={`min-w-0 flex-1 rounded border px-2 py-1 text-xs dark:bg-zinc-900 dark:text-zinc-100 ${
                startInvalid ? "border-red-500" : "border-zinc-300 dark:border-zinc-600"
              }`}
            />
            {getCurrentTime && (
              <button
                type="button"
                onClick={handlePickNow}
                title="Use the video's current time as the start"
                className="shrink-0 rounded border border-blue-600 px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:border-blue-400 dark:text-blue-400 dark:hover:bg-blue-900/30"
              >
                Now
              </button>
            )}
          </div>
          {startInvalid && <p className="text-[0.65rem] text-red-600 dark:text-red-400">Use a time like 1:23, 1:02:03 or 83.</p>}
          <div className="flex items-stretch gap-1.5">
            <input
              type="text"
              placeholder="End (optional)"
              value={endInput}
              onChange={(e) => setEndInput(e.target.value)}
              aria-invalid={endInvalid}
              className={`min-w-0 flex-1 rounded border px-2 py-1 text-xs dark:bg-zinc-900 dark:text-zinc-100 ${
                endInvalid ? "border-red-500" : "border-zinc-300 dark:border-zinc-600"
              }`}
            />
            {getCurrentTime && (
              <button
                type="button"
                onClick={handlePickEndNow}
                title="Use the video's current time as the end"
                className="shrink-0 rounded border border-blue-600 px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:border-blue-400 dark:text-blue-400 dark:hover:bg-blue-900/30"
              >
                Now
              </button>
            )}
          </div>
          {endInvalid && (
            <p className="text-[0.65rem] text-red-600 dark:text-red-400">
              End must be a time after the start, like 1:23.
            </p>
          )}
          <div className="flex justify-end gap-1.5">
            <button type="button" onClick={closeForm} className="rounded px-2 py-1 text-xs text-zinc-600 hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-zinc-700">
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim() || parsedStart === null || endInvalid}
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
    </div>
  );
}
