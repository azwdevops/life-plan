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

export interface AzwLyricsLyricsApi {
  id: number;
  title: string;
  verses: string;
  chorus: string;
  has_chorus: boolean;
  labels: AzwLyricsLabelApi[];
  blog_id: number;
  beat_number: string | null;
  is_published: boolean;
  suno_lyrics: string | null;
  suno_styles: string | null;
}

export interface AzwLyricsLyricsInput {
  title: string;
  verses: string;
  chorus: string;
  has_chorus: boolean;
  blog_id: number;
  label_ids: number[];
  beat_number?: string | null;
  is_published: boolean;
  suno_lyrics?: string | null;
  suno_styles?: string | null;
}

export interface AzwLyricsLyricsTitleApi {
  id: number;
  title: string;
  is_published: boolean;
  verses: string;
  chorus: string;
}

export interface AzwLyricsLyricsIdTitleApi {
  id: number;
  title: string;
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

export async function deleteAzwLyricsBlog(token: string, blogId: number, password: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/blogs/${blogId}`, {
    method: "DELETE",
    headers: authJsonHeaders(token),
    body: JSON.stringify({ password }),
  });
  return parseOrThrow(response, "Failed to delete blog");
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

// --- Lyrics ---

export async function fetchAzwLyricsLabelLyrics(token: string, labelId: number): Promise<AzwLyricsLyricsApi[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/labels/${labelId}/lyrics`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to load lyrics");
}

export async function fetchAzwLyrics(token: string, lyricsId: number): Promise<AzwLyricsLyricsApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/lyrics/${lyricsId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to load lyrics");
}

export async function createAzwLyrics(token: string, data: AzwLyricsLyricsInput): Promise<AzwLyricsLyricsApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/lyrics`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to add lyrics");
}

export async function scrapeAzwLyrics(
  token: string,
  data: { url: string; blog_id: number }
): Promise<AzwLyricsLyricsApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/lyrics/scrape`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to scrape lyrics");
}

export async function updateAzwLyrics(
  token: string,
  lyricsId: number,
  data: AzwLyricsLyricsInput
): Promise<AzwLyricsLyricsApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/lyrics/${lyricsId}`, {
    method: "PUT",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to update lyrics");
}

export async function fetchAzwLyricsLabelLyricsTitles(
  token: string,
  labelId: number
): Promise<AzwLyricsLyricsIdTitleApi[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/labels/${labelId}/lyrics-titles`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to load songs");
}

export async function fetchAzwLyricsDrafts(token: string, blogId: number): Promise<AzwLyricsLyricsApi[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/blogs/${blogId}/drafts`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to load drafts");
}

export async function fetchAzwLyricsRecordings(token: string, blogId: number): Promise<AzwLyricsLyricsApi[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/blogs/${blogId}/recordings`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to load recordings");
}

export async function fetchAzwLyricsLyricsTitles(token: string, blogId: number): Promise<AzwLyricsLyricsTitleApi[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/blogs/${blogId}/lyrics-titles`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to load lyrics");
}

export async function searchAzwLyrics(token: string, blogId: number, q: string): Promise<AzwLyricsLyricsApi[]> {
  const params = new URLSearchParams({ blog_id: String(blogId), q });
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/lyrics/search?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to search lyrics");
}

export async function bulkUpdateAzwLyricsPublishStatus(
  token: string,
  data: { lyrics_ids: number[]; is_published: boolean }
): Promise<{ message: string; updated_count: number }> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/lyrics/bulk-publish-status`, {
    method: "PUT",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to update lyrics");
}

export async function bulkAddAzwLyricsLabel(
  token: string,
  data: { lyrics_ids: number[]; label_id: number; beat_number?: string | null }
): Promise<{ message: string; added_count: number }> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/lyrics/bulk-add-label`, {
    method: "PUT",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to add label");
}

// --- Playlists & Videos ---

export interface AzwLyricsPlaylistApi {
  id: number;
  name: string;
  description: string | null;
  blog_id: number;
  videos_count: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface AzwLyricsVideoApi {
  id: number;
  title: string;
  youtube_url: string;
  youtube_id: string | null;
  thumbnail_url: string | null;
  description: string | null;
  blog_id: number;
  playlists: { id: number; name: string }[];
  created_at: string | null;
}

export interface AzwLyricsVideoTimestampApi {
  id: number;
  name: string;
  seconds_list: number[];
}

export async function fetchAzwLyricsPlaylists(token: string, blogId: number): Promise<AzwLyricsPlaylistApi[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/playlists?blog_id=${blogId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to load playlists");
}

export async function createAzwLyricsPlaylist(
  token: string,
  data: { name: string; description?: string | null; blog_id: number }
): Promise<AzwLyricsPlaylistApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/playlists`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to create playlist");
}

export async function updateAzwLyricsPlaylist(
  token: string,
  playlistId: number,
  data: { name?: string; description?: string | null }
): Promise<AzwLyricsPlaylistApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/playlists/${playlistId}`, {
    method: "PUT",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to update playlist");
}

export async function deleteAzwLyricsPlaylist(token: string, playlistId: number): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/playlists/${playlistId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to delete playlist");
}

export async function fetchAzwLyricsPlaylistVideos(token: string, playlistId: number): Promise<AzwLyricsVideoApi[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/playlists/${playlistId}/videos`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to load playlist videos");
}

export async function fetchAzwLyricsVideos(token: string, blogId: number): Promise<AzwLyricsVideoApi[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/videos?blog_id=${blogId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to load videos");
}

export async function createAzwLyricsVideo(
  token: string,
  data: { title: string; youtube_url: string; description?: string | null; blog_id: number; playlist_ids: number[] }
): Promise<AzwLyricsVideoApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/videos`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to add video");
}

export async function updateAzwLyricsVideo(
  token: string,
  videoId: number,
  data: { title?: string; youtube_url?: string; description?: string | null; playlist_ids?: number[] }
): Promise<AzwLyricsVideoApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/videos/${videoId}`, {
    method: "PUT",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to update video");
}

export async function deleteAzwLyricsVideo(token: string, videoId: number): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/videos/${videoId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to delete video");
}

export async function fetchAzwLyricsVideoTimestamps(
  token: string,
  videoId: number,
  blogId: number
): Promise<AzwLyricsVideoTimestampApi[]> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/azw-lyrics/videos/${videoId}/timestamps?blog_id=${blogId}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return parseOrThrow(response, "Failed to load timestamps");
}

export async function createAzwLyricsVideoTimestamp(
  token: string,
  data: { video_id: number; blog_id: number; name: string; seconds_list: number[] }
): Promise<AzwLyricsVideoTimestampApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/video-timestamps`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to create timestamp");
}

export async function updateAzwLyricsVideoTimestamp(
  token: string,
  timestampId: number,
  data: { blog_id: number; name?: string; seconds_list?: number[] }
): Promise<AzwLyricsVideoTimestampApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/video-timestamps/${timestampId}`, {
    method: "PUT",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to update timestamp");
}

export async function deleteAzwLyricsVideoTimestamp(
  token: string,
  timestampId: number,
  blogId: number
): Promise<void> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/azw-lyrics/video-timestamps/${timestampId}?blog_id=${blogId}`,
    { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }
  );
  return parseOrThrow(response, "Failed to delete timestamp");
}

export async function bulkDeleteAzwLyricsVideoTimestamps(token: string, blogId: number, ids: number[]): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/v1/azw-lyrics/video-timestamps/bulk-delete`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify({ blog_id: blogId, ids }),
  });
  return parseOrThrow(response, "Failed to delete timestamps");
}
