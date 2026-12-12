import { handleApiResponse } from "../api-utils";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
if (!API_BASE_URL) {
  throw new Error("NEXT_PUBLIC_API_URL environment variable is required");
}

export interface DiskSpaceApi {
  total_size: string;
  used_space: string;
  free_space: string;
  used_percentage: number;
  free_percentage: number;
  mount_point: string;
  filesystem: string;
}

export interface DetailedDiskEntryApi {
  filesystem: string;
  total_size: string;
  used_space: string;
  available_space: string;
  used_percentage: number;
  free_percentage: number;
  mount_point: string;
}

export interface MemoryUsageApi {
  total: string;
  used: string;
  free: string;
  used_percentage: number;
  free_percentage: number;
}

export interface SystemInfoApi {
  platform: string;
  arch: string;
  hostname: string;
  uptime_seconds: number;
  uptime_formatted: string;
  cpu_count: number;
  load_average: number[];
  python_version: string;
  process_uptime_seconds: number;
  process_uptime_formatted: string;
  memory: MemoryUsageApi;
}

export interface MetricPointApi {
  timestamp: string;
  cpu_percent: number;
  memory_used_percent: number;
  network_rx_kbps: number;
  network_tx_kbps: number;
}

export interface MetricsHistoryApi {
  points: MetricPointApi[];
  message: string | null;
}

async function systemMonitorErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === "string") return body.detail;
  } catch {
    // ignore
  }
  return fallback;
}

async function getJson<T>(token: string, path: string, fallback: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/api/v1/ops-guardian/system-monitor${path}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (handleApiResponse(response)) {
    throw new Error("Unauthorized");
  }
  if (!response.ok) {
    throw new Error(await systemMonitorErrorMessage(response, fallback));
  }
  return (await response.json()) as T;
}

export function fetchDiskSpace(token: string): Promise<DiskSpaceApi> {
  return getJson(token, "/disk-space", "Failed to load disk space");
}

export function fetchDetailedDiskInfo(token: string): Promise<DetailedDiskEntryApi[]> {
  return getJson(token, "/disk-space/detailed", "Failed to load detailed disk information");
}

export function fetchSystemInfo(token: string): Promise<SystemInfoApi> {
  return getJson(token, "/system-info", "Failed to load system information");
}

export function fetchMetricsHistory(token: string, range: string): Promise<MetricsHistoryApi> {
  const qs = new URLSearchParams({ range });
  return getJson(token, `/metrics-history?${qs.toString()}`, "Failed to load metrics history");
}
