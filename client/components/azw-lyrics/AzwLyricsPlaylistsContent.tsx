"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAzwLyricsBlog } from "./AzwLyricsBlogContext";
import {
  useAzwLyricsPlaylists,
  useAzwLyricsPlaylistVideos,
  useAzwLyricsVideos,
  useCreateAzwLyricsPlaylist,
  useCreateAzwLyricsVideo,
  useDeleteAzwLyricsPlaylist,
  useDeleteAzwLyricsVideo,
  useUpdateAzwLyricsPlaylist,
  useUpdateAzwLyricsVideo,
} from "@/lib/hooks/use-azw-lyrics";
import type { AzwLyricsPlaylistApi, AzwLyricsVideoApi } from "@/lib/api/azw-lyrics";
import { RightDrawer } from "@/components/RightDrawer";
import { AzwLyricsYouTubePlayer, type AzwLyricsYouTubePlayerHandle } from "./AzwLyricsYouTubePlayer";
import { AzwLyricsVideoTimestamps } from "./AzwLyricsVideoTimestamps";

function formatSecondsAsTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

function ActionsMenu({ items }: { items: { label: string; onClick: () => void; destructive?: boolean; disabled?: boolean }[] }) {
  const [open, setOpen] = useState(false);
  const [menuFixed, setMenuFixed] = useState<{ top: number; right: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const updateMenuPosition = useCallback(() => {
    const el = buttonRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const offset = { x: 0, y: 0 };
    setMenuFixed({
      top: r.bottom + 4 + offset.y,
      right: window.innerWidth - r.right - offset.x,
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setMenuFixed(null);
      return;
    }
    updateMenuPosition();
    const onScrollOrResize = () => updateMenuPosition();
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open, updateMenuPosition]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  return (
    <div ref={rootRef} onClick={(e) => e.stopPropagation()}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="More actions"
        onClick={() => setOpen((o) => !o)}
        className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
      >
        <svg className="h-4 w-4" viewBox="0 0 17 17" fill="currentColor" aria-hidden>
          <path d="M16 2v2h-11v-2h11zM5 9h11v-2h-11v2zM5 14h11v-2h-11v2zM2 2c-0.552 0-1 0.447-1 1s0.448 1 1 1 1-0.447 1-1-0.448-1-1-1zM2 7c-0.552 0-1 0.447-1 1s0.448 1 1 1 1-0.447 1-1-0.448-1-1-1zM2 12c-0.552 0-1 0.447-1 1s0.448 1 1 1 1-0.447 1-1-0.448-1-1-1z" />
        </svg>
      </button>
      {open && menuFixed ? (
        <ul
          className="fixed z-[70] min-w-36 rounded-lg border border-zinc-200 bg-white py-1 text-sm shadow-lg dark:border-zinc-600 dark:bg-zinc-900"
          style={{ top: menuFixed.top, right: menuFixed.right }}
          role="menu"
        >
          {items.map((item) => (
            <li role="none" key={item.label}>
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                className={`w-full px-3 py-2 text-left hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-zinc-800 ${
                  item.destructive ? "text-red-600 dark:text-red-400" : "text-zinc-800 dark:text-zinc-200"
                }`}
                onClick={() => {
                  setOpen(false);
                  item.onClick();
                }}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function AzwLyricsPlaylistsContent() {
  const { activeBlog } = useAzwLyricsBlog();
  const blogId = activeBlog?.id ?? null;

  const { data: playlists } = useAzwLyricsPlaylists(blogId);
  const { data: allVideos } = useAzwLyricsVideos(blogId);

  const [selectedPlaylist, setSelectedPlaylist] = useState<AzwLyricsPlaylistApi | null>(null);
  const { data: playlistVideos } = useAzwLyricsPlaylistVideos(selectedPlaylist?.id ?? null);
  const [currentVideo, setCurrentVideo] = useState<AzwLyricsVideoApi | null>(null);

  const [playlistFilter, setPlaylistFilter] = useState("");
  const [videoFilter, setVideoFilter] = useState("");
  const [timestampFilter, setTimestampFilter] = useState("");
  const [mainPlaybackSec, setMainPlaybackSec] = useState(0);
  const [mainDurationSec, setMainDurationSec] = useState(0);

  const playerRef = useRef<AzwLyricsYouTubePlayerHandle>(null);

  useEffect(() => {
    setTimestampFilter("");
    setMainPlaybackSec(0);
    setMainDurationSec(0);
  }, [currentVideo?.id]);

  const createPlaylist = useCreateAzwLyricsPlaylist();
  const updatePlaylist = useUpdateAzwLyricsPlaylist();
  const deletePlaylist = useDeleteAzwLyricsPlaylist();
  const createVideo = useCreateAzwLyricsVideo();
  const updateVideo = useUpdateAzwLyricsVideo();
  const deleteVideo = useDeleteAzwLyricsVideo();

  const [playlistDrawerOpen, setPlaylistDrawerOpen] = useState(false);
  const [editingPlaylist, setEditingPlaylist] = useState<AzwLyricsPlaylistApi | null>(null);
  const [playlistName, setPlaylistName] = useState("");
  const [playlistDescription, setPlaylistDescription] = useState("");

  const [videoDrawerOpen, setVideoDrawerOpen] = useState(false);
  const [editingVideo, setEditingVideo] = useState<AzwLyricsVideoApi | null>(null);
  const [videoTitle, setVideoTitle] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [videoDescription, setVideoDescription] = useState("");
  const [videoPlaylistIds, setVideoPlaylistIds] = useState<number[]>([]);

  const openAddPlaylist = () => {
    setEditingPlaylist(null);
    setPlaylistName("");
    setPlaylistDescription("");
    setPlaylistDrawerOpen(true);
  };

  const openEditPlaylist = (playlist: AzwLyricsPlaylistApi) => {
    setEditingPlaylist(playlist);
    setPlaylistName(playlist.name);
    setPlaylistDescription(playlist.description ?? "");
    setPlaylistDrawerOpen(true);
  };

  const handlePlaylistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blogId || !playlistName.trim()) return;
    if (editingPlaylist) {
      await updatePlaylist.mutateAsync({
        playlistId: editingPlaylist.id,
        data: { name: playlistName.trim(), description: playlistDescription },
      });
    } else {
      await createPlaylist.mutateAsync({ name: playlistName.trim(), description: playlistDescription, blog_id: blogId });
    }
    setPlaylistDrawerOpen(false);
  };

  const handleDeletePlaylist = async (playlist: AzwLyricsPlaylistApi) => {
    if (playlist.videos_count > 0) {
      window.alert("Cannot delete a playlist with videos. Remove its videos first.");
      return;
    }
    if (!window.confirm(`Delete "${playlist.name}"?`)) return;
    await deletePlaylist.mutateAsync(playlist.id);
    if (selectedPlaylist?.id === playlist.id) {
      setSelectedPlaylist(null);
      setCurrentVideo(null);
    }
  };

  const openAddVideo = () => {
    setEditingVideo(null);
    setVideoTitle("");
    setVideoUrl("");
    setVideoDescription("");
    setVideoPlaylistIds(selectedPlaylist ? [selectedPlaylist.id] : []);
    setVideoDrawerOpen(true);
  };

  const openEditVideo = (video: AzwLyricsVideoApi) => {
    setEditingVideo(video);
    setVideoTitle(video.title);
    setVideoUrl(video.youtube_url);
    setVideoDescription(video.description ?? "");
    setVideoPlaylistIds(video.playlists.map((p) => p.id));
    setVideoDrawerOpen(true);
  };

  const handleVideoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blogId || !videoTitle.trim() || !videoUrl.trim()) return;
    if (editingVideo) {
      await updateVideo.mutateAsync({
        videoId: editingVideo.id,
        data: { title: videoTitle.trim(), description: videoDescription, playlist_ids: videoPlaylistIds },
      });
    } else {
      await createVideo.mutateAsync({
        title: videoTitle.trim(),
        youtube_url: videoUrl.trim(),
        description: videoDescription,
        blog_id: blogId,
        playlist_ids: videoPlaylistIds,
      });
    }
    setVideoDrawerOpen(false);
  };

  const handleDeleteVideo = async (video: AzwLyricsVideoApi) => {
    if (!window.confirm(`Delete "${video.title}"?`)) return;
    await deleteVideo.mutateAsync(video.id);
    if (currentVideo?.id === video.id) setCurrentVideo(null);
  };

  const togglePlaylistId = (id: number) => {
    setVideoPlaylistIds((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  };

  const filteredPlaylists = useMemo(
    () => (playlists ?? []).filter((p) => !playlistFilter.trim() || p.name.toLowerCase().includes(playlistFilter.toLowerCase())),
    [playlists, playlistFilter]
  );

  const videosForGrid = selectedPlaylist ? playlistVideos ?? [] : allVideos ?? [];
  const filteredGridVideos = useMemo(
    () => videosForGrid.filter((v) => !videoFilter.trim() || v.title.toLowerCase().includes(videoFilter.toLowerCase())),
    [videosForGrid, videoFilter]
  );

  if (!activeBlog) {
    return (
      <div className="min-h-screen bg-zinc-50 pb-8 pt-6 dark:bg-zinc-950">
        <div className="mx-auto max-w-5xl px-4">
          <div className="rounded-xl bg-white p-6 text-center shadow-lg dark:bg-gray-800">
            <p className="text-sm text-gray-600 dark:text-gray-300">Select a blog to manage its playlists.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 pb-8 pt-6 transition-colors duration-300 dark:bg-zinc-950">
      <div className="mx-auto max-w-5xl px-4">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="text"
            placeholder="Search playlists…"
            value={playlistFilter}
            onChange={(e) => setPlaylistFilter(e.target.value)}
            className="w-full rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 sm:max-w-xs"
          />
          <div className="flex gap-2 sm:ml-auto">
            <button
              type="button"
              onClick={openAddPlaylist}
              className="flex-1 rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 sm:flex-none"
            >
              + Add playlist
            </button>
            <button
              type="button"
              onClick={openAddVideo}
              className="flex-1 rounded-md border border-blue-600 px-3 py-1.5 text-sm font-medium text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 sm:flex-none"
            >
              + Add video
            </button>
          </div>
        </div>

        {currentVideo && (
          <div className="mb-6 rounded-xl bg-white p-4 shadow-lg dark:bg-gray-800">
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="min-w-0 truncate text-lg font-semibold text-zinc-900 dark:text-zinc-100" title={currentVideo.title}>
                {currentVideo.title}
              </h2>
              <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                <button
                  type="button"
                  onClick={() => playerRef.current?.skipBy(-10)}
                  className="rounded p-1 hover:bg-zinc-100 dark:hover:bg-zinc-700"
                  aria-label="Skip back 10 seconds"
                >
                  ⏪
                </button>
                <span className="tabular-nums">
                  {formatSecondsAsTime(mainPlaybackSec)}
                  {mainDurationSec > 0 ? ` / ${formatSecondsAsTime(mainDurationSec)}` : ""}
                </span>
                <button
                  type="button"
                  onClick={() => playerRef.current?.skipBy(10)}
                  className="rounded p-1 hover:bg-zinc-100 dark:hover:bg-zinc-700"
                  aria-label="Skip ahead 10 seconds"
                >
                  ⏩
                </button>
                <input
                  type="text"
                  placeholder="Filter timestamps…"
                  value={timestampFilter}
                  onChange={(e) => setTimestampFilter(e.target.value)}
                  className="w-40 rounded border border-zinc-300 px-2 py-1 text-xs dark:border-zinc-600 dark:bg-zinc-900"
                />
              </div>
            </div>
            <div className="flex flex-col gap-4 lg:flex-row">
              <div className="aspect-video w-full flex-1 overflow-hidden rounded-lg bg-black lg:min-w-0">
                <AzwLyricsYouTubePlayer
                  ref={playerRef}
                  videoId={currentVideo.youtube_id ?? ""}
                  onTimeUpdate={setMainPlaybackSec}
                  onDurationChange={setMainDurationSec}
                />
              </div>
              <AzwLyricsVideoTimestamps
                videoId={currentVideo.id}
                blogId={activeBlog.id}
                filterQuery={timestampFilter}
                onTimestampPlay={(sec) => playerRef.current?.seekAndPlay(sec)}
              />
            </div>
            {currentVideo.description && <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-300">{currentVideo.description}</p>}
          </div>
        )}

        <div className="mb-6 rounded-xl bg-white p-4 shadow-lg dark:bg-gray-800">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              {selectedPlaylist ? `${selectedPlaylist.name} — videos` : "All videos"}
            </h2>
            {selectedPlaylist && (
              <button
                type="button"
                onClick={() => setSelectedPlaylist(null)}
                className="text-xs text-blue-600 hover:underline dark:text-blue-400"
              >
                Show all videos
              </button>
            )}
          </div>
          <input
            type="text"
            placeholder="Filter videos…"
            value={videoFilter}
            onChange={(e) => setVideoFilter(e.target.value)}
            className="mb-3 w-full rounded-md border border-zinc-300 px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
          />
          <div className="grid max-h-[600px] grid-cols-1 gap-3 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredGridVideos.map((video) => (
              <div
                key={video.id}
                onClick={() => setCurrentVideo(video)}
                className="cursor-pointer overflow-hidden rounded-lg bg-zinc-100 transition-transform hover:scale-[1.02] dark:bg-zinc-700"
              >
                <div className="relative aspect-video">
                  <img
                    src={video.thumbnail_url || `https://img.youtube.com/vi/${video.youtube_id}/maxresdefault.jpg`}
                    alt={video.title}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute right-1.5 top-1.5">
                    <ActionsMenu
                      items={[
                        { label: "Edit", onClick: () => openEditVideo(video) },
                        { label: "Delete", onClick: () => void handleDeleteVideo(video), destructive: true },
                      ]}
                    />
                  </div>
                </div>
                <div className="p-2.5">
                  <p className="line-clamp-2 text-sm font-medium text-zinc-900 dark:text-zinc-100">{video.title}</p>
                  {!selectedPlaylist && video.playlists.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {video.playlists.map((p) => (
                        <span key={p.id} className="rounded bg-blue-100 px-1.5 py-0.5 text-[0.65rem] text-blue-800 dark:bg-blue-900/50 dark:text-blue-200">
                          {p.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {filteredGridVideos.length === 0 && (
              <p className="col-span-full py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                {videoFilter.trim() ? "No videos match your filter." : selectedPlaylist ? "No videos in this playlist yet." : "No videos yet."}
              </p>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-white p-4 shadow-lg dark:bg-gray-800">
          <h2 className="mb-3 text-base font-semibold text-zinc-900 dark:text-zinc-100">Playlists</h2>
          <div className="grid max-h-[min(50vh,28rem)] grid-cols-1 gap-2.5 overflow-y-auto sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {filteredPlaylists.map((playlist) => (
              <div
                key={playlist.id}
                onClick={() => setSelectedPlaylist(playlist)}
                className={`min-w-0 cursor-pointer rounded-lg p-3 transition-colors ${
                  selectedPlaylist?.id === playlist.id
                    ? "bg-blue-600 text-white"
                    : "bg-zinc-100 text-zinc-900 hover:bg-zinc-200 dark:bg-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-600"
                }`}
              >
                <div className="flex items-start justify-between gap-1">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{playlist.name}</p>
                    {playlist.description && <p className="mt-1 line-clamp-2 text-sm opacity-80">{playlist.description}</p>}
                    <p className="mt-1 text-xs opacity-70">{playlist.videos_count} videos</p>
                  </div>
                  <ActionsMenu
                    items={[
                      { label: "Edit", onClick: () => openEditPlaylist(playlist) },
                      {
                        label: playlist.videos_count > 0 ? "Delete (remove videos first)" : "Delete",
                        onClick: () => void handleDeletePlaylist(playlist),
                        destructive: true,
                        disabled: playlist.videos_count > 0,
                      },
                    ]}
                  />
                </div>
              </div>
            ))}
            {filteredPlaylists.length === 0 && (
              <p className="col-span-full py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                {playlistFilter.trim() ? "No playlists match your search." : "No playlists yet."}
              </p>
            )}
          </div>
        </div>
      </div>

      <RightDrawer open={playlistDrawerOpen} onClose={() => setPlaylistDrawerOpen(false)} title={editingPlaylist ? "Edit playlist" : "New playlist"}>
        <form onSubmit={handlePlaylistSubmit} className="flex flex-col gap-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">Name</label>
            <input
              autoFocus
              type="text"
              value={playlistName}
              onChange={(e) => setPlaylistName(e.target.value)}
              required
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">Description</label>
            <textarea
              value={playlistDescription}
              onChange={(e) => setPlaylistDescription(e.target.value)}
              rows={3}
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPlaylistDrawerOpen(false)}
              className="rounded-md px-3 py-1.5 text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!playlistName.trim() || createPlaylist.isPending || updatePlaylist.isPending}
              className="rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {editingPlaylist ? "Save" : "Create"}
            </button>
          </div>
        </form>
      </RightDrawer>

      <RightDrawer open={videoDrawerOpen} onClose={() => setVideoDrawerOpen(false)} title={editingVideo ? "Edit video" : "Add video"}>
        <form onSubmit={handleVideoSubmit} className="flex flex-col gap-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">Title</label>
            <input
              autoFocus
              type="text"
              value={videoTitle}
              onChange={(e) => setVideoTitle(e.target.value)}
              required
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">YouTube URL</label>
            <input
              type="text"
              placeholder="https://www.youtube.com/watch?v=..."
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              required
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">Description</label>
            <textarea
              value={videoDescription}
              onChange={(e) => setVideoDescription(e.target.value)}
              rows={3}
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">Playlists</label>
            <div className="flex max-h-40 flex-col gap-1 overflow-y-auto rounded-md border border-zinc-300 p-2 dark:border-zinc-700">
              {(playlists ?? []).length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">No playlists yet.</p>
              ) : (
                (playlists ?? []).map((playlist) => (
                  <label key={playlist.id} className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-200">
                    <input
                      type="checkbox"
                      checked={videoPlaylistIds.includes(playlist.id)}
                      onChange={() => togglePlaylistId(playlist.id)}
                      className="h-4 w-4 accent-blue-600"
                    />
                    {playlist.name}
                  </label>
                ))
              )}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setVideoDrawerOpen(false)}
              className="rounded-md px-3 py-1.5 text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!videoTitle.trim() || !videoUrl.trim() || createVideo.isPending || updateVideo.isPending}
              className="rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {editingVideo ? "Save" : "Add"}
            </button>
          </div>
        </form>
      </RightDrawer>
    </div>
  );
}
