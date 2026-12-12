import { handleApiResponse } from "../api-utils";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
if (!API_BASE_URL) {
  throw new Error("NEXT_PUBLIC_API_URL environment variable is required");
}

export interface OpsGuardianProjectLogApi {
  id: number;
  log_name: string;
  log_location: string;
  enabled: boolean;
}

export interface OpsGuardianProjectApi {
  id: number;
  name: string;
  url: string;
  is_live: boolean;
  created_at: string;
  logs: OpsGuardianProjectLogApi[];
}

function authJsonHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

async function opsGuardianProjectsErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === "string") return body.detail;
  } catch {
    // ignore
  }
  return fallback;
}

export async function fetchOpsGuardianProjects(token: string): Promise<OpsGuardianProjectApi[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/projects/`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error(await opsGuardianProjectsErrorMessage(response, "Failed to load projects"));
  }
  return (await response.json()) as OpsGuardianProjectApi[];
}

export async function createOpsGuardianProject(
  token: string,
  data: { name: string; url: string; is_live: boolean }
): Promise<OpsGuardianProjectApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/projects/`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error(await opsGuardianProjectsErrorMessage(response, "Failed to add project"));
  }
  return (await response.json()) as OpsGuardianProjectApi;
}

export async function updateOpsGuardianProject(
  token: string,
  projectId: number,
  data: { name: string; url: string; is_live: boolean }
): Promise<OpsGuardianProjectApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/projects/${projectId}`, {
    method: "PUT",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error(await opsGuardianProjectsErrorMessage(response, "Failed to update project"));
  }
  return (await response.json()) as OpsGuardianProjectApi;
}

export async function deleteOpsGuardianProject(token: string, projectId: number): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/projects/${projectId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error(await opsGuardianProjectsErrorMessage(response, "Failed to delete project"));
  }
}

export interface OpsGuardianProjectUrlStatusApi {
  status: "Online" | "Offline";
  response_time_ms: number | null;
}

export async function checkOpsGuardianProjectUrl(
  token: string,
  url: string
): Promise<OpsGuardianProjectUrlStatusApi> {
  const qs = new URLSearchParams({ url });
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/projects/check-url?${qs.toString()}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    return { status: "Offline", response_time_ms: null };
  }
  return (await response.json()) as OpsGuardianProjectUrlStatusApi;
}
