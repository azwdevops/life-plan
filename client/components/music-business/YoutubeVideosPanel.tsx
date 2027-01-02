"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dialog } from "@/components/Dialog";
import { DropdownMenu } from "@/components/DropdownMenu";
import { RightDrawer } from "@/components/RightDrawer";
import { usePageHeaderActions } from "@/contexts/PageHeaderActionsContext";
import { useYoutubePlayer } from "@/contexts/YoutubePlayerContext";
import {
  useCreateYoutubeWatchPlaylist,
  useCreateYoutubeWatchVideo,
  useDeleteYoutubeWatchPlaylist,
  useDeleteYoutubeWatchVideo,
  useLoadYoutubeQueueTimestamps,
  useUpdateYoutubeWatchPlaylist,
  useUpdateYoutubeWatchVideo,
  useYoutubeWatchPlaylists,
  useYoutubeWatchVideos,
} from "@/lib/hooks/use-youtube-watch-videos";
import type { YoutubeWatchPlaylist, YoutubeWatchVideo } from "@/lib/api/youtube-watch-videos";
import { formatTime } from "@/lib/time";
import { buildQueue } from "@/lib/timestamp-queue";
import { BulkPlaylistDrawer } from "./BulkPlaylistDrawer";
import { PlaylistFilterDrawer } from "./PlaylistFilterDrawer";
import { GoToTime, PlayQueueBar } from "./YoutubePlayerControls";
import { YoutubePlayerSlot } from "./YoutubePlayerSlot";
import { YoutubeVideoTimestamps } from "./YoutubeVideoTimestamps";

const PLAYLIST_FILTER_KEY = "youtubeVideosPlaylistFilter";

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100";

const labelClass = "text-sm font-medium text-zinc-700 dark:text-zinc-300";

const primaryButtonClass =
  "w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600";

const toolbarButtonClass =
  "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700";

function thumbnailUrl(youtubeVideoId: string): string {
  return `https://img.youtube.com/vi/${youtubeVideoId}/mqdefault.jpg`;
}

function readStoredPlaylistFilter(): number[] | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PLAYLIST_FILTER_KEY) ?? "null");
    return Array.isArray(parsed) && parsed.every((id) => typeof id === "number") ? parsed : null;
  } catch {
    return null;
  }
}

function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-900/20 dark:text-red-300">
      {message}
    </p>
  );
}

interface VideoFormDrawerProps {
  open: boolean;
  editing: YoutubeWatchVideo | null;
  playlists: YoutubeWatchPlaylist[];
  onClose: () => void;
}

function VideoFormDrawer({ open, editing, playlists, onClose }: VideoFormDrawerProps) {
  const createMutation = useCreateYoutubeWatchVideo();
  const updateMutation = useUpdateYoutubeWatchVideo();
  const [name, setName] = useState(editing?.name ?? "");
  const [url, setUrl] = useState(editing?.url ?? "");
  const [playlistIds, setPlaylistIds] = useState<number[]>(editing?.playlists.map((p) => p.id) ?? []);
  const [error, setError] = useState<string | null>(null);
  const saving = createMutation.isPending || updateMutation.isPending;

  const togglePlaylist = (id: number) =>
    setPlaylistIds((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("Enter a name for the video.");
      return;
    }
    if (!url.trim()) {
      setError("Enter the video URL.");
      return;
    }
    try {
      const data = { name: name.trim(), url: url.trim(), playlist_ids: playlistIds };
      if (editing) {
        await updateMutation.mutateAsync({ id: editing.id, data });
      } else {
        await createMutation.mutateAsync(data);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save video");
    }
  };

  return (
    <RightDrawer open={open} onClose={onClose} title={editing ? "Edit video" : "Add video"}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="watch-video-name" className={labelClass}>
            Name
          </label>
          <input
            id="watch-video-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Guitar lesson 3"
            className={inputClass}
            maxLength={255}
            autoFocus
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="watch-video-url" className={labelClass}>
            URL
          </label>
          <input
            id="watch-video-url"
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=..."
            className={inputClass}
            maxLength={500}
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className={labelClass}>Playlists (optional)</span>
          <div className="flex max-h-48 flex-col gap-1 overflow-y-auto rounded-lg border border-zinc-300 p-2 dark:border-zinc-700">
            {playlists.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">No playlists yet.</p>
            ) : (
              playlists.map((playlist) => (
                <label key={playlist.id} className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-200">
                  <input
                    type="checkbox"
                    checked={playlistIds.includes(playlist.id)}
                    onChange={() => togglePlaylist(playlist.id)}
                    className="h-4 w-4 accent-blue-600"
                  />
                  {playlist.name}
                </label>
              ))
            )}
          </div>
        </div>
        <ErrorNote message={error} />
        <button type="submit" disabled={saving} className={primaryButtonClass}>
          {saving ? "Saving..." : editing ? "Save changes" : "Add video"}
        </button>
      </form>
    </RightDrawer>
  );
}

interface PlaylistFormDrawerProps {
  open: boolean;
  editing: YoutubeWatchPlaylist | null;
  onClose: () => void;
}

function PlaylistFormDrawer({ open, editing, onClose }: PlaylistFormDrawerProps) {
  const createMutation = useCreateYoutubeWatchPlaylist();
  const updateMutation = useUpdateYoutubeWatchPlaylist();
  const [name, setName] = useState(editing?.name ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const saving = createMutation.isPending || updateMutation.isPending;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("Enter a name for the playlist.");
      return;
    }
    try {
      if (editing) {
        await updateMutation.mutateAsync({
          id: editing.id,
          data: { name: name.trim(), description },
        });
      } else {
        await createMutation.mutateAsync({ name: name.trim(), description });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save playlist");
    }
  };

  return (
    <RightDrawer open={open} onClose={onClose} title={editing ? "Edit playlist" : "New playlist"} stackLevel={1}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="watch-playlist-name" className={labelClass}>
            Name
          </label>
          <input
            id="watch-playlist-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
            maxLength={255}
            autoFocus
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="watch-playlist-description" className={labelClass}>
            Description
          </label>
          <textarea
            id="watch-playlist-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className={inputClass}
          />
        </div>
        <ErrorNote message={error} />
        <button type="submit" disabled={saving} className={primaryButtonClass}>
          {saving ? "Saving..." : editing ? "Save changes" : "Create playlist"}
        </button>
      </form>
    </RightDrawer>
  );
}

interface InlinePlayerProps {
  videoId: number;
  video?: YoutubeWatchVideo;
  title: string;
  onClose: () => void;
}

function InlinePlayer({ videoId, video, title, onClose }: InlinePlayerProps) {
  const { getCurrentTime } = useYoutubePlayer();
  const [timestampFilter, setTimestampFilter] = useState("");

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-3 shadow-sm dark:border-zinc-700 dark:bg-zinc-900 md:p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <h2 className="min-w-0 text-base font-semibold text-zinc-900 dark:text-zinc-100 md:text-lg" title={title}>
          {title}
        </h2>
        <div className="flex shrink-0 items-center gap-2">
          <input
            type="text"
            placeholder="Filter timestamps…"
            value={timestampFilter}
            onChange={(e) => setTimestampFilter(e.target.value)}
            className="w-32 rounded border border-zinc-300 px-2 py-1 text-xs dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100 sm:w-40"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close player"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>
      <div className="mb-3 flex flex-col gap-2">
        <PlayQueueBar />
        <GoToTime />
      </div>
      <div className="flex flex-col gap-4 lg:flex-row">
        <YoutubePlayerSlot
          id={videoId}
          className="aspect-video w-full flex-1 overflow-hidden rounded-lg bg-black lg:min-w-0 lg:flex-[3]"
        />
        <YoutubeVideoTimestamps
          videoId={videoId}
          video={video}
          filterQuery={timestampFilter}
          getCurrentTime={getCurrentTime}
        />
      </div>
    </div>
  );
}

type DeleteTarget = { kind: "video" | "playlist"; id: number; name: string };

export function YoutubeVideosPanel() {
  const videosQuery = useYoutubeWatchVideos();
  const playlistsQuery = useYoutubeWatchPlaylists();
  const deleteVideoMutation = useDeleteYoutubeWatchVideo();
  const deletePlaylistMutation = useDeleteYoutubeWatchPlaylist();

  const [selectedPlaylistIds, setSelectedPlaylistIds] = useState<number[] | null>(readStoredPlaylistFilter);
  const [filterOpen, setFilterOpen] = useState(false);
  const [videoFilter, setVideoFilter] = useState("");

  const changePlaylistFilter = useCallback((next: number[] | null) => {
    setSelectedPlaylistIds(next);
    if (next === null) localStorage.removeItem(PLAYLIST_FILTER_KEY);
    else localStorage.setItem(PLAYLIST_FILTER_KEY, JSON.stringify(next));
  }, []);

  const closeFilter = useCallback(() => setFilterOpen(false), []);

  useEffect(() => {
    if (!playlistsQuery.data || playlistsQuery.isFetching || !selectedPlaylistIds?.length) return;
    const known = selectedPlaylistIds.filter((id) => playlistsQuery.data.some((playlist) => playlist.id === id));
    if (known.length !== selectedPlaylistIds.length) changePlaylistFilter(known.length ? known : null);
  }, [playlistsQuery.data, playlistsQuery.isFetching, selectedPlaylistIds, changePlaylistFilter]);

  const [videoFormOpen, setVideoFormOpen] = useState(false);
  const [editingVideo, setEditingVideo] = useState<YoutubeWatchVideo | null>(null);
  const [videoFormKey, setVideoFormKey] = useState(0);
  const [playlistFormOpen, setPlaylistFormOpen] = useState(false);
  const [editingPlaylist, setEditingPlaylist] = useState<YoutubeWatchPlaylist | null>(null);
  const [playlistFormKey, setPlaylistFormKey] = useState(0);

  const { session: playing, play, requestClose, closeNow, queue, startQueue } = useYoutubePlayer();
  const queueTimestampsMutation = useLoadYoutubeQueueTimestamps();
  const [playAllError, setPlayAllError] = useState<string | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedVideoIds, setSelectedVideoIds] = useState<number[]>([]);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkKey, setBulkKey] = useState(0);
  const closeBulk = useCallback(() => setBulkOpen(false), []);
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const playerSectionRef = useRef<HTMLDivElement>(null);

  const playingNonce = playing?.nonce ?? null;
  useEffect(() => {
    if (playingNonce !== null) {
      playerSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [playingNonce]);

  const openAddVideo = () => {
    setEditingVideo(null);
    setVideoFormKey((k) => k + 1);
    setVideoFormOpen(true);
  };

  const openEditVideo = (video: YoutubeWatchVideo) => {
    setEditingVideo(video);
    setVideoFormKey((k) => k + 1);
    setVideoFormOpen(true);
  };

  const openAddPlaylist = () => {
    setEditingPlaylist(null);
    setPlaylistFormKey((k) => k + 1);
    setPlaylistFormOpen(true);
  };

  const openEditPlaylist = (playlist: YoutubeWatchPlaylist) => {
    setEditingPlaylist(playlist);
    setPlaylistFormKey((k) => k + 1);
    setPlaylistFormOpen(true);
  };

  const headerActions = useMemo(
    () => [
      { label: "Add video", onClick: openAddVideo },
      { label: "Add playlist", onClick: openAddPlaylist },
    ],
    []
  );
  usePageHeaderActions(headerActions);

  const playlists = playlistsQuery.data ?? [];
  const videos = videosQuery.data ?? [];
  const isRefreshing = videosQuery.isFetching || playlistsQuery.isFetching;
  const selectedPlaylistNames = playlists
    .filter((playlist) => selectedPlaylistIds?.includes(playlist.id))
    .map((playlist) => playlist.name);

  const playlistVideos =
    selectedPlaylistIds === null
      ? videos
      : videos.filter((video) => video.playlists.some((playlist) => selectedPlaylistIds.includes(playlist.id)));
  const searchTerm = videoFilter.trim().toLowerCase();
  const visibleVideos = searchTerm
    ? playlistVideos.filter((video) => video.name.toLowerCase().includes(searchTerm))
    : playlistVideos;

  const emptyMessage =
    videos.length === 0
      ? "No videos yet. Use the menu in the header to add one."
      : selectedPlaylistIds?.length === 0
        ? "No playlist selected."
        : playlistVideos.length === 0
          ? "No videos in the selected playlists."
          : visibleVideos.length === 0
            ? "No videos match your search."
            : null;

  const selectedVideos = videos.filter((video) => selectedVideoIds.includes(video.id));
  const allShownSelected =
    visibleVideos.length > 0 && visibleVideos.every((video) => selectedVideoIds.includes(video.id));

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedVideoIds([]);
    setBulkOpen(false);
  };

  const toggleVideoSelected = (id: number) => {
    setSelectedVideoIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAllShown = () => {
    const shownIds = visibleVideos.map((video) => video.id);
    setSelectedVideoIds((prev) =>
      allShownSelected
        ? prev.filter((id) => !shownIds.includes(id))
        : [...prev, ...shownIds.filter((id) => !prev.includes(id))]
    );
  };

  const openBulk = () => {
    setBulkKey((k) => k + 1);
    setBulkOpen(true);
  };

  const playAll = async () => {
    setPlayAllError(null);
    try {
      const rows = await queueTimestampsMutation.mutateAsync(visibleVideos.map((video) => video.id));
      const items = buildQueue(visibleVideos, rows);
      if (items.length === 0) setPlayAllError("The videos shown have no timestamps.");
      else startQueue(items);
    } catch (err) {
      setPlayAllError(err instanceof Error ? err.message : "Failed to load timestamps");
    }
  };

  const refresh = () => {
    if (playing) closeNow();
    void videosQuery.refetch();
    void playlistsQuery.refetch();
  };

  const startPlaying = (video: YoutubeWatchVideo) => {
    play({ id: video.id, title: video.name });
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteError(null);
    try {
      if (deleting.kind === "video") {
        await deleteVideoMutation.mutateAsync(deleting.id);
        if (playing?.id === deleting.id || queue?.items.some((item) => item.videoId === deleting.id)) closeNow();
      } else {
        await deletePlaylistMutation.mutateAsync(deleting.id);
      }
      setDeleting(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed to delete");
    }
  };

  const deletePending = deleteVideoMutation.isPending || deletePlaylistMutation.isPending;

  return (
    <div className="flex flex-col gap-4 px-4 py-4 md:px-6">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setFilterOpen(true)}
          title="Filter by playlist"
          aria-label="Filter by playlist"
          className={`${toolbarButtonClass} relative ${
            selectedPlaylistIds === null ? "" : "text-blue-600 dark:text-blue-400"
          }`}
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h18l-7 8v6l-4 2v-8L3 4z" />
          </svg>
          {selectedPlaylistIds !== null && (
            <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-blue-600 px-1 text-xs font-semibold text-white">
              {selectedPlaylistIds.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={refresh}
          disabled={isRefreshing}
          title="Refresh and close the player"
          aria-label="Refresh videos"
          className={toolbarButtonClass}
        >
          <svg
            className={`h-5 w-5 ${isRefreshing ? "animate-spin" : ""}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
        </button>
        <input
          type="search"
          value={videoFilter}
          onChange={(e) => setVideoFilter(e.target.value)}
          placeholder="Search videos..."
          className={`${inputClass} min-w-0`}
          aria-label="Search videos"
        />
        <button
          type="button"
          onClick={() => void playAll()}
          disabled={emptyMessage !== null || queueTimestampsMutation.isPending}
          title="Play all timestamps of the videos shown"
          aria-label="Play all timestamps"
          className={toolbarButtonClass}
        >
          <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path d="M3 6h11v2H3zM3 11h11v2H3zM3 16h7v2H3zM15 12l7 4.5-7 4.5z" />
          </svg>
        </button>
        <button
          type="button"
          onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
          title={selectMode ? "Cancel selection" : "Select videos"}
          aria-label={selectMode ? "Cancel selection" : "Select videos"}
          aria-pressed={selectMode}
          className={`${toolbarButtonClass} ${selectMode ? "text-blue-600 dark:text-blue-400" : ""}`}
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 11l3 3 8-8M20 12v6a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h9" />
          </svg>
        </button>
      </div>

      {playAllError && <ErrorNote message={playAllError} />}

      {selectMode && (
        <label className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
          <input
            type="checkbox"
            checked={allShownSelected}
            onChange={toggleSelectAllShown}
            className="h-4 w-4 accent-blue-600"
          />
          Select all shown
        </label>
      )}

      {playing && (
        <div ref={playerSectionRef}>
          <InlinePlayer
            videoId={playing.id}
            video={videos.find((video) => video.id === playing.id)}
            title={playing.title}
            onClose={requestClose}
          />
        </div>
      )}

      {selectedPlaylistIds !== null && (
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-sm text-zinc-600 dark:text-zinc-400">
            {selectedPlaylistNames.length > 0 ? `Showing: ${selectedPlaylistNames.join(", ")}` : "No playlist selected"}
          </p>
          <button
            type="button"
            onClick={() => changePlaylistFilter(null)}
            className="shrink-0 text-xs text-blue-600 hover:underline dark:text-blue-400"
          >
            Show all
          </button>
        </div>
      )}

      {videosQuery.isLoading ? (
        <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">Loading videos...</p>
      ) : videosQuery.error ? (
        <p className="py-10 text-center text-sm text-red-600 dark:text-red-400">
          {videosQuery.error instanceof Error ? videosQuery.error.message : "Failed to load videos"}
        </p>
      ) : emptyMessage ? (
        <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">{emptyMessage}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {visibleVideos.map((video) => (
            <li
              key={video.id}
              className={`relative rounded-lg border bg-white shadow-sm dark:bg-zinc-900 ${
                (selectMode ? selectedVideoIds.includes(video.id) : playing?.id === video.id)
                  ? "border-blue-500 ring-1 ring-blue-500"
                  : "border-zinc-200 dark:border-zinc-700"
              }`}
            >
              <button
                type="button"
                onClick={() => (selectMode ? toggleVideoSelected(video.id) : startPlaying(video))}
                aria-pressed={selectMode ? selectedVideoIds.includes(video.id) : undefined}
                className="flex w-full items-center gap-3 rounded-lg p-2 pr-12 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800"
              >
                {selectMode && (
                  <input
                    type="checkbox"
                    checked={selectedVideoIds.includes(video.id)}
                    readOnly
                    tabIndex={-1}
                    aria-hidden
                    className="pointer-events-none h-4 w-4 shrink-0 accent-blue-600"
                  />
                )}
                <img
                  src={thumbnailUrl(video.youtube_video_id)}
                  alt=""
                  loading="lazy"
                  className="aspect-video w-28 shrink-0 rounded-md bg-zinc-200 object-cover dark:bg-zinc-800"
                />
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="line-clamp-2 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {video.name}
                  </span>
                  {video.resume_seconds > 0 && (
                    <span className="text-xs text-blue-600 dark:text-blue-400">
                      Resumes at {formatTime(video.resume_seconds)}
                    </span>
                  )}
                  {video.playlists.length > 0 && (
                    <span className="flex flex-wrap gap-1">
                      {video.playlists.map((playlist) => (
                        <span
                          key={playlist.id}
                          className="rounded bg-blue-100 px-1.5 py-0.5 text-[0.65rem] text-blue-800 dark:bg-blue-900/50 dark:text-blue-200"
                        >
                          {playlist.name}
                        </span>
                      ))}
                    </span>
                  )}
                </span>
                {video.watched_percent !== null && (
                  <span className="ml-auto shrink-0 text-sm font-bold tabular-nums text-green-600 dark:text-green-400">
                    {video.watched_percent}% watched
                  </span>
                )}
              </button>
              <div className={selectMode ? "hidden" : "absolute right-1 top-1"}>
                <DropdownMenu
                  overlayOnBody
                  menuButtonAriaLabel={`Actions for ${video.name}`}
                  items={[
                    { label: "Edit", onClick: () => openEditVideo(video) },
                    {
                      label: "Delete",
                      danger: true,
                      onClick: () => {
                        setDeleteError(null);
                        setDeleting({ kind: "video", id: video.id, name: video.name });
                      },
                    },
                  ]}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      {selectMode && (
        <div className="sticky bottom-3 flex gap-2 rounded-xl border border-zinc-200 bg-white p-2 shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
          <button
            type="button"
            onClick={exitSelectMode}
            className="rounded-lg border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button type="button" onClick={openBulk} disabled={selectedVideos.length === 0} className={primaryButtonClass}>
            Playlists ({selectedVideos.length} video{selectedVideos.length === 1 ? "" : "s"})
          </button>
        </div>
      )}

      <BulkPlaylistDrawer
        key={`bulk-${bulkKey}`}
        open={bulkOpen}
        onClose={closeBulk}
        onSaved={exitSelectMode}
        onAdd={openAddPlaylist}
        playlists={playlists}
        videos={selectedVideos}
      />

      <PlaylistFilterDrawer
        open={filterOpen}
        onClose={closeFilter}
        playlists={playlists}
        isLoading={playlistsQuery.isLoading}
        error={playlistsQuery.error}
        selectedIds={selectedPlaylistIds}
        onChange={changePlaylistFilter}
        onAdd={openAddPlaylist}
        onEdit={openEditPlaylist}
        onDelete={(playlist) => {
          setDeleteError(null);
          setDeleting({ kind: "playlist", id: playlist.id, name: playlist.name });
        }}
      />

      <VideoFormDrawer
        key={`video-${videoFormKey}`}
        open={videoFormOpen}
        editing={editingVideo}
        playlists={playlists}
        onClose={() => setVideoFormOpen(false)}
      />

      <PlaylistFormDrawer
        key={`playlist-${playlistFormKey}`}
        open={playlistFormOpen}
        editing={editingPlaylist}
        onClose={() => setPlaylistFormOpen(false)}
      />

      <Dialog
        isOpen={deleting !== null}
        onClose={() => setDeleting(null)}
        title={deleting?.kind === "playlist" ? "Delete playlist" : "Delete video"}
        size="sm"
        variant="danger"
      >
        <p className="text-sm text-zinc-700 dark:text-zinc-300">
          {deleting?.kind === "playlist"
            ? `Delete "${deleting?.name}"? It must have no videos in it.`
            : `Delete "${deleting?.name}"? Its saved position and timestamps will be lost too.`}
        </p>
        {deleteError && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{deleteError}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleting(null)}
            className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void confirmDelete()}
            disabled={deletePending}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {deletePending ? "Deleting..." : "Delete"}
          </button>
        </div>
      </Dialog>
    </div>
  );
}
