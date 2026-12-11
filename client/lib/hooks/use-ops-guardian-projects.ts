import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createOpsGuardianProject,
  deleteOpsGuardianProject,
  fetchOpsGuardianProjects,
  updateOpsGuardianProject,
  type OpsGuardianProjectApi,
} from "@/lib/api/ops-guardian-projects";
import { useAuth } from "./use-auth";

export function useOpsGuardianProjects() {
  const { token, isAuthenticated } = useAuth();

  return useQuery({
    queryKey: ["ops-guardian-projects", token],
    queryFn: () => fetchOpsGuardianProjects(token as string),
    enabled: Boolean(token) && isAuthenticated,
  });
}

export function useCreateOpsGuardianProject() {
  const queryClient = useQueryClient();
  const { token } = useAuth();

  return useMutation({
    mutationFn: (data: { name: string; url: string; is_live: boolean }) => {
      if (!token) throw new Error("Not authenticated");
      return createOpsGuardianProject(token, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ops-guardian-projects"] });
    },
  });
}

export function useUpdateOpsGuardianProject() {
  const queryClient = useQueryClient();
  const { token } = useAuth();

  return useMutation({
    mutationFn: ({
      projectId,
      data,
    }: {
      projectId: number;
      data: { name: string; url: string; is_live: boolean };
    }) => {
      if (!token) throw new Error("Not authenticated");
      return updateOpsGuardianProject(token, projectId, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ops-guardian-projects"] });
    },
  });
}

export function useDeleteOpsGuardianProject() {
  const queryClient = useQueryClient();
  const { token } = useAuth();

  return useMutation({
    mutationFn: (projectId: number) => {
      if (!token) throw new Error("Not authenticated");
      return deleteOpsGuardianProject(token, projectId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ops-guardian-projects"] });
    },
  });
}

export type { OpsGuardianProjectApi };
