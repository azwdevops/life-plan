"use client";

import { useState } from "react";
import { RightDrawer } from "@/components/RightDrawer";
import { useBulkUpdateYoutubeWatchPlaylists } from "@/lib/hooks/use-youtube-watch-videos";
import type { YoutubeWatchPlaylist, YoutubeWatchVideo } from "@/lib/api/youtube-watch-videos";

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  onAdd: () => void;
  playlists: YoutubeWatchPlaylist[];
  videos: YoutubeWatchVideo[];
}

type Membership = "all" | "some" | "none";

export function BulkPlaylistDrawer({ open, onClose, onSaved, onAdd, playlists, videos }: Props) {
  const saveMutation = useBulkUpdateYoutubeWatchPlaylists();
  const [search, setSearch] = useState("");
  const [changes, setChanges] = useState<Record<number, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const term = search.trim().toLowerCase();
  const visible = term ? playlists.filter((playlist) => playlist.name.toLowerCase().includes(term)) : playlists;
  const changedIds = playlists.filter((playlist) => playlist.id in changes).map((playlist) => playlist.id);

  const savedMembership = (playlistId: number): Membership => {
    const count = videos.filter((video) => video.playlists.some((playlist) => playlist.id === playlistId)).length;
    if (count === 0) return "none";
    return count === videos.length ? "all" : "some";
  };

  const toggle = (playlistId: number) => {
    const saved = savedMembership(playlistId);
    setChanges((prev) => {
      const next = { ...prev };
      if (saved === "some") {
        if (!(playlistId in prev)) next[playlistId] = true;
        else if (prev[playlistId]) next[playlistId] = false;
        else delete next[playlistId];
      } else if (playlistId in prev) delete next[playlistId];
      else next[playlistId] = saved === "none";
      return next;
    });
  };

  const save = async () => {
    setError(null);
    try {
      await saveMutation.mutateAsync({
        video_ids: videos.map((video) => video.id),
        add_playlist_ids: changedIds.filter((id) => changes[id]),
        remove_playlist_ids: changedIds.filter((id) => !changes[id]),
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update playlists");
    }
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
      footer={
        <div className="flex flex-col gap-2">
          {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setChanges({})}
              disabled={changedIds.length === 0}
              className="rounded-lg border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Discard
            </button>
            <button
              type="button"
              onClick={() => void save()}
              disabled={changedIds.length === 0 || videos.length === 0 || saveMutation.isPending}
              className="flex-1 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saveMutation.isPending ? "Saving..." : `Save changes (${changedIds.length})`}
            </button>
          </div>
        </div>
      }
    >
      <p className="px-2 pb-2 text-sm text-zinc-500 dark:text-zinc-400">
        {videos.length} video{videos.length === 1 ? "" : "s"} selected
      </p>
      {playlists.length === 0 ? (
        <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">No playlists yet.</p>
      ) : visible.length === 0 ? (
        <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">No playlists match your search.</p>
      ) : (
        <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {visible.map((playlist) => {
            const state: Membership =
              playlist.id in changes ? (changes[playlist.id] ? "all" : "none") : savedMembership(playlist.id);
            return (
              <li key={playlist.id}>
                <label className="flex cursor-pointer items-center gap-3 px-2 py-3">
                  <input
                    type="checkbox"
                    checked={state === "all"}
                    ref={(element) => {
                      if (element) element.indeterminate = state === "some";
                    }}
                    onChange={() => toggle(playlist.id)}
                    className="h-4 w-4 shrink-0 accent-blue-600"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {playlist.name}
                  </span>
                  {playlist.id in changes ? (
                    <span className="shrink-0 text-xs font-medium text-blue-600 dark:text-blue-400">
                      {changes[playlist.id] ? "Will add" : "Will remove"}
                    </span>
                  ) : (
                    state === "some" && (
                      <span className="shrink-0 text-xs text-zinc-500 dark:text-zinc-400">Some</span>
                    )
                  )}
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </RightDrawer>
  );
}
