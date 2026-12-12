import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchDetailedDiskInfo,
  fetchDiskSpace,
  fetchMetricsHistory,
  fetchSystemInfo,
} from "@/lib/api/system-monitor";
import { useAuth } from "./use-auth";

export function useDiskSpace() {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["system-monitor-disk-space", token],
    queryFn: () => fetchDiskSpace(token as string),
    enabled: Boolean(token) && isAuthenticated,
  });
}

export function useDetailedDiskInfo() {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["system-monitor-disk-space-detailed", token],
    queryFn: () => fetchDetailedDiskInfo(token as string),
    enabled: Boolean(token) && isAuthenticated,
  });
}

export function useSystemInfo() {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["system-monitor-system-info", token],
    queryFn: () => fetchSystemInfo(token as string),
    enabled: Boolean(token) && isAuthenticated,
  });
}

export function useSystemMetricsHistory(range: string) {
  const { token, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["system-monitor-metrics-history", token, range],
    queryFn: () => fetchMetricsHistory(token as string, range),
    enabled: Boolean(token) && isAuthenticated,
  });
}

export function useRefreshSystemMonitor() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["system-monitor-disk-space"] });
    void queryClient.invalidateQueries({ queryKey: ["system-monitor-disk-space-detailed"] });
    void queryClient.invalidateQueries({ queryKey: ["system-monitor-system-info"] });
    void queryClient.invalidateQueries({ queryKey: ["system-monitor-metrics-history"] });
  }, [queryClient]);
}
