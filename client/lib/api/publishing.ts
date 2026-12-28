import { handleApiResponse } from "../api-utils";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
if (!API_BASE_URL) {
  throw new Error("NEXT_PUBLIC_API_URL environment variable is required");
}

export interface PublishingPlatform {
  id: number;
  name: string;
  weekly_limit: number | null;
}

export interface PublishingVoice {
  id: number;
  name: string;
}

export interface PublishingPublication {
  platform_id: number;
  published_on: string;
}

export interface PublishingBook {
  id: number;
  title: string;
  audio_voice: string | null;
  publications: PublishingPublication[];
}

async function request<T>(token: string, path: string, method: string, fallback: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/api/v1/publishing${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (handleApiResponse(response)) throw new Error("Unauthorized");
  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: fallback }));
    throw new Error(typeof err.detail === "string" ? err.detail : fallback);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export const getPublishingBooks = (token: string) =>
  request<PublishingBook[]>(token, "/books", "GET", "Failed to fetch books");

export const createPublishingBook = (token: string, data: Pick<PublishingBook, "title" | "audio_voice">) =>
  request<PublishingBook>(token, "/books", "POST", "Failed to add book", data);

export const updatePublishingBook = (token: string, id: number, data: Omit<PublishingBook, "id">) =>
  request<PublishingBook>(token, `/books/${id}`, "PUT", "Failed to save book", data);

export const deletePublishingBook = (token: string, id: number) =>
  request<void>(token, `/books/${id}`, "DELETE", "Failed to delete book");

export const getPublishingPlatforms = (token: string) =>
  request<PublishingPlatform[]>(token, "/platforms", "GET", "Failed to fetch platforms");

export const createPublishingPlatform = (token: string, data: Omit<PublishingPlatform, "id">) =>
  request<PublishingPlatform>(token, "/platforms", "POST", "Failed to add platform", data);

export const updatePublishingPlatform = (token: string, id: number, data: Omit<PublishingPlatform, "id">) =>
  request<PublishingPlatform>(token, `/platforms/${id}`, "PATCH", "Failed to save platform", data);

export const deletePublishingPlatform = (token: string, id: number) =>
  request<void>(token, `/platforms/${id}`, "DELETE", "Failed to remove platform");

export const getPublishingVoices = (token: string) =>
  request<PublishingVoice[]>(token, "/voices", "GET", "Failed to fetch voices");

export const createPublishingVoice = (token: string, name: string) =>
  request<PublishingVoice>(token, "/voices", "POST", "Failed to add voice", { name });
