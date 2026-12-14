import { handleApiResponse } from "../api-utils";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
if (!API_BASE_URL) {
  throw new Error("NEXT_PUBLIC_API_URL environment variable is required");
}

export interface AzwLyricsBlogApi {
  id: number;
  name: string;
  slug: string;
}

export interface AzwLyricsBlogInput {
  name: string;
  slug: string;
}

export interface AzwLyricsLabelApi {
  id: number;
  name: string;
  slug: string;
  blog_id: number;
}

export interface AzwLyricsActiveBlogApi {
  blog: AzwLyricsBlogApi;
  labels: AzwLyricsLabelApi[];
}

export interface AzwLyricsImportResult {
  blogs: number;
  labels: number;
  lyrics: number;
  videos: number;
  playlists: number;
  video_timestamps: number;
}

function authJsonHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

async function azwLyricsErrorMessage(response: Response, fallback: string): Promise<string> {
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
    throw new Error(await azwLyricsErrorMessage(response, fallback));
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

// --- Blogs ---

export async function fetchAzwLyricsBlogs(token: string): Promise<AzwLyricsBlogApi[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/blogs`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to load blogs");
}

export async function createAzwLyricsBlog(token: string, data: AzwLyricsBlogInput): Promise<AzwLyricsBlogApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/blogs`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to create blog");
}

export async function updateAzwLyricsBlog(
  token: string,
  blogId: number,
  data: AzwLyricsBlogInput
): Promise<AzwLyricsBlogApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/blogs/${blogId}`, {
    method: "PUT",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to update blog");
}

export async function fetchAzwLyricsActiveBlog(token: string, blogSlug: string): Promise<AzwLyricsActiveBlogApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/blogs/${blogSlug}/active`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to load blog");
}

// --- Labels ---

export async function fetchAzwLyricsLabels(token: string, blogId: number): Promise<AzwLyricsLabelApi[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/labels?blog_id=${blogId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to load labels");
}

export async function createAzwLyricsLabel(
  token: string,
  data: { name: string; blog_id: number }
): Promise<AzwLyricsLabelApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/labels`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to create label");
}

export async function updateAzwLyricsLabel(
  token: string,
  labelId: number,
  data: { name: string }
): Promise<AzwLyricsLabelApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/labels/${labelId}`, {
    method: "PUT",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to update label");
}

export async function deleteAzwLyricsLabel(token: string, labelId: number): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/labels/${labelId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to delete label");
}

export async function resetAzwLyricsLabel(
  token: string,
  labelId: number,
  password: string
): Promise<{ message: string; removed_count: number }> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/labels/${labelId}/reset`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify({ password }),
  });
  return parseOrThrow(response, "Failed to reset label");
}

// --- Import (one-time migration from the standalone AZW Lyrics app) ---

export async function importAzwLyricsData(token: string, exportPayload: unknown): Promise<AzwLyricsImportResult> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/import`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(exportPayload),
  });
  return parseOrThrow(response, "Failed to import data");
}
