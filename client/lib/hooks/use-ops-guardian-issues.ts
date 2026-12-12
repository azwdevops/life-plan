import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getAdminUsers } from "@/lib/api/auth";
import {
  addIssueComment,
  createIssue,
  createIssueCategory,
  deleteIssue,
  deleteIssueCategory,
  fetchIssueCategories,
  fetchIssueComments,
  fetchIssues,
  moveIssueCategory,
  updateIssue,
  updateIssueCategory,
  type OpsGuardianIssueInput,
} from "@/lib/api/ops-guardian-issues";
import { useAuth } from "./use-auth";

export function useIssueCategories() {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["ops-guardian-issue-categories", token],
    queryFn: () => fetchIssueCategories(token as string),
    enabled: Boolean(token) && isAuthenticated,
  });
}

export function useCreateIssueCategory() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (data: { name: string; column_number: number }) => {
      if (!token) throw new Error("Not authenticated");
      return createIssueCategory(token, data);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ops-guardian-issue-categories"] }),
  });
}

export function useUpdateIssueCategory() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({ categoryId, data }: { categoryId: number; data: { name: string; column_number: number } }) => {
      if (!token) throw new Error("Not authenticated");
      return updateIssueCategory(token, categoryId, data);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ops-guardian-issue-categories"] }),
  });
}

export function useDeleteIssueCategory() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (categoryId: number) => {
      if (!token) throw new Error("Not authenticated");
      return deleteIssueCategory(token, categoryId);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ops-guardian-issue-categories"] }),
  });
}

export function useIssues() {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["ops-guardian-issues", token],
    queryFn: () => fetchIssues(token as string),
    enabled: Boolean(token) && isAuthenticated,
  });
}

export function useCreateIssue() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (data: OpsGuardianIssueInput) => {
      if (!token) throw new Error("Not authenticated");
      return createIssue(token, data);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ops-guardian-issues"] }),
  });
}

export function useUpdateIssue() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({ issueId, data }: { issueId: number; data: OpsGuardianIssueInput }) => {
      if (!token) throw new Error("Not authenticated");
      return updateIssue(token, issueId, data);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ops-guardian-issues"] }),
  });
}

export function useMoveIssueCategory() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({ issueId, categoryId }: { issueId: number; categoryId: number | null }) => {
      if (!token) throw new Error("Not authenticated");
      return moveIssueCategory(token, issueId, categoryId);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ops-guardian-issues"] }),
  });
}

export function useDeleteIssue() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (issueId: number) => {
      if (!token) throw new Error("Not authenticated");
      return deleteIssue(token, issueId);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ops-guardian-issues"] }),
  });
}

export function useIssueComments(issueId: number | null) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["ops-guardian-issue-comments", issueId, token],
    queryFn: () => fetchIssueComments(token as string, issueId as number),
    enabled: Boolean(token) && isAuthenticated && issueId != null,
  });
}

export function useAddIssueComment() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({ issueId, text }: { issueId: number; text: string }) => {
      if (!token) throw new Error("Not authenticated");
      return addIssueComment(token, issueId, text);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["ops-guardian-issue-comments", variables.issueId] });
      queryClient.invalidateQueries({ queryKey: ["ops-guardian-issues"] });
    },
  });
}

export function useAdminUsersList() {
  const { token, isAuthenticated, user } = useAuth();
  const isAdmin = user?.groups?.includes("admin");
  return useQuery({
    queryKey: ["admin-users", token],
    queryFn: () => getAdminUsers(token as string),
    enabled: Boolean(token) && isAuthenticated && Boolean(isAdmin),
  });
}
