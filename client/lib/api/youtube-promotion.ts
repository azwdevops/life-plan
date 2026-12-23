import { handleApiResponse } from "../api-utils";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
if (!API_BASE_URL) {
  throw new Error("NEXT_PUBLIC_API_URL environment variable is required");
}

const BASE = `${API_BASE_URL}/api/v1/youtube-promotion`;

export interface PromotionVideo {
  id: number;
  youtube_video_id: string;
  title: string;
  thumbnail_url: string | null;
  published_at: string | null;
  url: string;
  view_count: number | null;
  views_last_28_days: number | null;
  stats_synced_at: string | null;
  promotes_count: number;
  promoted_in_count: number;
}

export interface PromotionVideoBrief {
  id: number;
  youtube_video_id: string;
  title: string;
  channel_id: number | null;
  channel_title: string | null;
}

export interface PromotionVideoSync {
  added: number;
  updated: number;
  total: number;
  last_28_days_available: boolean;
}

export interface PromotionType {
  id: number;
  name: string;
  usage_count: number;
}

export interface PromotionTarget {
  kind: "video" | "channel" | "external_channel";
  id: number;
  youtube_id: string;
  title: string;
  thumbnail_url: string | null;
  subtitle: string | null;
  url: string;
}

export interface Promotion {
  id: number;
  type_id: number;
  type_name: string;
  target: PromotionTarget;
}

export interface PromotedIn {
  id: number;
  type_id: number;
  type_name: string;
  source_video: {
    id: number;
    youtube_video_id: string;
    title: string;
    thumbnail_url: string | null;
    channel_title: string | null;
    url: string;
  };
}

export interface VideoPromotions {
  promotes: Promotion[];
  promoted_in: PromotedIn[];
}

export interface PromotionCreateInput {
  source_video_id: number;
  type_id: number;
  target_video_id?: number;
  target_channel_id?: number;
  target_url?: string;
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

export async function getPromotionChannelVideos(
  token: string,
  channelId: number
): Promise<PromotionVideo[]> {
  const response = await fetch(`${BASE}/channels/${channelId}/videos`, {
    headers: headers(token),
  });
  await throwOnError(response, "Failed to fetch videos");
  return response.json();
}

export async function syncPromotionChannelVideos(
  token: string,
  channelId: number
): Promise<PromotionVideoSync> {
  const response = await fetch(`${BASE}/channels/${channelId}/videos/sync`, {
    method: "POST",
    headers: headers(token),
  });
  await throwOnError(response, "Failed to sync videos");
  return response.json();
}

export async function getPromotionAllVideos(token: string): Promise<PromotionVideoBrief[]> {
  const response = await fetch(`${BASE}/videos`, { headers: headers(token) });
  await throwOnError(response, "Failed to fetch videos");
  return response.json();
}

export async function getVideoPromotions(
  token: string,
  videoId: number
): Promise<VideoPromotions> {
  const response = await fetch(`${BASE}/videos/${videoId}/promotions`, {
    headers: headers(token),
  });
  await throwOnError(response, "Failed to fetch promotions");
  return response.json();
}

export async function getChannelPromotedIn(
  token: string,
  channelId: number
): Promise<PromotedIn[]> {
  const response = await fetch(`${BASE}/channels/${channelId}/promoted-in`, {
    headers: headers(token),
  });
  await throwOnError(response, "Failed to fetch channel promotions");
  return response.json();
}

export async function createPromotion(
  token: string,
  data: PromotionCreateInput
): Promise<Promotion> {
  const response = await fetch(`${BASE}/promotions`, {
    method: "POST",
    headers: headers(token),
    body: JSON.stringify(data),
  });
  await throwOnError(response, "Failed to add promotion");
  return response.json();
}

export async function deletePromotion(token: string, promotionId: number): Promise<void> {
  const response = await fetch(`${BASE}/promotions/${promotionId}`, {
    method: "DELETE",
    headers: headers(token),
  });
  await throwOnError(response, "Failed to delete promotion");
}

export async function getPromotionTypes(token: string): Promise<PromotionType[]> {
  const response = await fetch(`${BASE}/promotion-types`, { headers: headers(token) });
  await throwOnError(response, "Failed to fetch promotion types");
  return response.json();
}

export async function createPromotionType(token: string, name: string): Promise<PromotionType> {
  const response = await fetch(`${BASE}/promotion-types`, {
    method: "POST",
    headers: headers(token),
    body: JSON.stringify({ name }),
  });
  await throwOnError(response, "Failed to add type");
  return response.json();
}

export async function updatePromotionType(
  token: string,
  typeId: number,
  name: string
): Promise<PromotionType> {
  const response = await fetch(`${BASE}/promotion-types/${typeId}`, {
    method: "PATCH",
    headers: headers(token),
    body: JSON.stringify({ name }),
  });
  await throwOnError(response, "Failed to rename type");
  return response.json();
}

export async function deletePromotionType(token: string, typeId: number): Promise<void> {
  const response = await fetch(`${BASE}/promotion-types/${typeId}`, {
    method: "DELETE",
    headers: headers(token),
  });
  await throwOnError(response, "Failed to delete type");
}
