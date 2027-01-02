"use client";

import { useState } from "react";
import { useYoutubePlayback, useYoutubePlayer } from "@/contexts/YoutubePlayerContext";
import { formatTime, parseTime } from "@/lib/time";

const iconButtonClass =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-30 dark:text-zinc-300 dark:hover:bg-zinc-700";

export function GoToTime() {
  const { seekAndPlay } = useYoutubePlayer();
  const { durationSec } = useYoutubePlayback();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const seconds = parseTime(value);
    if (seconds === null) {
      setError("Use a time like 1:23, 1:02:03 or 83.");
      return;
    }
    if (durationSec > 0 && seconds >= durationSec) {
      setError(`The video is only ${formatTime(durationSec)} long.`);
      return;
    }
    setError(null);
    seekAndPlay(seconds);
    setValue("");
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          placeholder="Go to 1:23"
          aria-label="Go to time"
          aria-invalid={error !== null}
          className="min-w-0 flex-1 rounded border border-zinc-300 px-2 py-1 text-xs dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100 sm:w-28 sm:flex-none"
        />
        <button
          type="submit"
          disabled={!value.trim()}
          className="shrink-0 rounded bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          Go
        </button>
      </div>
      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
    </form>
  );
}

export function PlayQueueBar() {
  const { queue, stepQueue, toggleQueueRepeat, closeNow } = useYoutubePlayer();
  if (!queue) return null;
  const item = queue.items[queue.index];
  const total = queue.items.length;

  return (
    <div className="flex flex-col gap-1 rounded-lg bg-zinc-100 px-3 py-2 dark:bg-zinc-800 sm:flex-row sm:items-center sm:gap-3">
      <p className="min-w-0 flex-1 truncate text-sm text-zinc-800 dark:text-zinc-100" title={item.name}>
        <span className="mr-2 tabular-nums text-zinc-500 dark:text-zinc-400">
          {queue.index + 1} / {total}
        </span>
        {item.name}
      </p>
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => stepQueue(-1)}
          disabled={!queue.repeat && queue.index === 0}
          aria-label="Previous timestamp"
          title="Previous"
          className={iconButtonClass}
        >
          <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path d="M6 5h2v14H6zM19 5v14L9 12z" />
          </svg>
        </button>
        <button
          type="button"
          onClick={() => stepQueue(1)}
          disabled={!queue.repeat && queue.index === total - 1}
          aria-label="Next timestamp"
          title="Next"
          className={iconButtonClass}
        >
          <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path d="M16 5h2v14h-2zM5 5l10 7-10 7z" />
          </svg>
        </button>
        <button
          type="button"
          onClick={toggleQueueRepeat}
          aria-pressed={queue.repeat}
          aria-label="Repeat all"
          title={queue.repeat ? "Repeat all: on" : "Repeat all: off"}
          className={`${iconButtonClass} ${queue.repeat ? "bg-green-100 !text-green-700 dark:bg-green-900/40 dark:!text-green-300" : ""}`}
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" d="M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3" />
          </svg>
        </button>
        <button type="button" onClick={closeNow} aria-label="Stop play all" title="Stop" className={iconButtonClass}>
          <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path d="M6 6h12v12H6z" />
          </svg>
        </button>
      </div>
    </div>
  );
}
