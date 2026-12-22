import { handleApiResponse } from "../api-utils";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
if (!API_BASE_URL) {
  throw new Error("NEXT_PUBLIC_API_URL environment variable is required");
}

export interface IdeaCategoryApi {
  id: string;
  name: string;
}

export interface IdeaApi {
  id: string;
  content: string;
  category_ids: string[];
  created_at: string;
  updated_at: string;
}

export interface IdeaStoreApi {
  categories: IdeaCategoryApi[];
  ideas: IdeaApi[];
}

function authJsonHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

async function ideasErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === "string") return body.detail;
  } catch {
    // ignore
  }
  return fallback;
}

export async function fetchIdeaStore(token: string): Promise<IdeaStoreApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ideas/`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error("Failed to load ideas");
  }
  return (await response.json()) as IdeaStoreApi;
}

export async function postIdeaCategory(token: string, name: string): Promise<IdeaCategoryApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ideas/categories`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify({ name }),
  });
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error(await ideasErrorMessage(response, "Failed to create category"));
  }
  return (await response.json()) as IdeaCategoryApi;
}

export async function patchIdeaCategory(
  token: string,
  clientId: string,
  name: string
): Promise<IdeaCategoryApi> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/ideas/categories/${encodeURIComponent(clientId)}`,
    {
      method: "PATCH",
      headers: authJsonHeaders(token),
      body: JSON.stringify({ name }),
    }
  );
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error(await ideasErrorMessage(response, "Failed to rename category"));
  }
  return (await response.json()) as IdeaCategoryApi;
}

export async function deleteIdeaCategory(token: string, clientId: string): Promise<void> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/ideas/categories/${encodeURIComponent(clientId)}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error(await ideasErrorMessage(response, "Failed to delete category"));
  }
}

export async function postIdea(
  token: string,
  content: string,
  categoryIds: string[]
): Promise<IdeaApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ideas/`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify({ content, category_ids: categoryIds }),
  });
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error(await ideasErrorMessage(response, "Failed to add idea"));
  }
  return (await response.json()) as IdeaApi;
}

export async function patchIdea(
  token: string,
  clientId: string,
  content: string,
  categoryIds: string[]
): Promise<IdeaApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ideas/${encodeURIComponent(clientId)}`, {
    method: "PATCH",
    headers: authJsonHeaders(token),
    body: JSON.stringify({ content, category_ids: categoryIds }),
  });
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error(await ideasErrorMessage(response, "Failed to update idea"));
  }
  return (await response.json()) as IdeaApi;
}

export async function deleteIdea(token: string, clientId: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ideas/${encodeURIComponent(clientId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error(await ideasErrorMessage(response, "Failed to delete idea"));
  }
}

export async function importBookIdeas(
  token: string,
  categoryId: string
): Promise<{ imported_count: number }> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ideas/import-book-ideas`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify({ category_id: categoryId }),
  });
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error(await ideasErrorMessage(response, "Failed to import book ideas"));
  }
  return (await response.json()) as { imported_count: number };
}
