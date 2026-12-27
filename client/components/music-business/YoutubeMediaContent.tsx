"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useCreateYoutubePlaylist,
  useCreateYoutubeVideo,
  useDeleteYoutubePlaylist,
  useDeleteYoutubeVideo,
  useUpdateYoutubePlaylist,
  useUpdateYoutubeVideo,
  useYoutubePlaylists,
  useYoutubePlaylistVideos,
  useYoutubeVideos,
} from "@/lib/hooks/use-youtube-media";
import { useClaimLegacyMedia, useUnassignedLegacyMedia } from "@/lib/hooks/use-youtube-legacy-media";
import type { YoutubePlaylistApi, YoutubeVideoApi } from "@/lib/api/youtube-media";
import { RightDrawer } from "@/components/RightDrawer";
import { YoutubePlayer, type YoutubePlayerHandle } from "./YoutubePlayer";
import { YoutubeVideoTimestamps } from "./YoutubeVideoTimestamps";
import { YoutubeActionsMenu as ActionsMenu } from "./YoutubeActionsMenu";

type PlaylistsTab = "videos" | "playlists";

function formatSecondsAsTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

export function YoutubeMediaContent() {
  const queryClient = useQueryClient();
  const isRefreshingVideos =
    useIsFetching({ queryKey: ["youtube-media-videos"] }) + useIsFetching({ queryKey: ["youtube-media-playlist-videos"] }) > 0;
  const isRefreshingPlaylists = useIsFetching({ queryKey: ["youtube-media-playlists"] }) > 0;

  const refreshVideos = () => {
    queryClient.invalidateQueries({ queryKey: ["youtube-media-videos"] });
    queryClient.invalidateQueries({ queryKey: ["youtube-media-playlist-videos"] });
    queryClient.invalidateQueries({ queryKey: ["youtube-media-playlists"] });
  };

  const refreshPlaylists = () => {
    queryClient.invalidateQueries({ queryKey: ["youtube-media-playlists"] });
  };

  const { data: playlists } = useYoutubePlaylists();
  const { data: allVideos } = useYoutubeVideos();
  const unassignedQuery = useUnassignedLegacyMedia();
  const claimMutation = useClaimLegacyMedia();
  const [claimMessage, setClaimMessage] = useState<string | null>(null);
  const unassignedTotal = (unassignedQuery.data?.videos ?? 0) + (unassignedQuery.data?.playlists ?? 0);

  const claimLegacy = async () => {
    setClaimMessage(null);
    try {
      const result = await claimMutation.mutateAsync();
      refreshVideos();
      setClaimMessage(`Assigned ${result.videos} videos and ${result.playlists} playlists to your account.`);
    } catch (error) {
      setClaimMessage(error instanceof Error ? error.message : "Could not assign existing videos.");
    }
  };

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeTab: PlaylistsTab = searchParams.get("tab") === "playlists" ? "playlists" : "videos";
  const setActiveTab = (tab: PlaylistsTab) => {
    const next = new URLSearchParams(searchParams.toString());
    if (tab === "videos") next.delete("tab");
    else next.set("tab", tab);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const [selectedPlaylist, setSelectedPlaylist] = useState<YoutubePlaylistApi | null>(null);
  const { data: playlistVideos } = useYoutubePlaylistVideos(selectedPlaylist?.id ?? null);
  const [currentVideo, setCurrentVideo] = useState<YoutubeVideoApi | null>(null);

  const [playlistFilter, setPlaylistFilter] = useState("");
  const [videoFilter, setVideoFilter] = useState("");
  const [timestampFilter, setTimestampFilter] = useState("");
  const [mainPlaybackSec, setMainPlaybackSec] = useState(0);
  const [mainDurationSec, setMainDurationSec] = useState(0);

  const playerRef = useRef<YoutubePlayerHandle>(null);

  useEffect(() => {
    setTimestampFilter("");
    setMainPlaybackSec(0);
    setMainDurationSec(0);
  }, [currentVideo?.id]);

  const createPlaylist = useCreateYoutubePlaylist();
  const updatePlaylist = useUpdateYoutubePlaylist();
  const deletePlaylist = useDeleteYoutubePlaylist();
  const createVideo = useCreateYoutubeVideo();
  const updateVideo = useUpdateYoutubeVideo();
  const deleteVideo = useDeleteYoutubeVideo();

  const [playlistDrawerOpen, setPlaylistDrawerOpen] = useState(false);
  const [editingPlaylist, setEditingPlaylist] = useState<YoutubePlaylistApi | null>(null);
  const [playlistName, setPlaylistName] = useState("");
  const [playlistDescription, setPlaylistDescription] = useState("");

  const [videoDrawerOpen, setVideoDrawerOpen] = useState(false);
  const [editingVideo, setEditingVideo] = useState<YoutubeVideoApi | null>(null);
  const [videoTitle, setVideoTitle] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [videoDescription, setVideoDescription] = useState("");
  const [videoPlaylistIds, setVideoPlaylistIds] = useState<number[]>([]);
  const [videoFormError, setVideoFormError] = useState("");

  const openAddPlaylist = () => {
    setEditingPlaylist(null);
    setPlaylistName("");
    setPlaylistDescription("");
    setPlaylistDrawerOpen(true);
  };

  const openEditPlaylist = (playlist: YoutubePlaylistApi) => {
    setEditingPlaylist(playlist);
    setPlaylistName(playlist.name);
    setPlaylistDescription(playlist.description ?? "");
    setPlaylistDrawerOpen(true);
  };

  const handlePlaylistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playlistName.trim()) return;
    if (editingPlaylist) {
      const updated = await updatePlaylist.mutateAsync({
        playlistId: editingPlaylist.id,
        data: { name: playlistName.trim(), description: playlistDescription },
      });
      if (selectedPlaylist?.id === updated.id) setSelectedPlaylist(updated);
    } else {
      await createPlaylist.mutateAsync({ name: playlistName.trim(), description: playlistDescription });
    }
    setPlaylistDrawerOpen(false);
  };

  const handleDeletePlaylist = async (playlist: YoutubePlaylistApi) => {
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
    setVideoFormError("");
    setVideoDrawerOpen(true);
  };

  const openEditVideo = (video: YoutubeVideoApi) => {
    setEditingVideo(video);
    setVideoTitle(video.title);
    setVideoUrl(video.youtube_url);
    setVideoDescription(video.description ?? "");
    setVideoPlaylistIds(video.playlists.map((p) => p.id));
    setVideoFormError("");
    setVideoDrawerOpen(true);
  };

  const handleVideoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoTitle.trim() || !videoUrl.trim()) return;
    setVideoFormError("");
    try {
      if (editingVideo) {
        const updated = await updateVideo.mutateAsync({
          videoId: editingVideo.id,
          data: {
            title: videoTitle.trim(),
            youtube_url: videoUrl.trim(),
            description: videoDescription,
            playlist_ids: videoPlaylistIds,
          },
        });
        if (currentVideo?.id === updated.id) setCurrentVideo(updated);
      } else {
        await createVideo.mutateAsync({
          title: videoTitle.trim(),
          youtube_url: videoUrl.trim(),
          description: videoDescription,
          playlist_ids: videoPlaylistIds,
        });
      }
      setVideoDrawerOpen(false);
    } catch (error) {
      setVideoFormError(error instanceof Error ? error.message : "Could not save the video.");
    }
  };

  const handleDeleteVideo = async (video: YoutubeVideoApi) => {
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

  return (
    <div className="flex min-h-[calc(100vh-3rem)] flex-col bg-zinc-50 transition-colors duration-300 dark:bg-zinc-950">
      <div className="w-full flex-1 px-4 pb-6 pt-3 md:px-6">
        <div className="mb-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab(activeTab === "videos" ? "playlists" : "videos")}
            title={activeTab === "videos" ? "Show playlists" : "Show videos"}
            aria-label={activeTab === "videos" ? "Show playlists" : "Show videos"}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-300 text-blue-600 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-blue-400 dark:hover:bg-zinc-800"
          >
            {activeTab === "videos" ? (
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h8m4 0l5 3-5 3v-6z" />
              </svg>
            ) : (
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
            )}
          </button>
          <button
            type="button"
            onClick={activeTab === "videos" ? refreshVideos : refreshPlaylists}
            disabled={activeTab === "videos" ? isRefreshingVideos : isRefreshingPlaylists}
            title="Refresh"
            aria-label="Refresh"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-300 text-blue-600 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:text-blue-400 dark:hover:bg-zinc-800"
          >
            <svg
              className={`h-4 w-4 ${(activeTab === "videos" ? isRefreshingVideos : isRefreshingPlaylists) ? "animate-spin" : ""}`}
              fill="none"
              stroke="currentColor"
              viewBox="3 3 18 18"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
          {unassignedTotal > 0 && (
            <button
              type="button"
              onClick={() => void claimLegacy()}
              disabled={claimMutation.isPending}
              title={`Assign ${unassignedQuery.data?.videos ?? 0} existing videos and ${unassignedQuery.data?.playlists ?? 0} playlists to my account`}
              aria-label="Assign existing videos and playlists to my account"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-blue-400 bg-blue-50 text-blue-700 transition-colors hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-blue-700 dark:bg-blue-900/30 dark:text-blue-300 dark:hover:bg-blue-900/50"
            >
              <svg className={`h-4 w-4 ${claimMutation.isPending ? "animate-pulse" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V4" />
              </svg>
            </button>
          )}
          <input
            type="text"
            placeholder={activeTab === "videos" ? "Filter videos…" : "Search playlists…"}
            value={activeTab === "videos" ? videoFilter : playlistFilter}
            onChange={(e) => (activeTab === "videos" ? setVideoFilter(e.target.value) : setPlaylistFilter(e.target.value))}
            className="min-w-0 flex-1 rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
          />
          <button
            type="button"
            onClick={activeTab === "videos" ? openAddVideo : openAddPlaylist}
            className="shrink-0 rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
          >
            {activeTab === "videos" ? "+ Add video" : "+ Add playlist"}
          </button>
        </div>

        {claimMessage && (
          <p className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:border-blue-900 dark:bg-blue-900/20 dark:text-blue-200">
            {claimMessage}
          </p>
        )}

        {activeTab === "videos" && (
        <>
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
              <div className="aspect-video w-full flex-1 overflow-hidden rounded-lg bg-black lg:min-w-0 lg:flex-[3]">
                <YoutubePlayer
                  ref={playerRef}
                  videoId={currentVideo.youtube_id ?? ""}
                  onTimeUpdate={setMainPlaybackSec}
                  onDurationChange={setMainDurationSec}
                />
              </div>
              <YoutubeVideoTimestamps
                videoId={currentVideo.id}
                filterQuery={timestampFilter}
                onTimestampPlay={(sec) => playerRef.current?.seekAndPlay(sec)}
                getCurrentTime={() => playerRef.current?.getCurrentTime() ?? 0}
              />
            </div>
            {currentVideo.description && <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-300">{currentVideo.description}</p>}
          </div>
        )}

        <div className="mb-6 rounded-xl bg-white p-4 shadow-lg dark:bg-gray-800">
          {selectedPlaylist && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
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

        </>
        )}

        {activeTab === "playlists" && (
        <div className="rounded-xl bg-white p-4 shadow-lg dark:bg-gray-800">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {filteredPlaylists.map((playlist) => (
              <div
                key={playlist.id}
                onClick={() => {
                  setSelectedPlaylist(playlist);
                  setActiveTab("videos");
                }}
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
        )}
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
          {videoFormError && <p className="text-sm text-red-600 dark:text-red-400">{videoFormError}</p>}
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
