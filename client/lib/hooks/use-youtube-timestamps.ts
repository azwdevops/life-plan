import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  bulkDeleteYoutubeVideoTimestamps,
  createYoutubeVideoTimestamp,
  deleteYoutubeVideoTimestamp,
  fetchYoutubeVideoTimestamps,
  updateYoutubeVideoTimestamp,
} from "@/lib/api/youtube-media";
import {
  bulkDeleteYoutubeWatchTimestamps,
  createYoutubeWatchTimestamp,
  deleteYoutubeWatchTimestamp,
  getYoutubeWatchTimestamps,
  updateYoutubeWatchTimestamp,
} from "@/lib/api/youtube-watch-videos";
import { useAuth } from "./use-auth";

export type TimestampScope = "media" | "watch";

const KEY = "youtube-timestamps";

export function useYoutubeTimestamps(scope: TimestampScope, videoId: number) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: [KEY, scope, videoId, token],
    queryFn: () =>
      scope === "media"
        ? fetchYoutubeVideoTimestamps(token as string, videoId)
        : getYoutubeWatchTimestamps(token as string, videoId),
    enabled: Boolean(token) && isAuthenticated,
  });
}

export function useYoutubeTimestampMutations(scope: TimestampScope) {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  const refresh = () => queryClient.invalidateQueries({ queryKey: [KEY, scope] });
  const requireToken = () => {
    if (!token) throw new Error("Not authenticated");
    return token;
  };

  const create = useMutation({
    mutationFn: (data: { video_id: number; name: string; seconds_list: number[]; end_seconds?: number | null }) =>
      scope === "media"
        ? createYoutubeVideoTimestamp(requireToken(), data)
        : createYoutubeWatchTimestamp(requireToken(), data),
    onSuccess: refresh,
  });

  const update = useMutation({
    mutationFn: ({ timestampId, data }: { timestampId: number; data: { name?: string; seconds_list?: number[]; end_seconds?: number | null } }) =>
      scope === "media"
        ? updateYoutubeVideoTimestamp(requireToken(), timestampId, data)
        : updateYoutubeWatchTimestamp(requireToken(), timestampId, data),
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: (timestampId: number) =>
      scope === "media"
        ? deleteYoutubeVideoTimestamp(requireToken(), timestampId)
        : deleteYoutubeWatchTimestamp(requireToken(), timestampId),
    onSuccess: refresh,
  });

  const bulkRemove = useMutation({
    mutationFn: (ids: number[]) =>
      scope === "media"
        ? bulkDeleteYoutubeVideoTimestamps(requireToken(), ids)
        : bulkDeleteYoutubeWatchTimestamps(requireToken(), ids),
    onSuccess: refresh,
  });

  return { create, update, remove, bulkRemove };
}
