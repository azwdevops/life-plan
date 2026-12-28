import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  convertYoutubeWatchVideo,
  createYoutubeWatchVideo,
  deleteYoutubeWatchVideo,
  getYoutubeWatchPlaylists,
  getYoutubeWatchPlaylistVideos,
  getYoutubeWatchVideo,
  getYoutubeWatchVideos,
  saveYoutubeWatchPosition,
  updateYoutubeWatchVideo,
  type YoutubeWatchVideo,
  type YoutubeWatchVideoInput,
} from "@/lib/api/youtube-watch-videos";
import { useAuth } from "./use-auth";

const LIST_KEY = ["youtube-watch-videos"] as const;
const PLAYLISTS_KEY = ["youtube-watch-playlists"] as const;
const PLAYLIST_VIDEOS_KEY = ["youtube-watch-playlist-videos"] as const;

function invalidateWatch(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: LIST_KEY });
  queryClient.invalidateQueries({ queryKey: PLAYLISTS_KEY });
  queryClient.invalidateQueries({ queryKey: PLAYLIST_VIDEOS_KEY });
}

export function useYoutubeWatchPlaylists() {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: PLAYLISTS_KEY,
    queryFn: () => getYoutubeWatchPlaylists(token as string),
    enabled: Boolean(token) && isAuthenticated,
    refetchOnMount: "always",
  });
}

export function useYoutubeWatchPlaylistVideos(playlistId: number | null) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: [...PLAYLIST_VIDEOS_KEY, playlistId],
    queryFn: () => getYoutubeWatchPlaylistVideos(token as string, playlistId as number),
    enabled: playlistId !== null && Boolean(token) && isAuthenticated,
  });
}

export function useConvertYoutubeWatchVideo() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => {
      if (!token) throw new Error("Not authenticated");
      return convertYoutubeWatchVideo(token, id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["youtube-media-videos"] });
      queryClient.invalidateQueries({ queryKey: ["youtube-media-playlist-videos"] });
      queryClient.invalidateQueries({ queryKey: ["youtube-media-playlists"] });
    },
  });
}

export function useYoutubeWatchVideos() {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: LIST_KEY,
    queryFn: () => getYoutubeWatchVideos(token as string),
    enabled: Boolean(token) && isAuthenticated,
    refetchOnMount: "always",
  });
}

export function useYoutubeWatchVideo(id: number | null) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["youtube-watch-video", id],
    queryFn: () => getYoutubeWatchVideo(token as string, id as number),
    enabled: id !== null && Boolean(token) && isAuthenticated,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

export function useCreateYoutubeWatchVideo() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (data: YoutubeWatchVideoInput) => {
      if (!token) throw new Error("Not authenticated");
      return createYoutubeWatchVideo(token, data);
    },
    onSuccess: () => invalidateWatch(queryClient),
  });
}

export function useUpdateYoutubeWatchVideo() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: YoutubeWatchVideoInput }) => {
      if (!token) throw new Error("Not authenticated");
      return updateYoutubeWatchVideo(token, id, data);
    },
    onSuccess: () => invalidateWatch(queryClient),
  });
}

export function useDeleteYoutubeWatchVideo() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (id: number) => {
      if (!token) throw new Error("Not authenticated");
      return deleteYoutubeWatchVideo(token, id);
    },
    onSuccess: () => invalidateWatch(queryClient),
  });
}

export function useSaveYoutubeWatchPosition() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({ id, seconds, percent }: { id: number; seconds: number; percent?: number }) => {
      if (!token) throw new Error("Not authenticated");
      return saveYoutubeWatchPosition(token, id, seconds, percent);
    },
    onSuccess: (_data, { id, seconds, percent }) => {
      queryClient.setQueryData<YoutubeWatchVideo[]>(LIST_KEY, (old) =>
        old?.map((video) =>
          video.id === id
            ? {
                ...video,
                resume_seconds: Math.floor(seconds),
                watched_percent: percent ?? video.watched_percent,
              }
            : video
        )
      );
    },
  });
}
