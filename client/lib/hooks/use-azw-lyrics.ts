import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  bulkAddAzwLyricsLabel,
  bulkUpdateAzwLyricsPublishStatus,
  createAzwLyrics,
  createAzwLyricsBlog,
  createAzwLyricsLabel,
  createAzwLyricsPlaylist,
  createAzwLyricsVideo,
  createAzwLyricsVideoTimestamp,
  deleteAzwLyricsBlog,
  deleteAzwLyricsLabel,
  deleteAzwLyricsPlaylist,
  deleteAzwLyricsVideo,
  deleteAzwLyricsVideoTimestamp,
  bulkDeleteAzwLyricsVideoTimestamps,
  fetchAzwLyrics,
  fetchAzwLyricsActiveBlog,
  fetchAzwLyricsBlogs,
  fetchAzwLyricsDrafts,
  fetchAzwLyricsLabelLyrics,
  fetchAzwLyricsLabelLyricsTitles,
  fetchAzwLyricsLabels,
  fetchAzwLyricsLyricsTitles,
  fetchAzwLyricsPlaylists,
  fetchAzwLyricsPlaylistVideos,
  fetchAzwLyricsRecordings,
  fetchAzwLyricsVideoTimestamps,
  fetchAzwLyricsVideos,
  resetAzwLyricsLabel,
  scrapeAzwLyrics,
  searchAzwLyrics,
  updateAzwLyrics,
  updateAzwLyricsBlog,
  updateAzwLyricsLabel,
  updateAzwLyricsPlaylist,
  updateAzwLyricsVideo,
  updateAzwLyricsVideoTimestamp,
  type AzwLyricsBlogInput,
  type AzwLyricsLyricsInput,
} from "@/lib/api/azw-lyrics";
import { useAuth } from "./use-auth";

function invalidateAzwLyricsListQueries(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["azw-lyrics-label-lyrics"] });
  queryClient.invalidateQueries({ queryKey: ["azw-lyrics-lyrics"] });
  queryClient.invalidateQueries({ queryKey: ["azw-lyrics-drafts"] });
  queryClient.invalidateQueries({ queryKey: ["azw-lyrics-recordings"] });
  queryClient.invalidateQueries({ queryKey: ["azw-lyrics-lyrics-titles"] });
  queryClient.invalidateQueries({ queryKey: ["azw-lyrics-label-lyrics-titles"] });
  queryClient.invalidateQueries({ queryKey: ["azw-lyrics-labels"] });
  queryClient.invalidateQueries({ queryKey: ["azw-lyrics-active-blog"] });
}

export function useAzwLyricsBlogs() {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["azw-lyrics-blogs", token],
    queryFn: () => fetchAzwLyricsBlogs(token as string),
    enabled: Boolean(token) && isAuthenticated,
  });
}

export function useCreateAzwLyricsBlog() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (data: AzwLyricsBlogInput) => {
      if (!token) throw new Error("Not authenticated");
      return createAzwLyricsBlog(token, data);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["azw-lyrics-blogs"] }),
  });
}

export function useUpdateAzwLyricsBlog() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({ blogId, data }: { blogId: number; data: AzwLyricsBlogInput }) => {
      if (!token) throw new Error("Not authenticated");
      return updateAzwLyricsBlog(token, blogId, data);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["azw-lyrics-blogs"] }),
  });
}

export function useDeleteAzwLyricsBlog() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({ blogId, password }: { blogId: number; password: string }) => {
      if (!token) throw new Error("Not authenticated");
      return deleteAzwLyricsBlog(token, blogId, password);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["azw-lyrics-blogs"] }),
  });
}

export function useAzwLyricsActiveBlog(blogSlug: string | null) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["azw-lyrics-active-blog", blogSlug, token],
    queryFn: () => fetchAzwLyricsActiveBlog(token as string, blogSlug as string),
    enabled: Boolean(token) && isAuthenticated && Boolean(blogSlug),
  });
}

export function useAzwLyricsLabels(blogId: number | null) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["azw-lyrics-labels", blogId, token],
    queryFn: () => fetchAzwLyricsLabels(token as string, blogId as number),
    enabled: Boolean(token) && isAuthenticated && Boolean(blogId),
  });
}

export function useCreateAzwLyricsLabel() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (data: { name: string; blog_id: number }) => {
      if (!token) throw new Error("Not authenticated");
      return createAzwLyricsLabel(token, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["azw-lyrics-labels"] });
      queryClient.invalidateQueries({ queryKey: ["azw-lyrics-active-blog"] });
    },
  });
}

export function useUpdateAzwLyricsLabel() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({ labelId, data }: { labelId: number; data: { name: string } }) => {
      if (!token) throw new Error("Not authenticated");
      return updateAzwLyricsLabel(token, labelId, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["azw-lyrics-labels"] });
      queryClient.invalidateQueries({ queryKey: ["azw-lyrics-active-blog"] });
    },
  });
}

export function useDeleteAzwLyricsLabel() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (labelId: number) => {
      if (!token) throw new Error("Not authenticated");
      return deleteAzwLyricsLabel(token, labelId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["azw-lyrics-labels"] });
      queryClient.invalidateQueries({ queryKey: ["azw-lyrics-active-blog"] });
    },
  });
}

export function useResetAzwLyricsLabel() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({ labelId, password }: { labelId: number; password: string }) => {
      if (!token) throw new Error("Not authenticated");
      return resetAzwLyricsLabel(token, labelId, password);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["azw-lyrics-active-blog"] });
      queryClient.invalidateQueries({ queryKey: ["azw-lyrics-label-lyrics"] });
      queryClient.invalidateQueries({ queryKey: ["azw-lyrics-label-lyrics-titles"] });
      queryClient.invalidateQueries({ queryKey: ["azw-lyrics-drafts"] });
      queryClient.invalidateQueries({ queryKey: ["azw-lyrics-recordings"] });
      queryClient.invalidateQueries({ queryKey: ["azw-lyrics-lyrics-titles"] });
    },
  });
}

export function useAzwLyricsLabelLyrics(labelId: number | null) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["azw-lyrics-label-lyrics", labelId, token],
    queryFn: () => fetchAzwLyricsLabelLyrics(token as string, labelId as number),
    enabled: Boolean(token) && isAuthenticated && Boolean(labelId),
  });
}

export function useAzwLyrics(lyricsId: number | null) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["azw-lyrics-lyrics", lyricsId, token],
    queryFn: () => fetchAzwLyrics(token as string, lyricsId as number),
    enabled: Boolean(token) && isAuthenticated && Boolean(lyricsId),
  });
}

export function useScrapeAzwLyrics() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (data: { url: string; blog_id: number }) => {
      if (!token) throw new Error("Not authenticated");
      return scrapeAzwLyrics(token, data);
    },
    onSuccess: () => invalidateAzwLyricsListQueries(queryClient),
  });
}

export function useCreateAzwLyrics() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (data: AzwLyricsLyricsInput) => {
      if (!token) throw new Error("Not authenticated");
      return createAzwLyrics(token, data);
    },
    onSuccess: () => invalidateAzwLyricsListQueries(queryClient),
  });
}

export function useUpdateAzwLyrics() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({ lyricsId, data }: { lyricsId: number; data: AzwLyricsLyricsInput }) => {
      if (!token) throw new Error("Not authenticated");
      return updateAzwLyrics(token, lyricsId, data);
    },
    onSuccess: () => invalidateAzwLyricsListQueries(queryClient),
  });
}

export function useAzwLyricsLabelLyricsTitles(labelId: number | null) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["azw-lyrics-label-lyrics-titles", labelId, token],
    queryFn: () => fetchAzwLyricsLabelLyricsTitles(token as string, labelId as number),
    enabled: Boolean(token) && isAuthenticated && Boolean(labelId),
  });
}

export function useAzwLyricsDrafts(blogId: number | null) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["azw-lyrics-drafts", blogId, token],
    queryFn: () => fetchAzwLyricsDrafts(token as string, blogId as number),
    enabled: Boolean(token) && isAuthenticated && Boolean(blogId),
  });
}

export function useAzwLyricsRecordings(blogId: number | null) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["azw-lyrics-recordings", blogId, token],
    queryFn: () => fetchAzwLyricsRecordings(token as string, blogId as number),
    enabled: Boolean(token) && isAuthenticated && Boolean(blogId),
  });
}

export function useAzwLyricsLyricsTitles(blogId: number | null) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["azw-lyrics-lyrics-titles", blogId, token],
    queryFn: () => fetchAzwLyricsLyricsTitles(token as string, blogId as number),
    enabled: Boolean(token) && isAuthenticated && Boolean(blogId),
  });
}

export function useAzwLyricsSearch(blogId: number | null, q: string) {
  const { token, isAuthenticated } = useAuth();
  const trimmed = q.trim();
  return useQuery({
    queryKey: ["azw-lyrics-search", blogId, trimmed, token],
    queryFn: () => searchAzwLyrics(token as string, blogId as number, trimmed),
    enabled: Boolean(token) && isAuthenticated && Boolean(blogId) && Boolean(trimmed),
  });
}

export function useBulkUpdateAzwLyricsPublishStatus() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (data: { lyrics_ids: number[]; is_published: boolean }) => {
      if (!token) throw new Error("Not authenticated");
      return bulkUpdateAzwLyricsPublishStatus(token, data);
    },
    onSuccess: () => invalidateAzwLyricsListQueries(queryClient),
  });
}

export function useBulkAddAzwLyricsLabel() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (data: { lyrics_ids: number[]; label_id: number; beat_number?: string | null }) => {
      if (!token) throw new Error("Not authenticated");
      return bulkAddAzwLyricsLabel(token, data);
    },
    onSuccess: () => invalidateAzwLyricsListQueries(queryClient),
  });
}

// --- Playlists & Videos ---

export function useAzwLyricsPlaylists(blogId: number | null) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["azw-lyrics-playlists", blogId, token],
    queryFn: () => fetchAzwLyricsPlaylists(token as string, blogId as number),
    enabled: Boolean(token) && isAuthenticated && Boolean(blogId),
  });
}

export function useCreateAzwLyricsPlaylist() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (data: { name: string; description?: string | null; blog_id: number }) => {
      if (!token) throw new Error("Not authenticated");
      return createAzwLyricsPlaylist(token, data);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["azw-lyrics-playlists"] }),
  });
}

export function useUpdateAzwLyricsPlaylist() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({ playlistId, data }: { playlistId: number; data: { name?: string; description?: string | null } }) => {
      if (!token) throw new Error("Not authenticated");
      return updateAzwLyricsPlaylist(token, playlistId, data);
    },
    onSuccess: () => invalidateAzwLyricsVideoQueries(queryClient),
  });
}

export function useDeleteAzwLyricsPlaylist() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (playlistId: number) => {
      if (!token) throw new Error("Not authenticated");
      return deleteAzwLyricsPlaylist(token, playlistId);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["azw-lyrics-playlists"] }),
  });
}

export function useAzwLyricsPlaylistVideos(playlistId: number | null) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["azw-lyrics-playlist-videos", playlistId, token],
    queryFn: () => fetchAzwLyricsPlaylistVideos(token as string, playlistId as number),
    enabled: Boolean(token) && isAuthenticated && Boolean(playlistId),
  });
}

export function useAzwLyricsVideos(blogId: number | null) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["azw-lyrics-videos", blogId, token],
    queryFn: () => fetchAzwLyricsVideos(token as string, blogId as number),
    enabled: Boolean(token) && isAuthenticated && Boolean(blogId),
  });
}

function invalidateAzwLyricsVideoQueries(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["azw-lyrics-videos"] });
  queryClient.invalidateQueries({ queryKey: ["azw-lyrics-playlist-videos"] });
  queryClient.invalidateQueries({ queryKey: ["azw-lyrics-playlists"] });
}

export function useCreateAzwLyricsVideo() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (data: {
      title: string;
      youtube_url: string;
      description?: string | null;
      blog_id: number;
      playlist_ids: number[];
    }) => {
      if (!token) throw new Error("Not authenticated");
      return createAzwLyricsVideo(token, data);
    },
    onSuccess: () => invalidateAzwLyricsVideoQueries(queryClient),
  });
}

export function useUpdateAzwLyricsVideo() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({
      videoId,
      data,
    }: {
      videoId: number;
      data: { title?: string; youtube_url?: string; description?: string | null; playlist_ids?: number[] };
    }) => {
      if (!token) throw new Error("Not authenticated");
      return updateAzwLyricsVideo(token, videoId, data);
    },
    onSuccess: () => invalidateAzwLyricsVideoQueries(queryClient),
  });
}

export function useDeleteAzwLyricsVideo() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (videoId: number) => {
      if (!token) throw new Error("Not authenticated");
      return deleteAzwLyricsVideo(token, videoId);
    },
    onSuccess: () => invalidateAzwLyricsVideoQueries(queryClient),
  });
}

export function useAzwLyricsVideoTimestamps(videoId: number | null, blogId: number | null) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["azw-lyrics-video-timestamps", videoId, blogId, token],
    queryFn: () => fetchAzwLyricsVideoTimestamps(token as string, videoId as number, blogId as number),
    enabled: Boolean(token) && isAuthenticated && Boolean(videoId) && Boolean(blogId),
  });
}

export function useCreateAzwLyricsVideoTimestamp() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (data: { video_id: number; blog_id: number; name: string; seconds_list: number[] }) => {
      if (!token) throw new Error("Not authenticated");
      return createAzwLyricsVideoTimestamp(token, data);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["azw-lyrics-video-timestamps"] }),
  });
}

export function useUpdateAzwLyricsVideoTimestamp() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({
      timestampId,
      data,
    }: {
      timestampId: number;
      data: { blog_id: number; name?: string; seconds_list?: number[] };
    }) => {
      if (!token) throw new Error("Not authenticated");
      return updateAzwLyricsVideoTimestamp(token, timestampId, data);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["azw-lyrics-video-timestamps"] }),
  });
}

export function useDeleteAzwLyricsVideoTimestamp() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({ timestampId, blogId }: { timestampId: number; blogId: number }) => {
      if (!token) throw new Error("Not authenticated");
      return deleteAzwLyricsVideoTimestamp(token, timestampId, blogId);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["azw-lyrics-video-timestamps"] }),
  });
}

export function useBulkDeleteAzwLyricsVideoTimestamps() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({ blogId, ids }: { blogId: number; ids: number[] }) => {
      if (!token) throw new Error("Not authenticated");
      return bulkDeleteAzwLyricsVideoTimestamps(token, blogId, ids);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["azw-lyrics-video-timestamps"] }),
  });
}
