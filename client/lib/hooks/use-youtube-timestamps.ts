import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  bulkDeleteYoutubeWatchTimestamps,
  createYoutubeWatchTimestamp,
  deleteYoutubeWatchTimestamp,
  getYoutubeWatchTimestamps,
  updateYoutubeWatchTimestamp,
} from "@/lib/api/youtube-watch-videos";
import { useAuth } from "./use-auth";

const KEY = "youtube-timestamps";

export function useYoutubeTimestamps(videoId: number) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: [KEY, videoId, token],
    queryFn: () => getYoutubeWatchTimestamps(token as string, videoId),
    enabled: Boolean(token) && isAuthenticated,
  });
}

export function useYoutubeTimestampMutations() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  const refresh = () => queryClient.invalidateQueries({ queryKey: [KEY] });
  const requireToken = () => {
    if (!token) throw new Error("Not authenticated");
    return token;
  };

  const create = useMutation({
    mutationFn: (data: { video_id: number; name: string; seconds_list: number[]; end_seconds?: number | null }) => createYoutubeWatchTimestamp(requireToken(), data),
    onSuccess: refresh,
  });

  const update = useMutation({
    mutationFn: ({ timestampId, data }: { timestampId: number; data: { name?: string; seconds_list?: number[]; end_seconds?: number | null } }) => updateYoutubeWatchTimestamp(requireToken(), timestampId, data),
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: (timestampId: number) => deleteYoutubeWatchTimestamp(requireToken(), timestampId),
    onSuccess: refresh,
  });

  const bulkRemove = useMutation({
    mutationFn: (ids: number[]) => bulkDeleteYoutubeWatchTimestamps(requireToken(), ids),
    onSuccess: refresh,
  });

  return { create, update, remove, bulkRemove };
}
