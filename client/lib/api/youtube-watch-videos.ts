import { handleApiResponse } from "../api-utils";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
if (!API_BASE_URL) {
  throw new Error("NEXT_PUBLIC_API_URL environment variable is required");
}

const BASE = `${API_BASE_URL}/api/v1/youtube-watch-videos`;

export interface YoutubeWatchVideo {
  id: number;
  name: string;
  url: string;
  youtube_video_id: string;
  resume_seconds: number;
  created_at: string;
}

export interface YoutubeWatchVideoInput {
  name: string;
  url: string;
}

function headers(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

async function throwOnError(response: Response, fallback: string): Promise<void> {
  if (handleApiResponse(response)) throw new Error("Unauthorized");
  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: fallback }));
    throw new Error(typeof err.detail === "string" ? err.detail : fallback);
  }
}

export async function getYoutubeWatchVideos(token: string): Promise<YoutubeWatchVideo[]> {
  const response = await fetch(BASE, { headers: headers(token), cache: "no-store" });
  await throwOnError(response, "Failed to fetch videos");
  return response.json();
}

export async function getYoutubeWatchVideo(token: string, id: number): Promise<YoutubeWatchVideo> {
  const response = await fetch(`${BASE}/${id}`, { headers: headers(token), cache: "no-store" });
  await throwOnError(response, "Failed to fetch video");
  return response.json();
}

export async function createYoutubeWatchVideo(
  token: string,
  data: YoutubeWatchVideoInput
): Promise<YoutubeWatchVideo> {
  const response = await fetch(BASE, {
    method: "POST",
    headers: headers(token),
    body: JSON.stringify(data),
  });
  await throwOnError(response, "Failed to add video");
  return response.json();
}

export async function updateYoutubeWatchVideo(
  token: string,
  id: number,
  data: YoutubeWatchVideoInput
): Promise<YoutubeWatchVideo> {
  const response = await fetch(`${BASE}/${id}`, {
    method: "PUT",
    headers: headers(token),
    body: JSON.stringify(data),
  });
  await throwOnError(response, "Failed to update video");
  return response.json();
}

export async function deleteYoutubeWatchVideo(token: string, id: number): Promise<void> {
  const response = await fetch(`${BASE}/${id}`, { method: "DELETE", headers: headers(token) });
  await throwOnError(response, "Failed to delete video");
}

export async function saveYoutubeWatchPosition(
  token: string,
  id: number,
  seconds: number
): Promise<void> {
  const response = await fetch(`${BASE}/${id}/position`, {
    method: "PUT",
    headers: headers(token),
    body: JSON.stringify({ seconds: Math.max(0, Math.floor(seconds)) }),
  });
  await throwOnError(response, "Failed to save position");
}
