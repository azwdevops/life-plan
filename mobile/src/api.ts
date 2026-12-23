export interface CurrentUser {
  id: number;
  email: string;
}

export interface IdeaCategory {
  id: string;
  name: string;
}

export interface Idea {
  id: string;
  content: string;
  category_ids: string[];
  created_at: string;
  updated_at: string;
}

export interface IdeaStore {
  categories: IdeaCategory[];
  ideas: Idea[];
}

// React Native's fetch only ever surfaces a generic "Network request failed"
// to JS for anything below the HTTP layer (DNS, refused connection, TLS,
// cleartext blocked, timeout, ...) - the real reason never reaches these
// logs on its own. This wraps every call so the attempted URL (easiest way
// to catch a stale/wrong backendUrl) ends up in both the console (visible in
// the Metro terminal / `adb logcat *:S ReactNativeJS:V`) and the error
// message itself, so it shows up even in an on-screen alert.
async function apiFetch(url: string, options?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, options);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error(`[api] ${options?.method ?? 'GET'} ${url} failed: ${message}`);
    throw new Error(`${message} (requested ${url})`);
  }
}

async function throwOnError(response: Response, fallback: string): Promise<void> {
  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: fallback }));
    throw new Error(err.detail || fallback);
  }
}

function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

export async function login(backendUrl: string, email: string, password: string): Promise<string> {
  const response = await apiFetch(`${backendUrl}/api/v1/auth/login-json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  await throwOnError(response, 'Login failed');
  const data = await response.json();
  return data.access_token as string;
}

export async function getCurrentUser(backendUrl: string, token: string): Promise<CurrentUser> {
  const response = await apiFetch(`${backendUrl}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  await throwOnError(response, 'Failed to load profile');
  return response.json();
}

export async function getIdeaStore(backendUrl: string, token: string): Promise<IdeaStore> {
  const response = await apiFetch(`${backendUrl}/api/v1/ideas/`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  await throwOnError(response, 'Failed to fetch ideas');
  return response.json();
}

export async function createIdeaCategory(
  backendUrl: string,
  token: string,
  name: string,
  clientId?: string
): Promise<IdeaCategory> {
  const response = await apiFetch(`${backendUrl}/api/v1/ideas/categories`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(clientId ? { name, client_id: clientId } : { name }),
  });
  await throwOnError(response, 'Failed to create category');
  return response.json();
}

export async function deleteIdeaCategory(backendUrl: string, token: string, id: string): Promise<void> {
  const response = await apiFetch(`${backendUrl}/api/v1/ideas/categories/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  await throwOnError(response, 'Failed to delete category');
}

export async function createIdea(
  backendUrl: string,
  token: string,
  content: string,
  categoryIds: string[],
  clientId?: string
): Promise<Idea> {
  const response = await apiFetch(`${backendUrl}/api/v1/ideas/`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(
      clientId
        ? { content, category_ids: categoryIds, client_id: clientId }
        : { content, category_ids: categoryIds }
    ),
  });
  await throwOnError(response, 'Failed to save idea');
  return response.json();
}

export async function deleteIdea(backendUrl: string, token: string, id: string): Promise<void> {
  const response = await apiFetch(`${backendUrl}/api/v1/ideas/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  await throwOnError(response, 'Failed to delete idea');
}
