import { handleApiResponse } from "../api-utils";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
if (!API_BASE_URL) {
  throw new Error("NEXT_PUBLIC_API_URL environment variable is required");
}

export type IssuePriority = "low" | "medium" | "high";

export interface OpsGuardianIssueCategoryApi {
  id: number;
  name: string;
  column_number: number;
}

export interface OpsGuardianIssueProjectApi {
  id: number;
  name: string;
}

export interface OpsGuardianIssueUserApi {
  id: number;
  first_name: string;
}

export interface OpsGuardianIssueCommentApi {
  id: number;
  text: string;
  created_at: string;
  author: OpsGuardianIssueUserApi | null;
}

export interface OpsGuardianIssueApi {
  id: number;
  title: string;
  description: string | null;
  priority: IssuePriority;
  position: number;
  created_at: string;
  updated_at: string;
  project: OpsGuardianIssueProjectApi;
  category: OpsGuardianIssueCategoryApi | null;
  assignee: OpsGuardianIssueUserApi | null;
  comment_count: number;
}

export interface OpsGuardianIssueInput {
  title: string;
  description?: string | null;
  priority: IssuePriority;
  project_id: number;
  category_id?: number | null;
  assignee_user_id?: number | null;
}

function authJsonHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

async function opsGuardianIssuesErrorMessage(response: Response, fallback: string): Promise<string> {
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
    throw new Error(await opsGuardianIssuesErrorMessage(response, fallback));
  }
  return (await response.json()) as T;
}

// --- Categories ---

export async function fetchIssueCategories(token: string): Promise<OpsGuardianIssueCategoryApi[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/issues/categories`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to load issue categories");
}

export async function createIssueCategory(
  token: string,
  data: { name: string; column_number: number }
): Promise<OpsGuardianIssueCategoryApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/issues/categories`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to create category");
}

export async function updateIssueCategory(
  token: string,
  categoryId: number,
  data: { name: string; column_number: number }
): Promise<OpsGuardianIssueCategoryApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/issues/categories/${categoryId}`, {
    method: "PUT",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to update category");
}

export async function deleteIssueCategory(token: string, categoryId: number): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/issues/categories/${categoryId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error(await opsGuardianIssuesErrorMessage(response, "Failed to delete category"));
  }
}

// --- Issues ---

export async function fetchIssues(token: string, projectId?: number): Promise<OpsGuardianIssueApi[]> {
  const qs = projectId != null ? `?${new URLSearchParams({ project_id: String(projectId) }).toString()}` : "";
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/issues/${qs}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to load issues");
}

export async function createIssue(token: string, data: OpsGuardianIssueInput): Promise<OpsGuardianIssueApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/issues/`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to create issue");
}

export async function updateIssue(
  token: string,
  issueId: number,
  data: OpsGuardianIssueInput
): Promise<OpsGuardianIssueApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/issues/${issueId}`, {
    method: "PUT",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to update issue");
}

export async function reorderIssues(
  token: string,
  categoryId: number | null,
  issueIds: number[]
): Promise<OpsGuardianIssueApi[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/issues/reorder`, {
    method: "PATCH",
    headers: authJsonHeaders(token),
    body: JSON.stringify({ category_id: categoryId, issue_ids: issueIds }),
  });
  return parseOrThrow(response, "Failed to reorder issues");
}

export async function deleteIssue(token: string, issueId: number): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/issues/${issueId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error(await opsGuardianIssuesErrorMessage(response, "Failed to delete issue"));
  }
}

// --- Comments ---

export async function fetchIssueComments(token: string, issueId: number): Promise<OpsGuardianIssueCommentApi[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/issues/${issueId}/comments`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to load comments");
}

export async function addIssueComment(
  token: string,
  issueId: number,
  text: string
): Promise<OpsGuardianIssueCommentApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/issues/${issueId}/comments`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify({ text }),
  });
  return parseOrThrow(response, "Failed to add comment");
}
