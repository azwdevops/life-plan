"use client";

import { useState } from "react";
import { RightDrawer } from "@/components/RightDrawer";
import type { YoutubeWatchPlaylist } from "@/lib/api/youtube-watch-videos";
import { YoutubeActionsMenu } from "./YoutubeActionsMenu";

interface Props {
  open: boolean;
  onClose: () => void;
  playlists: YoutubeWatchPlaylist[];
  isLoading: boolean;
  error: Error | null;
  selectedIds: number[] | null;
  onChange: (next: number[] | null) => void;
  onAdd: () => void;
  onEdit: (playlist: YoutubeWatchPlaylist) => void;
  onDelete: (playlist: YoutubeWatchPlaylist) => void;
}

export function PlaylistFilterDrawer({
  open,
  onClose,
  playlists,
  isLoading,
  error,
  selectedIds,
  onChange,
  onAdd,
  onEdit,
  onDelete,
}: Props) {
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const visible = term ? playlists.filter((playlist) => playlist.name.toLowerCase().includes(term)) : playlists;

  const toggle = (id: number) => {
    const current = selectedIds ?? playlists.map((playlist) => playlist.id);
    onChange(current.includes(id) ? current.filter((selected) => selected !== id) : [...current, id]);
  };

  return (
    <RightDrawer
      open={open}
      onClose={onClose}
      title="Playlists"
      actions={
        <>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search playlists..."
            aria-label="Search playlists"
            className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
          />
          <button
            type="button"
            onClick={onAdd}
            aria-label="Add playlist"
            className="shrink-0 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            + Add
          </button>
        </>
      }
    >
      {isLoading ? (
        <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">Loading playlists...</p>
      ) : error ? (
        <p className="py-10 text-center text-sm text-red-600 dark:text-red-400">{error.message}</p>
      ) : playlists.length === 0 ? (
        <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">No playlists yet.</p>
      ) : (
        <>
          <label className="flex cursor-pointer items-center gap-3 border-b border-zinc-200 px-2 py-3 text-sm font-semibold text-zinc-900 dark:border-zinc-700 dark:text-zinc-100">
            <input
              type="checkbox"
              checked={selectedIds === null}
              ref={(element) => {
                if (element) element.indeterminate = selectedIds !== null && selectedIds.length > 0;
              }}
              onChange={(e) => onChange(e.target.checked ? null : [])}
              className="h-4 w-4 accent-blue-600"
            />
            Select all
          </label>
          {visible.length === 0 ? (
            <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">No playlists match your search.</p>
          ) : (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {visible.map((playlist) => (
                <li key={playlist.id} className="flex items-center gap-2">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-2 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds === null || selectedIds.includes(playlist.id)}
                      onChange={() => toggle(playlist.id)}
                      className="h-4 w-4 shrink-0 accent-blue-600"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {playlist.name}
                      </span>
                      {playlist.description && (
                        <span className="line-clamp-2 text-xs text-zinc-500 dark:text-zinc-400">
                          {playlist.description}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
                      {playlist.videos_count} video{playlist.videos_count === 1 ? "" : "s"}
                    </span>
                  </label>
                  <YoutubeActionsMenu
                    items={[
                      { label: "Edit", onClick: () => onEdit(playlist) },
                      { label: "Delete", destructive: true, onClick: () => onDelete(playlist) },
                    ]}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </RightDrawer>
  );
}
