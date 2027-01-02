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
  watched_percent: number | null;
  playlists: { id: number; name: string }[];
  created_at: string;
}

export interface YoutubeWatchVideoInput {
  name: string;
  url: string;
  playlist_ids?: number[];
}

export interface YoutubeWatchPlaylist {
  id: number;
  name: string;
  description: string | null;
  videos_count: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface YoutubeWatchTimestamp {
  id: number;
  name: string;
  seconds_list: number[];
  end_seconds: number | null;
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

export function toWatchedPercent(seconds: number, duration: number): number | undefined {
  if (!(duration > 0)) return undefined;
  return Math.min(100, Math.max(0, Math.round((seconds / duration) * 100)));
}

export async function saveYoutubeWatchPosition(
  token: string,
  id: number,
  seconds: number,
  watchedPercent?: number
): Promise<void> {
  const response = await fetch(`${BASE}/${id}/position`, {
    method: "PUT",
    headers: headers(token),
    body: JSON.stringify({ seconds: Math.max(0, Math.floor(seconds)), watched_percent: watchedPercent }),
  });
  await throwOnError(response, "Failed to save position");
}

export async function getYoutubeWatchPlaylists(token: string): Promise<YoutubeWatchPlaylist[]> {
  const response = await fetch(`${BASE}/playlists`, { headers: headers(token), cache: "no-store" });
  await throwOnError(response, "Failed to fetch playlists");
  return response.json();
}

export interface YoutubeWatchPlaylistInput {
  name: string;
  description?: string | null;
}

export async function createYoutubeWatchPlaylist(
  token: string,
  data: YoutubeWatchPlaylistInput
): Promise<YoutubeWatchPlaylist> {
  const response = await fetch(`${BASE}/playlists`, {
    method: "POST",
    headers: headers(token),
    body: JSON.stringify(data),
  });
  await throwOnError(response, "Failed to create playlist");
  return response.json();
}

export async function updateYoutubeWatchPlaylist(
  token: string,
  id: number,
  data: YoutubeWatchPlaylistInput
): Promise<YoutubeWatchPlaylist> {
  const response = await fetch(`${BASE}/playlists/${id}`, {
    method: "PUT",
    headers: headers(token),
    body: JSON.stringify(data),
  });
  await throwOnError(response, "Failed to update playlist");
  return response.json();
}

export async function deleteYoutubeWatchPlaylist(token: string, id: number): Promise<void> {
  const response = await fetch(`${BASE}/playlists/${id}`, { method: "DELETE", headers: headers(token) });
  await throwOnError(response, "Failed to delete playlist");
}

export async function getYoutubeWatchTimestamps(token: string, id: number): Promise<YoutubeWatchTimestamp[]> {
  const response = await fetch(`${BASE}/${id}/timestamps`, { headers: headers(token), cache: "no-store" });
  await throwOnError(response, "Failed to load timestamps");
  return response.json();
}

export async function createYoutubeWatchTimestamp(
  token: string,
  data: { video_id: number; name: string; seconds_list: number[]; end_seconds?: number | null }
): Promise<YoutubeWatchTimestamp> {
  const response = await fetch(`${BASE}/timestamps`, {
    method: "POST",
    headers: headers(token),
    body: JSON.stringify(data),
  });
  await throwOnError(response, "Failed to create timestamp");
  return response.json();
}

export async function updateYoutubeWatchTimestamp(
  token: string,
  id: number,
  data: { name?: string; seconds_list?: number[]; end_seconds?: number | null }
): Promise<YoutubeWatchTimestamp> {
  const response = await fetch(`${BASE}/timestamps/${id}`, {
    method: "PUT",
    headers: headers(token),
    body: JSON.stringify(data),
  });
  await throwOnError(response, "Failed to update timestamp");
  return response.json();
}

export async function deleteYoutubeWatchTimestamp(token: string, id: number): Promise<void> {
  const response = await fetch(`${BASE}/timestamps/${id}`, { method: "DELETE", headers: headers(token) });
  await throwOnError(response, "Failed to delete timestamp");
}

export async function bulkDeleteYoutubeWatchTimestamps(token: string, ids: number[]): Promise<void> {
  const response = await fetch(`${BASE}/timestamps/bulk-delete`, {
    method: "POST",
    headers: headers(token),
    body: JSON.stringify({ ids }),
  });
  await throwOnError(response, "Failed to delete timestamps");
}

export interface YoutubeQueueTimestamp extends YoutubeWatchTimestamp {
  video_id: number;
}

export async function getYoutubeQueueTimestamps(token: string, videoIds: number[]): Promise<YoutubeQueueTimestamp[]> {
  const response = await fetch(`${BASE}/timestamps/queue`, {
    method: "POST",
    headers: headers(token),
    body: JSON.stringify({ video_ids: videoIds }),
  });
  await throwOnError(response, "Failed to load timestamps");
  return response.json();
}

export interface YoutubeBulkPlaylistInput {
  video_ids: number[];
  add_playlist_ids: number[];
  remove_playlist_ids: number[];
}

export async function bulkUpdateYoutubeWatchPlaylists(token: string, data: YoutubeBulkPlaylistInput): Promise<void> {
  const response = await fetch(`${BASE}/bulk-playlists`, {
    method: "POST",
    headers: headers(token),
    body: JSON.stringify(data),
  });
  await throwOnError(response, "Failed to update playlists");
}
