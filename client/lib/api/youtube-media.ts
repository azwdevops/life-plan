import { handleApiResponse } from "../api-utils";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
if (!API_BASE_URL) {
  throw new Error("NEXT_PUBLIC_API_URL environment variable is required");
}

const BASE = `${API_BASE_URL}/api/v1/youtube-media`;

export interface YoutubePlaylistApi {
  id: number;
  name: string;
  description: string | null;
  videos_count: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface YoutubeVideoApi {
  id: number;
  title: string;
  youtube_url: string;
  youtube_id: string | null;
  thumbnail_url: string | null;
  description: string | null;
  resume_seconds: number;
  playlists: { id: number; name: string }[];
  created_at: string | null;
}

export interface YoutubeVideoTimestampApi {
  id: number;
  name: string;
  seconds_list: number[];
  end_seconds: number | null;
}

function jsonHeaders(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

async function parseOrThrow<T>(response: Response, fallback: string): Promise<T> {
  if (handleApiResponse(response)) throw new Error("Unauthorized");
  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: fallback }));
    throw new Error(typeof err.detail === "string" ? err.detail : fallback);
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}

export async function fetchYoutubePlaylists(token: string): Promise<YoutubePlaylistApi[]> {
  const response = await fetch(`${BASE}/playlists`, { headers: jsonHeaders(token), cache: "no-store" });
  return parseOrThrow(response, "Failed to load playlists");
}

export async function createYoutubePlaylist(
  token: string,
  data: { name: string; description?: string | null }
): Promise<YoutubePlaylistApi> {
  const response = await fetch(`${BASE}/playlists`, {
    method: "POST",
    headers: jsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to create playlist");
}

export async function updateYoutubePlaylist(
  token: string,
  playlistId: number,
  data: { name?: string; description?: string | null }
): Promise<YoutubePlaylistApi> {
  const response = await fetch(`${BASE}/playlists/${playlistId}`, {
    method: "PUT",
    headers: jsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to update playlist");
}

export async function deleteYoutubePlaylist(token: string, playlistId: number): Promise<void> {
  const response = await fetch(`${BASE}/playlists/${playlistId}`, {
    method: "DELETE",
    headers: jsonHeaders(token),
  });
  return parseOrThrow(response, "Failed to delete playlist");
}

export async function fetchYoutubePlaylistVideos(token: string, playlistId: number): Promise<YoutubeVideoApi[]> {
  const response = await fetch(`${BASE}/playlists/${playlistId}/videos`, {
    headers: jsonHeaders(token),
    cache: "no-store",
  });
  return parseOrThrow(response, "Failed to load playlist videos");
}

export async function fetchYoutubeVideo(token: string, id: number): Promise<YoutubeVideoApi> {
  const response = await fetch(`${BASE}/videos/${id}`, { headers: jsonHeaders(token), cache: "no-store" });
  return parseOrThrow(response, "Failed to load video");
}

export async function saveYoutubeVideoPosition(token: string, id: number, seconds: number): Promise<void> {
  const response = await fetch(`${BASE}/videos/${id}/position`, {
    method: "PUT",
    headers: jsonHeaders(token),
    body: JSON.stringify({ seconds: Math.max(0, Math.floor(seconds)) }),
  });
  return parseOrThrow(response, "Failed to save position");
}

export async function fetchYoutubeVideos(token: string): Promise<YoutubeVideoApi[]> {
  const response = await fetch(`${BASE}/videos`, { headers: jsonHeaders(token), cache: "no-store" });
  return parseOrThrow(response, "Failed to load videos");
}

export async function createYoutubeVideo(
  token: string,
  data: { title: string; youtube_url: string; description?: string | null; playlist_ids: number[] }
): Promise<YoutubeVideoApi> {
  const response = await fetch(`${BASE}/videos`, {
    method: "POST",
    headers: jsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to add video");
}

export async function updateYoutubeVideo(
  token: string,
  videoId: number,
  data: { title?: string; youtube_url?: string; description?: string | null; playlist_ids?: number[] }
): Promise<YoutubeVideoApi> {
  const response = await fetch(`${BASE}/videos/${videoId}`, {
    method: "PUT",
    headers: jsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to update video");
}

export async function deleteYoutubeVideo(token: string, videoId: number): Promise<void> {
  const response = await fetch(`${BASE}/videos/${videoId}`, {
    method: "DELETE",
    headers: jsonHeaders(token),
  });
  return parseOrThrow(response, "Failed to delete video");
}

export async function fetchYoutubeVideoTimestamps(
  token: string,
  videoId: number
): Promise<YoutubeVideoTimestampApi[]> {
  const response = await fetch(`${BASE}/videos/${videoId}/timestamps`, {
    headers: jsonHeaders(token),
    cache: "no-store",
  });
  return parseOrThrow(response, "Failed to load timestamps");
}

export async function createYoutubeVideoTimestamp(
  token: string,
  data: { video_id: number; name: string; seconds_list: number[]; end_seconds?: number | null }
): Promise<YoutubeVideoTimestampApi> {
  const response = await fetch(`${BASE}/video-timestamps`, {
    method: "POST",
    headers: jsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to create timestamp");
}

export async function updateYoutubeVideoTimestamp(
  token: string,
  timestampId: number,
  data: { name?: string; seconds_list?: number[]; end_seconds?: number | null }
): Promise<YoutubeVideoTimestampApi> {
  const response = await fetch(`${BASE}/video-timestamps/${timestampId}`, {
    method: "PUT",
    headers: jsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to update timestamp");
}

export async function deleteYoutubeVideoTimestamp(token: string, timestampId: number): Promise<void> {
  const response = await fetch(`${BASE}/video-timestamps/${timestampId}`, {
    method: "DELETE",
    headers: jsonHeaders(token),
  });
  return parseOrThrow(response, "Failed to delete timestamp");
}

export async function bulkDeleteYoutubeVideoTimestamps(token: string, ids: number[]): Promise<void> {
  const response = await fetch(`${BASE}/video-timestamps/bulk-delete`, {
    method: "POST",
    headers: jsonHeaders(token),
    body: JSON.stringify({ ids }),
  });
  return parseOrThrow(response, "Failed to delete timestamps");
}
