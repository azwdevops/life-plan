import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createAzwLyricsBlog,
  createAzwLyricsLabel,
  deleteAzwLyricsLabel,
  fetchAzwLyricsActiveBlog,
  fetchAzwLyricsBlogs,
  fetchAzwLyricsLabels,
  importAzwLyricsData,
  resetAzwLyricsLabel,
  updateAzwLyricsBlog,
  updateAzwLyricsLabel,
  type AzwLyricsBlogInput,
} from "@/lib/api/azw-lyrics";
import { useAuth } from "./use-auth";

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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["azw-lyrics-active-blog"] }),
  });
}

export function useImportAzwLyricsData() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (exportPayload: unknown) => {
      if (!token) throw new Error("Not authenticated");
      return importAzwLyricsData(token, exportPayload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["azw-lyrics-blogs"] });
      queryClient.invalidateQueries({ queryKey: ["azw-lyrics-labels"] });
      queryClient.invalidateQueries({ queryKey: ["azw-lyrics-active-blog"] });
    },
  });
}
