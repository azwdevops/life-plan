import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createYoutubePlaylist,
  createYoutubeVideo,
  deleteYoutubePlaylist,
  deleteYoutubeVideo,
  fetchYoutubePlaylists,
  saveYoutubeVideoPosition,
  fetchYoutubePlaylistVideos,
  fetchYoutubeVideos,
  updateYoutubePlaylist,
  updateYoutubeVideo,
} from "@/lib/api/youtube-media";
import { useAuth } from "./use-auth";

type Client = ReturnType<typeof useQueryClient>;

function invalidateWatchPlaylists(queryClient: Client) {
  queryClient.invalidateQueries({ queryKey: ["youtube-watch-playlists"] });
  queryClient.invalidateQueries({ queryKey: ["youtube-watch-playlist-videos"] });
  queryClient.invalidateQueries({ queryKey: ["youtube-watch-videos"] });
}

function invalidateMedia(queryClient: Client) {
  queryClient.invalidateQueries({ queryKey: ["youtube-media-videos"] });
  queryClient.invalidateQueries({ queryKey: ["youtube-media-playlist-videos"] });
  queryClient.invalidateQueries({ queryKey: ["youtube-media-playlists"] });
}

export function useSaveYoutubeVideoPosition() {
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({ id, seconds }: { id: number; seconds: number }) => {
      if (!token) throw new Error("Not authenticated");
      return saveYoutubeVideoPosition(token, id, seconds);
    },
  });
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["youtube-media-playlists"] });
      invalidateWatchPlaylists(queryClient);
    },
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
    onSuccess: () => {
      invalidateMedia(queryClient);
      invalidateWatchPlaylists(queryClient);
    },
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["youtube-media-playlists"] });
      invalidateWatchPlaylists(queryClient);
    },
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
