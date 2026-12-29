import { handleApiResponse } from "../api-utils";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
if (!API_BASE_URL) {
  throw new Error("NEXT_PUBLIC_API_URL environment variable is required");
}

export interface YoutubeChannelStat {
  id: number;
  subscriber_count: number;
  view_count: number;
  video_count: number;
  watch_time_hours: number | null;
  month_to_date_views: number | null;
  synced_at: string;
}

export interface YoutubeChannel {
  id: number;
  account_id: number;
  youtube_channel_id: string;
  title: string;
  display_name: string | null;
  thumbnail_url: string | null;
  is_monetized: boolean;
  estimated_rpm: number | null;
  is_paused: boolean;
  include_in_earnings: boolean;
  studio_url: string;
  latest_stat: YoutubeChannelStat | null;
  created_at: string;
  updated_at: string | null;
}

export function youtubeChannelName(channel: Pick<YoutubeChannel, "title" | "display_name">): string {
  return channel.display_name?.trim() || channel.title;
}

export interface YoutubeAccount {
  id: number;
  google_email: string;
  group_label: string | null;
  channels: YoutubeChannel[];
  created_at: string;
}

export interface YoutubeChannelUpdate {
  is_monetized?: boolean;
  estimated_rpm?: number | null;
  is_paused?: boolean;
  include_in_earnings?: boolean;
  display_name?: string | null;
}

export interface YoutubeAccountUpdate {
  group_label?: string | null;
}

export type YoutubeDayOfWeek =
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday"
  | "sunday";

export interface YoutubePostingTime {
  id: number;
  channel_id: number;
  day_of_week: YoutubeDayOfWeek;
  start_time: string | null;
  end_time: string | null;
  is_upload_day: boolean;
  updated_at: string | null;
}

export interface YoutubePostingTimePatch {
  start_time?: string;
  end_time?: string;
  is_upload_day?: boolean;
}

export interface YoutubeUploadLog {
  id: number;
  channel_id: number;
  upload_date: string;
  videos_uploaded_count: number;
  updated_at: string | null;
}

function authHeaders(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

async function throwOnError(response: Response, fallback: string): Promise<void> {
  if (handleApiResponse(response)) throw new Error("Unauthorized");
  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: fallback }));
    throw new Error(err.detail || fallback);
  }
}

export async function getYoutubeOAuthUrl(token: string): Promise<string> {
  const response = await fetch(`${API_BASE_URL}/api/v1/youtube/oauth/authorize`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  await throwOnError(response, "Failed to start Google connection");
  const data = await response.json();
  return data.url;
}

export async function getYoutubeAccounts(token: string): Promise<YoutubeAccount[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/youtube/accounts`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  await throwOnError(response, "Failed to fetch connected accounts");
  return response.json();
}

export async function updateYoutubeAccount(
  token: string,
  accountId: number,
  data: YoutubeAccountUpdate
): Promise<YoutubeAccount> {
  const response = await fetch(`${API_BASE_URL}/api/v1/youtube/accounts/${accountId}`, {
    method: "PATCH",
    headers: authHeaders(token),
    body: JSON.stringify(data),
  });
  await throwOnError(response, "Failed to update account");
  return response.json();
}

export async function disconnectYoutubeAccount(token: string, accountId: number): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/v1/youtube/accounts/${accountId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  await throwOnError(response, "Failed to disconnect account");
}

export async function syncYoutubeChannel(token: string, channelId: number): Promise<YoutubeChannel> {
  const response = await fetch(`${API_BASE_URL}/api/v1/youtube/channels/${channelId}/sync`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  await throwOnError(response, "Failed to sync channel");
  return response.json();
}

export async function getYoutubeChannelStats(token: string, channelId: number): Promise<YoutubeChannelStat[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/youtube/channels/${channelId}/stats`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  await throwOnError(response, "Failed to fetch channel history");
  return response.json();
}

export async function updateYoutubeChannel(
  token: string,
  channelId: number,
  data: YoutubeChannelUpdate
): Promise<YoutubeChannel> {
  const response = await fetch(`${API_BASE_URL}/api/v1/youtube/channels/${channelId}`, {
    method: "PATCH",
    headers: authHeaders(token),
    body: JSON.stringify(data),
  });
  await throwOnError(response, "Failed to update channel");
  return response.json();
}

// Returns every day's rows for every channel in one call - small (at most 7
// rows per channel) and needed in full for the upload-day toggle grid
// regardless of which single day is currently selected in the UI.
export async function getYoutubePostingTimes(token: string): Promise<YoutubePostingTime[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/youtube/posting-times`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  await throwOnError(response, "Failed to fetch posting times");
  return response.json();
}

export async function upsertYoutubePostingTime(
  token: string,
  channelId: number,
  day: YoutubeDayOfWeek,
  patch: YoutubePostingTimePatch
): Promise<YoutubePostingTime> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/youtube/channels/${channelId}/posting-times/${day}`,
    {
      method: "PUT",
      headers: authHeaders(token),
      body: JSON.stringify(patch),
    }
  );
  await throwOnError(response, "Failed to save posting time");
  return response.json();
}

export async function getYoutubeUploadLogs(token: string, date: string): Promise<YoutubeUploadLog[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/youtube/upload-logs?upload_date=${date}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  await throwOnError(response, "Failed to fetch upload logs");
  return response.json();
}

export async function upsertYoutubeUploadLog(
  token: string,
  channelId: number,
  date: string,
  videosUploadedCount: number
): Promise<YoutubeUploadLog> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/youtube/channels/${channelId}/upload-logs/${date}`,
    {
      method: "PUT",
      headers: authHeaders(token),
      body: JSON.stringify({ videos_uploaded_count: videosUploadedCount }),
    }
  );
  await throwOnError(response, "Failed to save upload count");
  return response.json();
}

export interface YoutubeTipChannel {
  id: number;
  name: string;
}

export interface YoutubeChannelTip {
  id: number;
  text: string;
  applies_to_all: boolean;
  channel_ids: number[];
}

export interface YoutubeChannelTipList {
  channels: YoutubeTipChannel[];
  tips: YoutubeChannelTip[];
}

export type YoutubeChannelTipWrite = Omit<YoutubeChannelTip, "id">;

async function youtubeTipRequest(
  token: string,
  path: string,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  body?: YoutubeChannelTipWrite
): Promise<Response> {
  const response = await fetch(`${API_BASE_URL}/api/v1/youtube/tips${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { detail?: unknown } | null;
    throw new Error(typeof data?.detail === "string" ? data.detail : "Request failed");
  }
  return response;
}

export async function getYoutubeChannelTips(token: string): Promise<YoutubeChannelTipList> {
  const response = await youtubeTipRequest(token, "", "GET");
  return (await response.json()) as YoutubeChannelTipList;
}

export async function saveYoutubeChannelTip(
  token: string,
  tipId: number | null,
  body: YoutubeChannelTipWrite
): Promise<void> {
  if (tipId === null) await youtubeTipRequest(token, "", "POST", body);
  else await youtubeTipRequest(token, `/${tipId}`, "PATCH", body);
}

export async function deleteYoutubeChannelTip(token: string, tipId: number): Promise<void> {
  await youtubeTipRequest(token, `/${tipId}`, "DELETE");
}
