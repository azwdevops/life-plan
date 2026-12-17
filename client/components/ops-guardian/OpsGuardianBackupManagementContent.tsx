"use client";

import { useState, type FormEvent } from "react";
import { RightDrawer } from "@/components/RightDrawer";
import { Dialog } from "@/components/Dialog";
import { RowActionsMenu } from "@/components/azw-books/RowActionsMenu";
import {
  useCreateDatabaseBackup,
  useCreateFileBackup,
  useDatabaseBackups,
  useDatabaseBackupStatus,
  useDeleteDatabaseBackup,
  useDeleteFileBackup,
  useFileBackups,
  useFileBackupStatus,
  useTestDatabaseBackupConnection,
  useTestFileBackupDrive,
  useTestFileBackupPath,
  useTriggerDatabaseBackup,
  useTriggerFileBackup,
  useUpdateDatabaseBackup,
  useUpdateFileBackup,
} from "@/lib/hooks/use-ops-guardian-backups";
import type {
  BackupDbType,
  OpsGuardianDatabaseBackupApi,
  OpsGuardianDatabaseBackupInput,
  OpsGuardianFileBackupApi,
  OpsGuardianFileBackupInput,
} from "@/lib/api/ops-guardian-backups";

type BackupTab = "database" | "files";

const TAB_CONFIG: Array<{ id: BackupTab; label: string }> = [
  { id: "database", label: "Database Backups" },
  { id: "files", label: "Folder / File Backups" },
];

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

function formatLastBackup(value: string | null): string {
  if (!value) return "Never";
  return new Date(value).toLocaleString();
}

const EMPTY_DB_FORM: OpsGuardianDatabaseBackupInput = {
  name: "",
  db_type: "postgresql",
  db_name: "",
  backup_path: "",
  google_drive_folder_id: "",
  is_active: true,
};

const EMPTY_FILE_FORM: OpsGuardianFileBackupInput = {
  name: "",
  source_path: "",
  google_drive_folder_id: "",
  is_active: true,
};

export function OpsGuardianBackupManagementContent() {
  const [activeTab, setActiveTab] = useState<BackupTab>("database");

  // --- Database backups state ---
  const { data: dbBackups, isLoading: dbLoading, isFetching: dbFetching, refetch: refetchDbBackups } = useDatabaseBackups();
  const createDbBackup = useCreateDatabaseBackup();
  const updateDbBackup = useUpdateDatabaseBackup();
  const deleteDbBackup = useDeleteDatabaseBackup();
  const testDbConnection = useTestDatabaseBackupConnection();
  const triggerDbBackup = useTriggerDatabaseBackup();
  const getDbBackupStatus = useDatabaseBackupStatus();

  const [dbDrawerOpen, setDbDrawerOpen] = useState(false);
  const [editingDbBackup, setEditingDbBackup] = useState<OpsGuardianDatabaseBackupApi | null>(null);
  const [dbForm, setDbForm] = useState<OpsGuardianDatabaseBackupInput>(EMPTY_DB_FORM);
  const [dbFormError, setDbFormError] = useState<string | null>(null);
  const [deleteDbTarget, setDeleteDbTarget] = useState<OpsGuardianDatabaseBackupApi | null>(null);
  const [deleteDbError, setDeleteDbError] = useState<string | null>(null);
  const [testingDbId, setTestingDbId] = useState<number | null>(null);
  const [runningDbIds, setRunningDbIds] = useState<Set<number>>(new Set());
  const [backingUpAllDb, setBackingUpAllDb] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // --- File backups state ---
  const { data: fileBackups, isLoading: fileLoading, isFetching: fileFetching, refetch: refetchFileBackups } = useFileBackups();
  const createFileBackupMutation = useCreateFileBackup();
  const updateFileBackupMutation = useUpdateFileBackup();
  const deleteFileBackupMutation = useDeleteFileBackup();
  const testFilePath = useTestFileBackupPath();
  const testFileDrive = useTestFileBackupDrive();
  const triggerFileBackupMutation = useTriggerFileBackup();
  const getFileBackupStatus = useFileBackupStatus();

  const [fileDrawerOpen, setFileDrawerOpen] = useState(false);
  const [editingFileBackup, setEditingFileBackup] = useState<OpsGuardianFileBackupApi | null>(null);
  const [fileForm, setFileForm] = useState<OpsGuardianFileBackupInput>(EMPTY_FILE_FORM);
  const [fileFormError, setFileFormError] = useState<string | null>(null);
  const [deleteFileTarget, setDeleteFileTarget] = useState<OpsGuardianFileBackupApi | null>(null);
  const [deleteFileError, setDeleteFileError] = useState<string | null>(null);
  const [testingFileId, setTestingFileId] = useState<number | null>(null);
  const [backingUpAllFiles, setBackingUpAllFiles] = useState(false);
  const [runningFileIds, setRunningFileIds] = useState<Set<number>>(new Set());

  const pollDbStatus = (backupId: number) => {
    setRunningDbIds((prev) => new Set(prev).add(backupId));
    const interval = setInterval(async () => {
      try {
        const status = await getDbBackupStatus(backupId);
        if (!status.running) {
          clearInterval(interval);
          setRunningDbIds((prev) => {
            const next = new Set(prev);
            next.delete(backupId);
            return next;
          });
          refetchDbBackups();
          if (status.last_run_status === "failed") {
            setToast(status.last_run_error ?? "Database backup failed");
          }
        }
      } catch {
        clearInterval(interval);
      }
    }, 3000);
  };

  const pollFileStatus = (backupId: number) => {
    setRunningFileIds((prev) => new Set(prev).add(backupId));
    const interval = setInterval(async () => {
      try {
        const status = await getFileBackupStatus(backupId);
        if (!status.running) {
          clearInterval(interval);
          setRunningFileIds((prev) => {
            const next = new Set(prev);
            next.delete(backupId);
            return next;
          });
          refetchFileBackups();
          if (status.last_run_status === "failed") {
            setToast(status.last_run_error ?? "File backup failed");
          }
        }
      } catch {
        clearInterval(interval);
      }
    }, 3000);
  };

  const openCreateDbDrawer = () => {
    setEditingDbBackup(null);
    setDbForm(EMPTY_DB_FORM);
    setDbFormError(null);
    setDbDrawerOpen(true);
  };

  const openEditDbDrawer = (backup: OpsGuardianDatabaseBackupApi) => {
    setEditingDbBackup(backup);
    setDbForm({
      name: backup.name,
      db_type: backup.db_type,
      db_name: backup.db_name,
      backup_path: backup.backup_path,
      google_drive_folder_id: backup.google_drive_folder_id,
      is_active: backup.is_active,
    });
    setDbFormError(null);
    setDbDrawerOpen(true);
  };

  const handleSubmitDbBackup = async (e: FormEvent) => {
    e.preventDefault();
    setDbFormError(null);
    try {
      if (editingDbBackup) {
        await updateDbBackup.mutateAsync({ backupId: editingDbBackup.id, data: dbForm });
      } else {
        await createDbBackup.mutateAsync(dbForm);
      }
      setDbDrawerOpen(false);
    } catch (err) {
      setDbFormError(errorMessage(err, "Failed to save backup configuration"));
    }
  };

  const handleConfirmDeleteDb = async () => {
    if (!deleteDbTarget) return;
    try {
      await deleteDbBackup.mutateAsync(deleteDbTarget.id);
      setDeleteDbTarget(null);
      setDeleteDbError(null);
    } catch (err) {
      setDeleteDbError(errorMessage(err, "Failed to delete backup configuration"));
    }
  };

  const handleTestDbConnection = async (backup: OpsGuardianDatabaseBackupApi) => {
    setTestingDbId(backup.id);
    try {
      await testDbConnection.mutateAsync(backup.id);
      setToast("Database connection successful");
    } catch (err) {
      setToast(errorMessage(err, "Database connection failed"));
    } finally {
      setTestingDbId(null);
    }
  };

  const handleTriggerDbBackup = async (backup: OpsGuardianDatabaseBackupApi) => {
    try {
      await triggerDbBackup.mutateAsync(backup.id);
      setToast("Backup started in background");
      pollDbStatus(backup.id);
    } catch (err) {
      setToast(errorMessage(err, "Failed to trigger backup"));
    }
  };

  const handleBackupAllActiveDb = async () => {
    const activeBackups = (dbBackups ?? []).filter((backup) => backup.is_active && !runningDbIds.has(backup.id));
    if (activeBackups.length === 0) {
      setToast("No active database backup configurations to run");
      return;
    }

    setBackingUpAllDb(true);
    let successCount = 0;
    let failCount = 0;

    for (const backup of activeBackups) {
      try {
        await triggerDbBackup.mutateAsync(backup.id);
        successCount += 1;
        pollDbStatus(backup.id);
      } catch {
        failCount += 1;
      }
    }

    setBackingUpAllDb(false);
    setToast(
      failCount === 0
        ? `All ${successCount} database backups started in background`
        : `${successCount} started, ${failCount} failed to start`
    );
  };

  const openCreateFileDrawer = () => {
    setEditingFileBackup(null);
    setFileForm(EMPTY_FILE_FORM);
    setFileFormError(null);
    setFileDrawerOpen(true);
  };

  const openEditFileDrawer = (backup: OpsGuardianFileBackupApi) => {
    setEditingFileBackup(backup);
    setFileForm({
      name: backup.name,
      source_path: backup.source_path,
      google_drive_folder_id: backup.google_drive_folder_id,
      is_active: backup.is_active,
    });
    setFileFormError(null);
    setFileDrawerOpen(true);
  };

  const handleSubmitFileBackup = async (e: FormEvent) => {
    e.preventDefault();
    setFileFormError(null);
    try {
      if (editingFileBackup) {
        await updateFileBackupMutation.mutateAsync({ backupId: editingFileBackup.id, data: fileForm });
      } else {
        await createFileBackupMutation.mutateAsync(fileForm);
      }
      setFileDrawerOpen(false);
    } catch (err) {
      setFileFormError(errorMessage(err, "Failed to save file backup configuration"));
    }
  };

  const handleConfirmDeleteFile = async () => {
    if (!deleteFileTarget) return;
    try {
      await deleteFileBackupMutation.mutateAsync(deleteFileTarget.id);
      setDeleteFileTarget(null);
      setDeleteFileError(null);
    } catch (err) {
      setDeleteFileError(errorMessage(err, "Failed to delete file backup configuration"));
    }
  };

  const handleTestFilePath = async (backup: OpsGuardianFileBackupApi) => {
    setTestingFileId(backup.id);
    try {
      await testFilePath.mutateAsync(backup.id);
      setToast("Source path is accessible");
    } catch (err) {
      setToast(errorMessage(err, "Source path check failed"));
    } finally {
      setTestingFileId(null);
    }
  };

  const handleTestFileDrive = async (backup: OpsGuardianFileBackupApi) => {
    setTestingFileId(backup.id);
    try {
      await testFileDrive.mutateAsync(backup.id);
      setToast("Google Drive folder is accessible");
    } catch (err) {
      setToast(errorMessage(err, "Google Drive check failed"));
    } finally {
      setTestingFileId(null);
    }
  };

  const handleTriggerFileBackup = async (backup: OpsGuardianFileBackupApi) => {
    try {
      await triggerFileBackupMutation.mutateAsync(backup.id);
      setToast("File backup started in background");
      pollFileStatus(backup.id);
    } catch (err) {
      setToast(errorMessage(err, "Failed to trigger file backup"));
    }
  };

  const handleBackupAllActiveFiles = async () => {
    const activeBackups = (fileBackups ?? []).filter((backup) => backup.is_active && !runningFileIds.has(backup.id));
    if (activeBackups.length === 0) {
      setToast("No active file backup configurations to run");
      return;
    }

    setBackingUpAllFiles(true);
    let successCount = 0;
    let failCount = 0;

    for (const backup of activeBackups) {
      try {
        await triggerFileBackupMutation.mutateAsync(backup.id);
        successCount += 1;
        pollFileStatus(backup.id);
      } catch {
        failCount += 1;
      }
    }

    setBackingUpAllFiles(false);
    setToast(
      failCount === 0
        ? `All ${successCount} file backups started in background`
        : `${successCount} started, ${failCount} failed to start`
    );
  };

  return (
    <div>
      <div className="border-b border-zinc-200/80 bg-white px-4 py-3 dark:border-zinc-700/80 dark:bg-zinc-900 md:px-6">
        <select
          value={activeTab}
          onChange={(e) => setActiveTab(e.target.value as BackupTab)}
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 md:hidden"
        >
          {TAB_CONFIG.map((tab) => (
            <option key={tab.id} value={tab.id}>
              {tab.label}
            </option>
          ))}
        </select>
        <div className="hidden w-full md:flex">
          {TAB_CONFIG.map((tab) => {
            const selected = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 px-3 py-1.5 text-sm font-medium transition-colors ${
                  selected
                    ? "bg-blue-600 text-white dark:bg-blue-500"
                    : "bg-white text-zinc-700 hover:bg-zinc-100 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-4 md:p-6">
        {toast ? (
          <div className="mb-4 rounded-lg border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
            <div className="flex items-start justify-between gap-2">
              <span>{toast}</span>
              <button type="button" onClick={() => setToast(null)} className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200">
                ✕
              </button>
            </div>
          </div>
        ) : null}

        {activeTab === "database" ? (
          <div>
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => refetchDbBackups()}
                  disabled={dbFetching}
                  className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  {dbFetching ? "Refreshing…" : "Refresh"}
                </button>
                <button
                  type="button"
                  onClick={handleBackupAllActiveDb}
                  disabled={backingUpAllDb || (dbBackups ?? []).filter((b) => b.is_active).length === 0}
                  className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  {backingUpAllDb ? "Backing Up All…" : "Backup All Active"}
                </button>
                <button
                  type="button"
                  onClick={openCreateDbDrawer}
                  className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 dark:bg-blue-500"
                >
                  Add Database Backup
                </button>
              </div>
            </div>

            {dbLoading ? (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>
            ) : !dbBackups || dbBackups.length === 0 ? (
              <div className="rounded-lg border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                No database backup configurations yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {dbBackups.map((backup) => {
                  const isRunning = runningDbIds.has(backup.id);
                  return (
                    <div
                      key={backup.id}
                      className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-900"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">{backup.name}</p>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                              {backup.db_type}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                                backup.is_active
                                  ? "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300"
                                  : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                              }`}
                            >
                              {backup.is_active ? "Active" : "Inactive"}
                            </span>
                            {isRunning ? (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                                Running…
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                            Last backup: {formatLastBackup(backup.latest_backup_datetime)}
                          </p>
                        </div>
                        <RowActionsMenu
                          ariaLabel={`Actions for ${backup.name}`}
                          items={[
                            {
                              label: testingDbId === backup.id ? "Testing…" : "Test Connection",
                              onClick: () => handleTestDbConnection(backup),
                            },
                            ...(backup.is_active && !isRunning
                              ? [{ label: "Trigger Backup", onClick: () => handleTriggerDbBackup(backup) }]
                              : []),
                            { label: "Edit", onClick: () => openEditDbDrawer(backup) },
                            { label: "Delete", onClick: () => setDeleteDbTarget(backup), danger: true },
                          ]}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div>
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => refetchFileBackups()}
                  disabled={fileFetching}
                  className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  {fileFetching ? "Refreshing…" : "Refresh"}
                </button>
                <button
                  type="button"
                  onClick={handleBackupAllActiveFiles}
                  disabled={backingUpAllFiles || (fileBackups ?? []).filter((b) => b.is_active).length === 0}
                  className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  {backingUpAllFiles ? "Backing Up All…" : "Backup All Active"}
                </button>
                <button
                  type="button"
                  onClick={openCreateFileDrawer}
                  className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 dark:bg-blue-500"
                >
                  Add Folder/File Backup
                </button>
              </div>
            </div>

            {fileLoading ? (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>
            ) : !fileBackups || fileBackups.length === 0 ? (
              <div className="rounded-lg border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                No folder/file backup configurations yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {fileBackups.map((backup) => {
                  const isRunning = runningFileIds.has(backup.id);
                  return (
                    <div
                      key={backup.id}
                      className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-900"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">{backup.name}</p>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                              Incremental
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                                backup.is_active
                                  ? "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300"
                                  : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                              }`}
                            >
                              {backup.is_active ? "Active" : "Inactive"}
                            </span>
                            {isRunning ? (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                                Running…
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                            Last backup: {formatLastBackup(backup.latest_backup_datetime)}
                          </p>
                        </div>
                        <RowActionsMenu
                          ariaLabel={`Actions for ${backup.name}`}
                          items={[
                            {
                              label: testingFileId === backup.id ? "Testing…" : "Test Path",
                              onClick: () => handleTestFilePath(backup),
                            },
                            {
                              label: testingFileId === backup.id ? "Testing…" : "Test Drive Folder",
                              onClick: () => handleTestFileDrive(backup),
                            },
                            ...(backup.is_active && !isRunning
                              ? [{ label: "Trigger Backup", onClick: () => handleTriggerFileBackup(backup) }]
                              : []),
                            { label: "Edit", onClick: () => openEditFileDrawer(backup) },
                            { label: "Delete", onClick: () => setDeleteFileTarget(backup), danger: true },
                          ]}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Add/Edit Database Backup drawer */}
      <RightDrawer
        open={dbDrawerOpen}
        onClose={() => setDbDrawerOpen(false)}
        title={editingDbBackup ? "Edit Database Backup" : "Add Database Backup"}
      >
        <form onSubmit={handleSubmitDbBackup} className="space-y-4">
          {dbFormError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300">
              {dbFormError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Configuration Name</label>
            <input
              type="text"
              required
              value={dbForm.name}
              onChange={(e) => setDbForm({ ...dbForm, name: e.target.value })}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Database Type</label>
              <select
                value={dbForm.db_type}
                onChange={(e) => setDbForm({ ...dbForm, db_type: e.target.value as BackupDbType })}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              >
                <option value="postgresql">PostgreSQL</option>
                <option value="mongodb">MongoDB</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Database Name</label>
              <input
                type="text"
                required
                value={dbForm.db_name}
                onChange={(e) => setDbForm({ ...dbForm, db_name: e.target.value })}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Backup Staging Path</label>
            <input
              type="text"
              required
              placeholder="/tmp/life-plan-db-backups"
              value={dbForm.backup_path}
              onChange={(e) => setDbForm({ ...dbForm, backup_path: e.target.value })}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Local directory on the server where the dump is written before upload, then deleted.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Google Drive Folder ID</label>
            <input
              type="text"
              required
              value={dbForm.google_drive_folder_id}
              onChange={(e) => setDbForm({ ...dbForm, google_drive_folder_id: e.target.value })}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Folder ID or share URL. Must be shared with the service account as Editor.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              id="db-is-active"
              type="checkbox"
              checked={dbForm.is_active}
              onChange={(e) => setDbForm({ ...dbForm, is_active: e.target.checked })}
              className="h-4 w-4 rounded border-zinc-300"
            />
            <label htmlFor="db-is-active" className="text-sm text-zinc-700 dark:text-zinc-300">
              Active
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDbDrawerOpen(false)}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createDbBackup.isPending || updateDbBackup.isPending}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500"
            >
              {createDbBackup.isPending || updateDbBackup.isPending ? "Saving…" : editingDbBackup ? "Save Changes" : "Create Configuration"}
            </button>
          </div>
        </form>
      </RightDrawer>

      {/* Add/Edit File Backup drawer */}
      <RightDrawer
        open={fileDrawerOpen}
        onClose={() => setFileDrawerOpen(false)}
        title={editingFileBackup ? "Edit Folder/File Backup" : "Add Folder/File Backup"}
      >
        <form onSubmit={handleSubmitFileBackup} className="space-y-4">
          {fileFormError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300">
              {fileFormError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Configuration Name</label>
            <input
              type="text"
              required
              value={fileForm.name}
              onChange={(e) => setFileForm({ ...fileForm, name: e.target.value })}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Source Path</label>
            <input
              type="text"
              required
              value={fileForm.source_path}
              onChange={(e) => setFileForm({ ...fileForm, source_path: e.target.value })}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
            <p className="text-xs text-zinc-500 dark:text-zinc-400">A single file or an entire folder on the server.</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Google Drive Folder ID</label>
            <input
              type="text"
              required
              value={fileForm.google_drive_folder_id}
              onChange={(e) => setFileForm({ ...fileForm, google_drive_folder_id: e.target.value })}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              id="file-is-active"
              type="checkbox"
              checked={fileForm.is_active}
              onChange={(e) => setFileForm({ ...fileForm, is_active: e.target.checked })}
              className="h-4 w-4 rounded border-zinc-300"
            />
            <label htmlFor="file-is-active" className="text-sm text-zinc-700 dark:text-zinc-300">
              Active
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFileDrawerOpen(false)}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createFileBackupMutation.isPending || updateFileBackupMutation.isPending}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500"
            >
              {createFileBackupMutation.isPending || updateFileBackupMutation.isPending
                ? "Saving…"
                : editingFileBackup
                  ? "Save Changes"
                  : "Create Configuration"}
            </button>
          </div>
        </form>
      </RightDrawer>

      {/* Delete database backup confirmation */}
      <Dialog
        isOpen={deleteDbTarget !== null}
        onClose={() => {
          setDeleteDbTarget(null);
          setDeleteDbError(null);
        }}
        title="Delete Backup Configuration"
        size="sm"
        variant="danger"
      >
        <div className="space-y-4">
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            Are you sure you want to delete{" "}
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">{deleteDbTarget?.name}</span>? This action
            cannot be undone.
          </p>
          {deleteDbError ? <p className="text-sm text-red-600 dark:text-red-400">{deleteDbError}</p> : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setDeleteDbTarget(null);
                setDeleteDbError(null);
              }}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDeleteDb}
              disabled={deleteDbBackup.isPending}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50 dark:bg-red-500"
            >
              {deleteDbBackup.isPending ? "Deleting…" : "Delete"}
            </button>
          </div>
        </div>
      </Dialog>

      {/* Delete file backup confirmation */}
      <Dialog
        isOpen={deleteFileTarget !== null}
        onClose={() => {
          setDeleteFileTarget(null);
          setDeleteFileError(null);
        }}
        title="Delete Backup Configuration"
        size="sm"
        variant="danger"
      >
        <div className="space-y-4">
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            Are you sure you want to delete{" "}
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">{deleteFileTarget?.name}</span>? This
            action cannot be undone.
          </p>
          {deleteFileError ? <p className="text-sm text-red-600 dark:text-red-400">{deleteFileError}</p> : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setDeleteFileTarget(null);
                setDeleteFileError(null);
              }}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDeleteFile}
              disabled={deleteFileBackupMutation.isPending}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50 dark:bg-red-500"
            >
              {deleteFileBackupMutation.isPending ? "Deleting…" : "Delete"}
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
