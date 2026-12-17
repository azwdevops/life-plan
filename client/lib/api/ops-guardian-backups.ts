import { handleApiResponse } from "../api-utils";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
if (!API_BASE_URL) {
  throw new Error("NEXT_PUBLIC_API_URL environment variable is required");
}

export type BackupDbType = "postgresql" | "mongodb";

export interface OpsGuardianDatabaseBackupApi {
  id: number;
  name: string;
  db_type: BackupDbType;
  db_name: string;
  backup_path: string;
  google_drive_folder_id: string;
  is_active: boolean;
  latest_backup_datetime: string | null;
  is_running: boolean;
  last_run_status: string | null;
  last_run_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface OpsGuardianDatabaseBackupInput {
  name: string;
  db_type: BackupDbType;
  db_name: string;
  backup_path: string;
  google_drive_folder_id: string;
  is_active: boolean;
}

export interface OpsGuardianFileBackupApi {
  id: number;
  name: string;
  source_path: string;
  google_drive_folder_id: string;
  is_active: boolean;
  latest_backup_datetime: string | null;
  is_running: boolean;
  last_run_status: string | null;
  last_run_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface OpsGuardianFileBackupInput {
  name: string;
  source_path: string;
  google_drive_folder_id: string;
  is_active: boolean;
}

function authJsonHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

async function backupErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === "string") return body.detail;
  } catch {
    // ignore
  }
  return fallback;
}

async function parseOrThrow<T>(response: Response, fallback: string): Promise<T> {
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error(await backupErrorMessage(response, fallback));
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

// --- Database backups ---

export async function fetchDatabaseBackups(token: string): Promise<OpsGuardianDatabaseBackupApi[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/backups/database-backups`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to load database backups");
}

export async function createDatabaseBackup(
  token: string,
  data: OpsGuardianDatabaseBackupInput
): Promise<OpsGuardianDatabaseBackupApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/backups/database-backups`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to create database backup");
}

export async function updateDatabaseBackup(
  token: string,
  backupId: number,
  data: OpsGuardianDatabaseBackupInput
): Promise<OpsGuardianDatabaseBackupApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/backups/database-backups/${backupId}`, {
    method: "PUT",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to update database backup");
}

export async function deleteDatabaseBackup(token: string, backupId: number): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/backups/database-backups/${backupId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to delete database backup");
}

export async function testDatabaseBackupConnection(token: string, backupId: number): Promise<{ message: string }> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/ops-guardian/backups/database-backups/${backupId}/test-connection`,
    { method: "POST", headers: { Authorization: `Bearer ${token}` } }
  );
  return parseOrThrow(response, "Database connection failed");
}

export async function triggerDatabaseBackup(token: string, backupId: number): Promise<{ message: string }> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/ops-guardian/backups/database-backups/${backupId}/trigger-backup`,
    { method: "POST", headers: { Authorization: `Bearer ${token}` } }
  );
  return parseOrThrow(response, "Failed to trigger backup");
}

export interface BackupStatusApi {
  running: boolean;
  last_run_status: string | null;
  last_run_error: string | null;
}

export async function getDatabaseBackupStatus(token: string, backupId: number): Promise<BackupStatusApi> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/ops-guardian/backups/database-backups/${backupId}/backup-status`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return parseOrThrow(response, "Failed to fetch backup status");
}

// --- File backups ---

export async function fetchFileBackups(token: string): Promise<OpsGuardianFileBackupApi[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/backups/file-backups`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to load file backups");
}

export async function createFileBackup(
  token: string,
  data: OpsGuardianFileBackupInput
): Promise<OpsGuardianFileBackupApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/backups/file-backups`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to create file backup");
}

export async function updateFileBackup(
  token: string,
  backupId: number,
  data: OpsGuardianFileBackupInput
): Promise<OpsGuardianFileBackupApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/backups/file-backups/${backupId}`, {
    method: "PUT",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to update file backup");
}

export async function deleteFileBackup(token: string, backupId: number): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/backups/file-backups/${backupId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to delete file backup");
}

export async function testFileBackupPath(token: string, backupId: number): Promise<{ message: string }> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/backups/file-backups/${backupId}/test-path`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Source path check failed");
}

export async function testFileBackupDrive(token: string, backupId: number): Promise<{ message: string }> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/backups/file-backups/${backupId}/test-drive`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Google Drive check failed");
}

export async function triggerFileBackup(token: string, backupId: number): Promise<{ message: string }> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/ops-guardian/backups/file-backups/${backupId}/trigger-backup`,
    { method: "POST", headers: { Authorization: `Bearer ${token}` } }
  );
  return parseOrThrow(response, "Failed to trigger file backup");
}

export async function getFileBackupStatus(token: string, backupId: number): Promise<BackupStatusApi> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/ops-guardian/backups/file-backups/${backupId}/backup-status`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return parseOrThrow(response, "Failed to fetch backup status");
}
