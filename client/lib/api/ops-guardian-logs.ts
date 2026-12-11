import { handleApiResponse } from "../api-utils";
import type { OpsGuardianProjectApi, OpsGuardianProjectLogApi } from "./ops-guardian-projects";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
if (!API_BASE_URL) {
  throw new Error("NEXT_PUBLIC_API_URL environment variable is required");
}

export interface OpsGuardianLogReadResultApi {
  lines: string[];
  total_lines: number;
}

function authJsonHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

async function opsGuardianLogsErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === "string") return body.detail;
  } catch {
    // ignore
  }
  return fallback;
}

export async function updateOpsGuardianProjectLogs(
  token: string,
  projectId: number,
  logs: Array<Pick<OpsGuardianProjectLogApi, "log_name" | "log_location" | "enabled">>
): Promise<OpsGuardianProjectApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/projects/${projectId}/logs`, {
    method: "PUT",
    headers: authJsonHeaders(token),
    body: JSON.stringify({ logs }),
  });
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error(await opsGuardianLogsErrorMessage(response, "Failed to save log configuration"));
  }
  return (await response.json()) as OpsGuardianProjectApi;
}

export async function readOpsGuardianLogFile(
  token: string,
  projectId: number,
  logName: string,
  lines: number
): Promise<OpsGuardianLogReadResultApi> {
  const qs = new URLSearchParams({
    project_id: String(projectId),
    log_name: logName,
    lines: String(lines),
  });
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/logs/read?${qs.toString()}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error(await opsGuardianLogsErrorMessage(response, "Failed to read log file"));
  }
  return (await response.json()) as OpsGuardianLogReadResultApi;
}

export async function clearOpsGuardianLogFile(
  token: string,
  projectId: number,
  logName: string,
  password: string
): Promise<{ message: string }> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/logs/clear`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify({ project_id: projectId, log_name: logName, password }),
  });
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error(await opsGuardianLogsErrorMessage(response, "Failed to clear log file"));
  }
  return (await response.json()) as { message: string };
}
