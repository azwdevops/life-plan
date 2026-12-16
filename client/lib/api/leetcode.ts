import { handleApiResponse } from "../api-utils";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
if (!API_BASE_URL) {
  throw new Error("NEXT_PUBLIC_API_URL environment variable is required");
}

export type LeetCodeDifficulty = "easy" | "medium" | "hard";

export interface LeetCodeAlgorithmApi {
  id: number;
  name: string;
}

export interface LeetCodeQuestionApi {
  id: number;
  name: string;
  url: string;
  difficulty: LeetCodeDifficulty;
  is_reviewed: boolean;
  reviewed_at: string | null;
  is_highlighted: boolean;
  algorithms: LeetCodeAlgorithmApi[];
}

export interface LeetCodeQuestionInput {
  name: string;
  url: string;
  difficulty: LeetCodeDifficulty;
  algorithm_ids: number[];
}

function authJsonHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

async function leetcodeErrorMessage(response: Response, fallback: string): Promise<string> {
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
    throw new Error(await leetcodeErrorMessage(response, fallback));
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export async function fetchLeetCodeQuestions(token: string): Promise<LeetCodeQuestionApi[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/leetcode/`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to load LeetCode questions");
}

export async function createLeetCodeQuestion(
  token: string,
  data: LeetCodeQuestionInput
): Promise<LeetCodeQuestionApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/leetcode/`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to add question");
}

export async function updateLeetCodeQuestion(
  token: string,
  questionId: number,
  data: LeetCodeQuestionInput & { is_reviewed: boolean; is_highlighted: boolean }
): Promise<LeetCodeQuestionApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/leetcode/${questionId}`, {
    method: "PUT",
    headers: authJsonHeaders(token),
    body: JSON.stringify(data),
  });
  return parseOrThrow(response, "Failed to update question");
}

export async function deleteLeetCodeQuestion(token: string, questionId: number): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/v1/leetcode/${questionId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to delete question");
}

export async function fetchLeetCodeAlgorithms(token: string): Promise<LeetCodeAlgorithmApi[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/leetcode/algorithms`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to load algorithms");
}

export async function createLeetCodeAlgorithm(token: string, name: string): Promise<LeetCodeAlgorithmApi> {
  const response = await fetch(`${API_BASE_URL}/api/v1/leetcode/algorithms`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify({ name }),
  });
  return parseOrThrow(response, "Failed to add algorithm");
}

export async function deleteLeetCodeAlgorithm(token: string, algorithmId: number): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/v1/leetcode/algorithms/${algorithmId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseOrThrow(response, "Failed to delete algorithm");
}
