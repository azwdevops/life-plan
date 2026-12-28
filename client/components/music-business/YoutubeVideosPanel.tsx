"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog } from "@/components/Dialog";
import { DropdownMenu } from "@/components/DropdownMenu";
import { RightDrawer } from "@/components/RightDrawer";
import { usePageHeaderActions } from "@/contexts/PageHeaderActionsContext";
import { useYoutubePlayer } from "@/contexts/YoutubePlayerContext";
import {
  useCreateYoutubePlaylist,
  useDeleteYoutubePlaylist,
  useUpdateYoutubePlaylist,
} from "@/lib/hooks/use-youtube-media";
import {
  useConvertYoutubeWatchVideo,
  useCreateYoutubeWatchVideo,
  useDeleteYoutubeWatchVideo,
  useUpdateYoutubeWatchVideo,
  useYoutubeWatchPlaylists,
  useYoutubeWatchPlaylistVideos,
  useYoutubeWatchVideos,
} from "@/lib/hooks/use-youtube-watch-videos";
import type { YoutubeWatchPlaylist, YoutubeWatchVideo } from "@/lib/api/youtube-watch-videos";
import { YoutubeActionsMenu } from "./YoutubeActionsMenu";
import { YoutubePlayerSlot } from "./YoutubePlayerSlot";
import { YoutubeVideoTimestamps } from "./YoutubeVideoTimestamps";

type Tab = "videos" | "playlists";

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100";

const labelClass = "text-sm font-medium text-zinc-700 dark:text-zinc-300";

const primaryButtonClass =
  "w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600";

const toolbarButtonClass =
  "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700";

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(hours > 0 ? 2 : 1, "0");
  const ss = String(seconds).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

function thumbnailUrl(youtubeVideoId: string): string {
  return `https://img.youtube.com/vi/${youtubeVideoId}/mqdefault.jpg`;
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
  const createMutation = useCreateYoutubePlaylist();
  const updateMutation = useUpdateYoutubePlaylist();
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
          playlistId: editing.id,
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
    <RightDrawer open={open} onClose={onClose} title={editing ? "Edit playlist" : "New playlist"}>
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
  title: string;
  onClose: () => void;
}

function InlinePlayer({ videoId, title, onClose }: InlinePlayerProps) {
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
      <div className="flex flex-col gap-4 lg:flex-row">
        <YoutubePlayerSlot
          scope="watch"
          id={videoId}
          className="aspect-video w-full flex-1 overflow-hidden rounded-lg bg-black lg:min-w-0 lg:flex-[3]"
        />
        <YoutubeVideoTimestamps
          videoId={videoId}
          scope="watch"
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
  const deletePlaylistMutation = useDeleteYoutubePlaylist();
  const convertMutation = useConvertYoutubeWatchVideo();

  const [activeTab, setActiveTab] = useState<Tab>("videos");
  const [selectedPlaylist, setSelectedPlaylist] = useState<YoutubeWatchPlaylist | null>(null);
  const playlistVideosQuery = useYoutubeWatchPlaylistVideos(selectedPlaylist?.id ?? null);
  const [videoFilter, setVideoFilter] = useState("");
  const [playlistFilter, setPlaylistFilter] = useState("");
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), notice.kind === "error" ? 9000 : 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const [videoFormOpen, setVideoFormOpen] = useState(false);
  const [editingVideo, setEditingVideo] = useState<YoutubeWatchVideo | null>(null);
  const [videoFormKey, setVideoFormKey] = useState(0);
  const [playlistFormOpen, setPlaylistFormOpen] = useState(false);
  const [editingPlaylist, setEditingPlaylist] = useState<YoutubeWatchPlaylist | null>(null);
  const [playlistFormKey, setPlaylistFormKey] = useState(0);

  const { session, play, requestClose, closeNow } = useYoutubePlayer();
  const playing = session?.scope === "watch" ? session : null;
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
  const sourceVideos = selectedPlaylist ? playlistVideosQuery.data ?? [] : videosQuery.data ?? [];
  const isRefreshing =
    videosQuery.isFetching || playlistsQuery.isFetching || (selectedPlaylist !== null && playlistVideosQuery.isFetching);

  const visibleVideos = useMemo(() => {
    const term = videoFilter.trim().toLowerCase();
    if (!term) return sourceVideos;
    return sourceVideos.filter((video) => video.name.toLowerCase().includes(term));
  }, [sourceVideos, videoFilter]);

  const visiblePlaylists = useMemo(() => {
    const term = playlistFilter.trim().toLowerCase();
    if (!term) return playlists;
    return playlists.filter((playlist) => playlist.name.toLowerCase().includes(term));
  }, [playlists, playlistFilter]);

  const refresh = () => {
    if (playing) closeNow();
    setNotice(null);
    void videosQuery.refetch();
    void playlistsQuery.refetch();
    if (selectedPlaylist) void playlistVideosQuery.refetch();
  };

  const startPlaying = (video: YoutubeWatchVideo) => {
    setNotice(null);
    play({ scope: "watch", id: video.id, title: video.name });
  };

  const copyToPermanent = async (video: YoutubeWatchVideo) => {
    setNotice(null);
    try {
      const result = await convertMutation.mutateAsync(video.id);
      if (result.created) {
        const details = `${result.timestamps_copied} timestamp${result.timestamps_copied === 1 ? "" : "s"}, ${result.playlists_linked} playlist${result.playlists_linked === 1 ? "" : "s"}`;
        setNotice({ kind: "success", text: `Copied "${video.name}" to Playlists & Videos (${details}).` });
      } else {
        setNotice({
          kind: "success",
          text: `Updated "${video.name}" in Playlists & Videos: ${result.playlists_linked} playlist${result.playlists_linked === 1 ? "" : "s"} added, ${result.playlists_removed} removed, ${result.timestamps_copied} timestamp${result.timestamps_copied === 1 ? "" : "s"} added, ${result.timestamps_updated} updated.`,
        });
      }
    } catch (err) {
      setNotice({
        kind: "error",
        text: `Could not copy "${video.name}" to Playlists & Videos${err instanceof Error && err.message ? `: ${err.message}` : "."}`,
      });
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteError(null);
    try {
      if (deleting.kind === "video") {
        await deleteVideoMutation.mutateAsync(deleting.id);
        if (playing?.id === deleting.id) closeNow();
      } else {
        await deletePlaylistMutation.mutateAsync(deleting.id);
        if (selectedPlaylist?.id === deleting.id) setSelectedPlaylist(null);
      }
      setDeleting(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed to delete");
    }
  };

  const deletePending = deleteVideoMutation.isPending || deletePlaylistMutation.isPending;
  const gridLoading = selectedPlaylist ? playlistVideosQuery.isLoading : videosQuery.isLoading;
  const gridError = selectedPlaylist ? playlistVideosQuery.error : videosQuery.error;

  return (
    <div className="flex flex-col gap-4 px-4 py-4 md:px-6">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab(activeTab === "videos" ? "playlists" : "videos")}
          title={activeTab === "videos" ? "Show playlists" : "Show videos"}
          aria-label={activeTab === "videos" ? "Show playlists" : "Show videos"}
          className={`${toolbarButtonClass} text-blue-600 dark:text-blue-400`}
        >
          {activeTab === "videos" ? (
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h8m4 0l5 3-5 3v-6z" />
            </svg>
          ) : (
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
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
          value={activeTab === "videos" ? videoFilter : playlistFilter}
          onChange={(e) => (activeTab === "videos" ? setVideoFilter(e.target.value) : setPlaylistFilter(e.target.value))}
          placeholder={activeTab === "videos" ? "Search videos..." : "Search playlists..."}
          className={inputClass}
          aria-label={activeTab === "videos" ? "Search videos" : "Search playlists"}
        />
      </div>

      {notice && (
        <div
          role={notice.kind === "error" ? "alert" : "status"}
          className={`fixed bottom-4 left-1/2 z-[210] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-start gap-3 rounded-lg border px-3 py-2.5 text-sm shadow-lg ${
            notice.kind === "error"
              ? "border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
              : "border-green-300 bg-green-50 text-green-800 dark:border-green-900 dark:bg-green-950 dark:text-green-200"
          }`}
        >
          <span className="min-w-0 flex-1">{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss"
            className="shrink-0 rounded p-0.5 opacity-70 hover:opacity-100"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}

      {playing && (
        <div ref={playerSectionRef}>
          <InlinePlayer
            videoId={playing.id}
            title={playing.title}
            onClose={requestClose}
          />
        </div>
      )}

      {activeTab === "videos" && (
        <>
          {selectedPlaylist && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="min-w-0 truncate text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {selectedPlaylist.name} — videos
              </h2>
              <button
                type="button"
                onClick={() => setSelectedPlaylist(null)}
                className="text-xs text-blue-600 hover:underline dark:text-blue-400"
              >
                Show all videos
              </button>
            </div>
          )}
          {gridLoading ? (
            <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">Loading videos...</p>
          ) : gridError ? (
            <p className="py-10 text-center text-sm text-red-600 dark:text-red-400">
              {gridError instanceof Error ? gridError.message : "Failed to load videos"}
            </p>
          ) : sourceVideos.length === 0 ? (
            <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
              {selectedPlaylist ? "No videos in this playlist yet." : "No videos yet. Use the menu in the header to add one."}
            </p>
          ) : visibleVideos.length === 0 ? (
            <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">No videos match your search.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {visibleVideos.map((video) => (
                <li
                  key={video.id}
                  className={`relative rounded-lg border bg-white shadow-sm dark:bg-zinc-900 ${
                    playing?.id === video.id
                      ? "border-blue-500 ring-1 ring-blue-500"
                      : "border-zinc-200 dark:border-zinc-700"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => startPlaying(video)}
                    className="flex w-full items-center gap-3 rounded-lg p-2 pr-12 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800"
                  >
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
                          Resumes at {formatClock(video.resume_seconds)}
                        </span>
                      )}
                      {!selectedPlaylist && video.playlists.length > 0 && (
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
                  <div className="absolute right-1 top-1">
                    <DropdownMenu
                      overlayOnBody
                      menuButtonAriaLabel={`Actions for ${video.name}`}
                      items={[
                        { label: "Edit", onClick: () => openEditVideo(video) },
                        {
                          label: convertMutation.isPending ? "Copying…" : "Copy to Playlists & Videos",
                          onClick: () => void copyToPermanent(video),
                        },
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
        </>
      )}

      {activeTab === "playlists" && (
        <>
          {playlistsQuery.isLoading ? (
            <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">Loading playlists...</p>
          ) : playlistsQuery.isError ? (
            <p className="py-10 text-center text-sm text-red-600 dark:text-red-400">
              {playlistsQuery.error instanceof Error ? playlistsQuery.error.message : "Failed to load playlists"}
            </p>
          ) : visiblePlaylists.length === 0 ? (
            <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
              {playlistFilter.trim() ? "No playlists match your search." : "No playlists yet."}
            </p>
          ) : (
            <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
              {visiblePlaylists.map((playlist) => (
                <li
                  key={playlist.id}
                  onClick={() => {
                    setSelectedPlaylist(playlist);
                    setActiveTab("videos");
                  }}
                  className={`min-w-0 cursor-pointer rounded-lg p-3 transition-colors ${
                    selectedPlaylist?.id === playlist.id
                      ? "bg-blue-600 text-white"
                      : "bg-zinc-100 text-zinc-900 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                  }`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{playlist.name}</p>
                      {playlist.description && (
                        <p className="mt-1 line-clamp-2 text-sm opacity-80">{playlist.description}</p>
                      )}
                      <p className="mt-1 text-xs opacity-70">{playlist.videos_count} videos</p>
                    </div>
                    <YoutubeActionsMenu
                      items={[
                        { label: "Edit", onClick: () => openEditPlaylist(playlist) },
                        {
                          label: "Delete",
                          destructive: true,
                          onClick: () => {
                            setDeleteError(null);
                            setDeleting({ kind: "playlist", id: playlist.id, name: playlist.name });
                          },
                        },
                      ]}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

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
