import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createDatabaseBackup,
  createFileBackup,
  deleteDatabaseBackup,
  deleteFileBackup,
  fetchDatabaseBackups,
  fetchFileBackups,
  getDatabaseBackupStatus,
  getFileBackupStatus,
  testDatabaseBackupConnection,
  testFileBackupDrive,
  testFileBackupPath,
  triggerDatabaseBackup,
  triggerFileBackup,
  updateDatabaseBackup,
  updateFileBackup,
  type OpsGuardianDatabaseBackupInput,
  type OpsGuardianFileBackupInput,
} from "@/lib/api/ops-guardian-backups";
import { useAuth } from "./use-auth";

export function useDatabaseBackups() {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["ops-guardian-database-backups", token],
    queryFn: () => fetchDatabaseBackups(token as string),
    enabled: Boolean(token) && isAuthenticated,
  });
}

export function useCreateDatabaseBackup() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (data: OpsGuardianDatabaseBackupInput) => {
      if (!token) throw new Error("Not authenticated");
      return createDatabaseBackup(token, data);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ops-guardian-database-backups"] }),
  });
}

export function useUpdateDatabaseBackup() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({ backupId, data }: { backupId: number; data: OpsGuardianDatabaseBackupInput }) => {
      if (!token) throw new Error("Not authenticated");
      return updateDatabaseBackup(token, backupId, data);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ops-guardian-database-backups"] }),
  });
}

export function useDeleteDatabaseBackup() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (backupId: number) => {
      if (!token) throw new Error("Not authenticated");
      return deleteDatabaseBackup(token, backupId);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ops-guardian-database-backups"] }),
  });
}

export function useTestDatabaseBackupConnection() {
  const { token } = useAuth();
  return useMutation({
    mutationFn: (backupId: number) => {
      if (!token) throw new Error("Not authenticated");
      return testDatabaseBackupConnection(token, backupId);
    },
  });
}

export function useTriggerDatabaseBackup() {
  const { token } = useAuth();
  return useMutation({
    mutationFn: (backupId: number) => {
      if (!token) throw new Error("Not authenticated");
      return triggerDatabaseBackup(token, backupId);
    },
  });
}

export function useDatabaseBackupStatus() {
  const { token } = useAuth();
  return (backupId: number) => {
    if (!token) throw new Error("Not authenticated");
    return getDatabaseBackupStatus(token, backupId);
  };
}

export function useFileBackups() {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["ops-guardian-file-backups", token],
    queryFn: () => fetchFileBackups(token as string),
    enabled: Boolean(token) && isAuthenticated,
  });
}

export function useCreateFileBackup() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (data: OpsGuardianFileBackupInput) => {
      if (!token) throw new Error("Not authenticated");
      return createFileBackup(token, data);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ops-guardian-file-backups"] }),
  });
}

export function useUpdateFileBackup() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: ({ backupId, data }: { backupId: number; data: OpsGuardianFileBackupInput }) => {
      if (!token) throw new Error("Not authenticated");
      return updateFileBackup(token, backupId, data);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ops-guardian-file-backups"] }),
  });
}

export function useDeleteFileBackup() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: (backupId: number) => {
      if (!token) throw new Error("Not authenticated");
      return deleteFileBackup(token, backupId);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ops-guardian-file-backups"] }),
  });
}

export function useTestFileBackupPath() {
  const { token } = useAuth();
  return useMutation({
    mutationFn: (backupId: number) => {
      if (!token) throw new Error("Not authenticated");
      return testFileBackupPath(token, backupId);
    },
  });
}

export function useTestFileBackupDrive() {
  const { token } = useAuth();
  return useMutation({
    mutationFn: (backupId: number) => {
      if (!token) throw new Error("Not authenticated");
      return testFileBackupDrive(token, backupId);
    },
  });
}

export function useTriggerFileBackup() {
  const { token } = useAuth();
  return useMutation({
    mutationFn: (backupId: number) => {
      if (!token) throw new Error("Not authenticated");
      return triggerFileBackup(token, backupId);
    },
  });
}

export function useFileBackupStatus() {
  const { token } = useAuth();
  return (backupId: number) => {
    if (!token) throw new Error("Not authenticated");
    return getFileBackupStatus(token, backupId);
  };
}
