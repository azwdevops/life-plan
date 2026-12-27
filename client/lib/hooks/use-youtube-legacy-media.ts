import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { claimUnassignedLegacyMedia, getUnassignedLegacyMedia } from "@/lib/api/youtube-legacy-media";
import { useAuth } from "./use-auth";

const KEY = ["youtube-legacy-media-unassigned"] as const;

export function useUnassignedLegacyMedia() {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: KEY,
    queryFn: () => getUnassignedLegacyMedia(token as string),
    enabled: Boolean(token) && isAuthenticated,
    retry: false,
  });
}

export function useClaimLegacyMedia() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: () => {
      if (!token) throw new Error("Not authenticated");
      return claimUnassignedLegacyMedia(token);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}
