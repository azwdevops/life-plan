import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createLeetCodeAlgorithm,
  createLeetCodeQuestion,
  deleteLeetCodeAlgorithm,
  deleteLeetCodeQuestion,
  fetchLeetCodeAlgorithms,
  fetchLeetCodeQuestions,
  updateLeetCodeQuestion,
  type LeetCodeQuestionInput,
} from "@/lib/api/leetcode";
import { useAuth } from "./use-auth";

function invalidateLeetCodeQuestions(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["leetcode-questions"] });
}

function invalidateLeetCodeAlgorithms(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["leetcode-algorithms"] });
}

export function useLeetCodeQuestions() {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["leetcode-questions", token],
    queryFn: () => fetchLeetCodeQuestions(token as string),
    enabled: Boolean(token) && isAuthenticated,
  });
}

export function useCreateLeetCodeQuestion() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (data: LeetCodeQuestionInput) => {
      if (!token) throw new Error("Not authenticated");
      return createLeetCodeQuestion(token, data);
    },
    onSuccess: () => invalidateLeetCodeQuestions(queryClient),
  });
}

export function useUpdateLeetCodeQuestion() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({
      questionId,
      data,
    }: {
      questionId: number;
      data: LeetCodeQuestionInput & { is_reviewed: boolean; is_highlighted: boolean };
    }) => {
      if (!token) throw new Error("Not authenticated");
      return updateLeetCodeQuestion(token, questionId, data);
    },
    onSuccess: () => invalidateLeetCodeQuestions(queryClient),
  });
}

export function useDeleteLeetCodeQuestion() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (questionId: number) => {
      if (!token) throw new Error("Not authenticated");
      return deleteLeetCodeQuestion(token, questionId);
    },
    onSuccess: () => invalidateLeetCodeQuestions(queryClient),
  });
}

export function useLeetCodeAlgorithms() {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["leetcode-algorithms", token],
    queryFn: () => fetchLeetCodeAlgorithms(token as string),
    enabled: Boolean(token) && isAuthenticated,
  });
}

export function useCreateLeetCodeAlgorithm() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (name: string) => {
      if (!token) throw new Error("Not authenticated");
      return createLeetCodeAlgorithm(token, name);
    },
    onSuccess: () => invalidateLeetCodeAlgorithms(queryClient),
  });
}

export function useDeleteLeetCodeAlgorithm() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (algorithmId: number) => {
      if (!token) throw new Error("Not authenticated");
      return deleteLeetCodeAlgorithm(token, algorithmId);
    },
    onSuccess: () => {
      invalidateLeetCodeAlgorithms(queryClient);
      invalidateLeetCodeQuestions(queryClient);
    },
  });
}
