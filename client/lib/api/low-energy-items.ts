import { handleApiResponse } from "../api-utils";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
if (!API_BASE_URL) {
  throw new Error("NEXT_PUBLIC_API_URL environment variable is required");
}

export interface LowEnergyItemApi {
  id: string;
  text: string;
  created_at: string;
}

function authJsonHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

async function lowEnergyErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === "string") return body.detail;
  } catch {
    // ignore
  }
  return fallback;
}

export async function fetchLowEnergyItems(token: string): Promise<LowEnergyItemApi[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/low-energy-items/`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error("Failed to load low-energy items");
  }
  const data = (await response.json()) as { items: LowEnergyItemApi[] };
  return data.items;
}

export async function postLowEnergyItem(token: string, text: string): Promise<LowEnergyItemApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/low-energy-items/`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify({ text }),
  });
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error(await lowEnergyErrorMessage(response, "Failed to add item"));
  }
  return (await response.json()) as LowEnergyItemApi;
}

export async function patchLowEnergyItem(
  token: string,
  clientId: string,
  text: string
): Promise<LowEnergyItemApi> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/low-energy-items/${encodeURIComponent(clientId)}`,
    {
      method: "PATCH",
      headers: authJsonHeaders(token),
      body: JSON.stringify({ text }),
    }
  );
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error(await lowEnergyErrorMessage(response, "Failed to update item"));
  }
  return (await response.json()) as LowEnergyItemApi;
}

export async function deleteLowEnergyItem(token: string, clientId: string): Promise<void> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/low-energy-items/${encodeURIComponent(clientId)}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error("Failed to remove item");
  }
}
