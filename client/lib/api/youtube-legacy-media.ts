import { handleApiResponse } from "../api-utils";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
if (!API_BASE_URL) {
  throw new Error("NEXT_PUBLIC_API_URL environment variable is required");
}

const BASE = `${API_BASE_URL}/api/v1/youtube-media/legacy-media`;

export interface LegacyMediaCounts {
  videos: number;
  playlists: number;
}

async function request(token: string, path: string, method: "GET" | "POST"): Promise<LegacyMediaCounts> {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    cache: "no-store",
  });
  if (handleApiResponse(response)) throw new Error("Unauthorized");
  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: "Request failed" }));
    throw new Error(typeof err.detail === "string" ? err.detail : "Request failed");
  }
  return response.json();
}

export const getUnassignedLegacyMedia = (token: string) => request(token, "/unassigned", "GET");

export const claimUnassignedLegacyMedia = (token: string) => request(token, "/claim", "POST");
