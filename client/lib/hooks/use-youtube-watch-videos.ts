import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createYoutubeWatchVideo,
  deleteYoutubeWatchVideo,
  getYoutubeWatchVideo,
  getYoutubeWatchVideos,
  saveYoutubeWatchPosition,
  updateYoutubeWatchVideo,
  type YoutubeWatchVideo,
  type YoutubeWatchVideoInput,
} from "@/lib/api/youtube-watch-videos";
import { useAuth } from "./use-auth";

const LIST_KEY = ["youtube-watch-videos"] as const;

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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: LIST_KEY }),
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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: LIST_KEY }),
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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: LIST_KEY }),
  });
}

export function useSaveYoutubeWatchPosition() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({ id, seconds }: { id: number; seconds: number }) => {
      if (!token) throw new Error("Not authenticated");
      return saveYoutubeWatchPosition(token, id, seconds);
    },
    onSuccess: (_data, { id, seconds }) => {
      queryClient.setQueryData<YoutubeWatchVideo[]>(LIST_KEY, (old) =>
        old?.map((video) =>
          video.id === id ? { ...video, resume_seconds: Math.floor(seconds) } : video
        )
      );
    },
  });
}
