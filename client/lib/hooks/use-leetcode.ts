import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createLeetCodeQuestion,
  deleteLeetCodeQuestion,
  fetchLeetCodeQuestions,
  updateLeetCodeQuestion,
  type LeetCodeQuestionInput,
} from "@/lib/api/leetcode";
import { useAuth } from "./use-auth";

function invalidateLeetCodeQuestions(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["leetcode-questions"] });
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
