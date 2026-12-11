import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  clearOpsGuardianLogFile,
  readOpsGuardianLogFile,
  updateOpsGuardianProjectLogs,
} from "@/lib/api/ops-guardian-logs";
import type { OpsGuardianProjectLogApi } from "@/lib/api/ops-guardian-projects";
import { useAuth } from "./use-auth";

export function useUpdateOpsGuardianProjectLogs() {
  const queryClient = useQueryClient();
  const { token } = useAuth();

  return useMutation({
    mutationFn: ({
      projectId,
      logs,
    }: {
      projectId: number;
      logs: Array<Pick<OpsGuardianProjectLogApi, "log_name" | "log_location" | "enabled">>;
    }) => {
      if (!token) throw new Error("Not authenticated");
      return updateOpsGuardianProjectLogs(token, projectId, logs);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ops-guardian-projects"] });
    },
  });
}

export function useReadOpsGuardianLogFile() {
  const { token } = useAuth();

  return useMutation({
    mutationFn: ({ projectId, logName, lines }: { projectId: number; logName: string; lines: number }) => {
      if (!token) throw new Error("Not authenticated");
      return readOpsGuardianLogFile(token, projectId, logName, lines);
    },
  });
}

export function useClearOpsGuardianLogFile() {
  const { token } = useAuth();

  return useMutation({
    mutationFn: ({ projectId, logName, password }: { projectId: number; logName: string; password: string }) => {
      if (!token) throw new Error("Not authenticated");
      return clearOpsGuardianLogFile(token, projectId, logName, password);
    },
  });
}
