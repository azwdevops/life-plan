import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  bulkDeleteYoutubeVideoTimestamps,
  createYoutubePlaylist,
  createYoutubeVideo,
  createYoutubeVideoTimestamp,
  deleteYoutubePlaylist,
  deleteYoutubeVideo,
  deleteYoutubeVideoTimestamp,
  fetchYoutubePlaylists,
  fetchYoutubePlaylistVideos,
  fetchYoutubeVideos,
  fetchYoutubeVideoTimestamps,
  updateYoutubePlaylist,
  updateYoutubeVideo,
  updateYoutubeVideoTimestamp,
} from "@/lib/api/youtube-media";
import { useAuth } from "./use-auth";

type Client = ReturnType<typeof useQueryClient>;

function invalidateMedia(queryClient: Client) {
  queryClient.invalidateQueries({ queryKey: ["youtube-media-videos"] });
  queryClient.invalidateQueries({ queryKey: ["youtube-media-playlist-videos"] });
  queryClient.invalidateQueries({ queryKey: ["youtube-media-playlists"] });
}

export function useYoutubePlaylists() {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["youtube-media-playlists", token],
    queryFn: () => fetchYoutubePlaylists(token as string),
    enabled: Boolean(token) && isAuthenticated,
  });
}

export function useCreateYoutubePlaylist() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (data: { name: string; description?: string | null }) => {
      if (!token) throw new Error("Not authenticated");
      return createYoutubePlaylist(token, data);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["youtube-media-playlists"] }),
  });
}

export function useUpdateYoutubePlaylist() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({ playlistId, data }: { playlistId: number; data: { name?: string; description?: string | null } }) => {
      if (!token) throw new Error("Not authenticated");
      return updateYoutubePlaylist(token, playlistId, data);
    },
    onSuccess: () => invalidateMedia(queryClient),
  });
}

export function useDeleteYoutubePlaylist() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (playlistId: number) => {
      if (!token) throw new Error("Not authenticated");
      return deleteYoutubePlaylist(token, playlistId);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["youtube-media-playlists"] }),
  });
}

export function useYoutubePlaylistVideos(playlistId: number | null) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["youtube-media-playlist-videos", playlistId, token],
    queryFn: () => fetchYoutubePlaylistVideos(token as string, playlistId as number),
    enabled: Boolean(token) && isAuthenticated && Boolean(playlistId),
  });
}

export function useYoutubeVideos() {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["youtube-media-videos", token],
    queryFn: () => fetchYoutubeVideos(token as string),
    enabled: Boolean(token) && isAuthenticated,
  });
}

export function useCreateYoutubeVideo() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (data: { title: string; youtube_url: string; description?: string | null; playlist_ids: number[] }) => {
      if (!token) throw new Error("Not authenticated");
      return createYoutubeVideo(token, data);
    },
    onSuccess: () => invalidateMedia(queryClient),
  });
}

export function useUpdateYoutubeVideo() {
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
      return updateYoutubeVideo(token, videoId, data);
    },
    onSuccess: () => invalidateMedia(queryClient),
  });
}

export function useDeleteYoutubeVideo() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (videoId: number) => {
      if (!token) throw new Error("Not authenticated");
      return deleteYoutubeVideo(token, videoId);
    },
    onSuccess: () => invalidateMedia(queryClient),
  });
}

export function useYoutubeVideoTimestamps(videoId: number | null) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["youtube-media-video-timestamps", videoId, token],
    queryFn: () => fetchYoutubeVideoTimestamps(token as string, videoId as number),
    enabled: Boolean(token) && isAuthenticated && Boolean(videoId),
  });
}

export function useCreateYoutubeVideoTimestamp() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (data: { video_id: number; name: string; seconds_list: number[] }) => {
      if (!token) throw new Error("Not authenticated");
      return createYoutubeVideoTimestamp(token, data);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["youtube-media-video-timestamps"] }),
  });
}

export function useUpdateYoutubeVideoTimestamp() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({ timestampId, data }: { timestampId: number; data: { name?: string; seconds_list?: number[] } }) => {
      if (!token) throw new Error("Not authenticated");
      return updateYoutubeVideoTimestamp(token, timestampId, data);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["youtube-media-video-timestamps"] }),
  });
}

export function useDeleteYoutubeVideoTimestamp() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (timestampId: number) => {
      if (!token) throw new Error("Not authenticated");
      return deleteYoutubeVideoTimestamp(token, timestampId);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["youtube-media-video-timestamps"] }),
  });
}

export function useBulkDeleteYoutubeVideoTimestamps() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (ids: number[]) => {
      if (!token) throw new Error("Not authenticated");
      return bulkDeleteYoutubeVideoTimestamps(token, ids);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["youtube-media-video-timestamps"] }),
  });
}
