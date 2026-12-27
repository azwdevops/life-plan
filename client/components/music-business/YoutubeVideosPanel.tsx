"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog } from "@/components/Dialog";
import { DropdownMenu } from "@/components/DropdownMenu";
import { RightDrawer } from "@/components/RightDrawer";
import { YoutubePlayer } from "./YoutubePlayer";
import { usePageHeaderActions } from "@/contexts/PageHeaderActionsContext";
import {
  useCreateYoutubeWatchVideo,
  useDeleteYoutubeWatchVideo,
  useSaveYoutubeWatchPosition,
  useUpdateYoutubeWatchVideo,
  useYoutubeWatchVideo,
  useYoutubeWatchVideos,
} from "@/lib/hooks/use-youtube-watch-videos";
import type { YoutubeWatchVideo } from "@/lib/api/youtube-watch-videos";

const PLAYER_STATE_ENDED = 0;
const PLAYER_STATE_PAUSED = 2;

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100";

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

interface VideoFormDrawerProps {
  open: boolean;
  editing: YoutubeWatchVideo | null;
  onClose: () => void;
}

function VideoFormDrawer({ open, editing, onClose }: VideoFormDrawerProps) {
  const createMutation = useCreateYoutubeWatchVideo();
  const updateMutation = useUpdateYoutubeWatchVideo();
  const [name, setName] = useState(editing?.name ?? "");
  const [url, setUrl] = useState(editing?.url ?? "");
  const [error, setError] = useState<string | null>(null);
  const saving = createMutation.isPending || updateMutation.isPending;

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
      const data = { name: name.trim(), url: url.trim() };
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
          <label htmlFor="watch-video-name" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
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
          <label htmlFor="watch-video-url" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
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
        {error && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-900/20 dark:text-red-300">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600"
        >
          {saving ? "Saving..." : editing ? "Save changes" : "Add video"}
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
  const videoQuery = useYoutubeWatchVideo(videoId);
  const savePosition = useSaveYoutubeWatchPosition();
  const video = videoQuery.data;
  const ready = video !== undefined && !videoQuery.isFetching;

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-3 shadow-sm dark:border-zinc-700 dark:bg-zinc-900 md:p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <h2 className="min-w-0 text-base font-semibold text-zinc-900 dark:text-zinc-100 md:text-lg" title={title}>
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close player"
          className="shrink-0 rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      <div className="aspect-video w-full overflow-hidden rounded-lg bg-black lg:max-w-4xl">
        {ready && video ? (
          <YoutubePlayer
            key={video.id}
            videoId={video.youtube_video_id}
            startSeconds={video.resume_seconds}
            autoplay
            onPlayerStateChange={(state, seconds) => {
              if (state === PLAYER_STATE_PAUSED) {
                savePosition.mutate({ id: video.id, seconds });
              } else if (state === PLAYER_STATE_ENDED) {
                savePosition.mutate({ id: video.id, seconds: 0 });
              }
            }}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-zinc-400">
            {videoQuery.isError ? "Could not load the video." : "Loading..."}
          </div>
        )}
      </div>
      {ready && video && video.resume_seconds > 0 && (
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Resumed from {formatClock(video.resume_seconds)}
        </p>
      )}
    </div>
  );
}

export function YoutubeVideosPanel() {
  const videosQuery = useYoutubeWatchVideos();
  const deleteMutation = useDeleteYoutubeWatchVideo();
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<YoutubeWatchVideo | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [playingVideo, setPlayingVideo] = useState<YoutubeWatchVideo | null>(null);
  const [deleting, setDeleting] = useState<YoutubeWatchVideo | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const playerSectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (playingVideo) {
      playerSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [playingVideo]);

  const openAdd = () => {
    setEditing(null);
    setFormKey((k) => k + 1);
    setFormOpen(true);
  };

  const openEdit = (video: YoutubeWatchVideo) => {
    setEditing(video);
    setFormKey((k) => k + 1);
    setFormOpen(true);
  };

  const headerActions = useMemo(() => [{ label: "Add video", onClick: openAdd }], []);
  usePageHeaderActions(headerActions);

  const videos = videosQuery.data ?? [];
  const visibleVideos = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return videos;
    return videos.filter((video) => video.name.toLowerCase().includes(term));
  }, [videos, search]);

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteError(null);
    try {
      await deleteMutation.mutateAsync(deleting.id);
      if (playingVideo?.id === deleting.id) setPlayingVideo(null);
      setDeleting(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed to delete video");
    }
  };

  return (
    <div className="flex flex-col gap-4 px-4 py-4 md:px-6">
      <div className="flex items-center gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search videos..."
          className={inputClass}
          aria-label="Search videos"
        />
        <button
          type="button"
          onClick={() => void videosQuery.refetch()}
          disabled={videosQuery.isFetching}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
          title="Refresh videos"
          aria-label="Refresh videos"
        >
          <svg
            className={`h-5 w-5 ${videosQuery.isFetching ? "animate-spin" : ""}`}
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
      </div>

      {playingVideo && (
        <div ref={playerSectionRef}>
          <InlinePlayer
            key={playingVideo.id}
            videoId={playingVideo.id}
            title={playingVideo.name}
            onClose={() => setPlayingVideo(null)}
          />
        </div>
      )}

      {videosQuery.isLoading ? (
        <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">Loading videos...</p>
      ) : videosQuery.isError ? (
        <p className="py-10 text-center text-sm text-red-600 dark:text-red-400">
          {videosQuery.error instanceof Error ? videosQuery.error.message : "Failed to load videos"}
        </p>
      ) : videos.length === 0 ? (
        <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
          No videos yet. Use the menu in the header to add one.
        </p>
      ) : visibleVideos.length === 0 ? (
        <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
          No videos match your search.
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {visibleVideos.map((video) => (
            <li
              key={video.id}
              className={`relative rounded-lg border bg-white shadow-sm dark:bg-zinc-900 ${
                playingVideo?.id === video.id
                  ? "border-blue-500 ring-1 ring-blue-500"
                  : "border-zinc-200 dark:border-zinc-700"
              }`}
            >
              <button
                type="button"
                onClick={() => setPlayingVideo(video)}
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
                </span>
              </button>
              <div className="absolute right-1 top-1">
                <DropdownMenu
                  overlayOnBody
                  menuButtonAriaLabel={`Actions for ${video.name}`}
                  items={[
                    { label: "Edit", onClick: () => openEdit(video) },
                    {
                      label: "Delete",
                      danger: true,
                      onClick: () => {
                        setDeleteError(null);
                        setDeleting(video);
                      },
                    },
                  ]}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      <VideoFormDrawer
        key={formKey}
        open={formOpen}
        editing={editing}
        onClose={() => setFormOpen(false)}
      />

      <Dialog
        isOpen={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Delete video"
        size="sm"
        variant="danger"
      >
        <p className="text-sm text-zinc-700 dark:text-zinc-300">
          Delete &quot;{deleting?.name}&quot;? Its saved position will be lost too.
        </p>
        {deleteError && (
          <p className="mt-3 text-sm text-red-600 dark:text-red-400">{deleteError}</p>
        )}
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
            disabled={deleteMutation.isPending}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {deleteMutation.isPending ? "Deleting..." : "Delete"}
          </button>
        </div>
      </Dialog>
    </div>
  );
}
