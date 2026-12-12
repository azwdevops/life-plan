"use client";

import { useMemo, useState, type ReactNode } from "react";
import { usePageHeaderExtra } from "@/contexts/PageHeaderActionsContext";
import { SystemMetricsChart } from "./SystemMetricsChart";
import {
  useDetailedDiskInfo,
  useDiskSpace,
  useRefreshSystemMonitor,
  useSystemInfo,
} from "@/lib/hooks/use-system-monitor";

type SystemMonitorTab = "overview" | "history" | "disk-space" | "system-info";

const TAB_CONFIG: Array<{ id: SystemMonitorTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "history", label: "History" },
  { id: "disk-space", label: "Disk Space" },
  { id: "system-info", label: "System Info" },
];

function IconRefresh({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
      />
    </svg>
  );
}

function IconChevronLeft({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
    </svg>
  );
}

function IconChevronRight({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
    </svg>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-900">
      <h3 className="mb-3 text-sm font-medium text-zinc-700 dark:text-zinc-300">{title}</h3>
      {children}
    </div>
  );
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-1 text-sm">
      <span className="text-zinc-500 dark:text-zinc-400">{label}</span>
      <span className="font-medium text-zinc-900 dark:text-zinc-100">{value}</span>
    </div>
  );
}

function UsageBar({ percent }: { percent: number }) {
  const clamped = Math.min(100, Math.max(0, percent));
  const color = clamped >= 90 ? "bg-red-500" : clamped >= 75 ? "bg-amber-500" : "bg-blue-500";
  return (
    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${clamped}%` }} />
    </div>
  );
}

export function OpsGuardianSystemMonitorContent() {
  const [activeTab, setActiveTab] = useState<SystemMonitorTab>("overview");

  const { data: diskSpace, isLoading: diskSpaceLoading, isFetching: diskSpaceFetching } = useDiskSpace();
  const { data: detailedDisk, isLoading: detailedDiskLoading, isFetching: detailedDiskFetching } =
    useDetailedDiskInfo();
  const { data: systemInfo, isLoading: systemInfoLoading, isFetching: systemInfoFetching } = useSystemInfo();
  const refresh = useRefreshSystemMonitor();

  const isRefreshing = diskSpaceFetching || detailedDiskFetching || systemInfoFetching;

  const activeTabIndex = TAB_CONFIG.findIndex((tab) => tab.id === activeTab);
  const goToTab = (offset: number) => {
    const nextIndex = (activeTabIndex + offset + TAB_CONFIG.length) % TAB_CONFIG.length;
    setActiveTab(TAB_CONFIG[nextIndex].id);
  };

  const refreshButton = useMemo(
    () => (
      <button
        type="button"
        onClick={refresh}
        disabled={isRefreshing}
        aria-label="Refresh system monitor"
        title="Refresh"
        className="shrink-0 rounded p-1.5 text-zinc-600 hover:bg-zinc-100 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800"
      >
        <IconRefresh className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
      </button>
    ),
    [refresh, isRefreshing]
  );
  usePageHeaderExtra(refreshButton);

  return (
    <div>
      <div className="border-b border-zinc-200/80 bg-white py-3 dark:border-zinc-700/80 dark:bg-zinc-900">
        <div className="flex items-center gap-2 px-4 md:hidden">
          <button
            type="button"
            onClick={() => goToTab(-1)}
            aria-label="Previous section"
            className="shrink-0 rounded-lg border border-zinc-300 p-2 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <IconChevronLeft className="h-4 w-4" />
          </button>
          <span className="flex-1 text-center text-sm font-medium text-zinc-900 dark:text-zinc-100">
            {TAB_CONFIG[activeTabIndex].label}
          </span>
          <button
            type="button"
            onClick={() => goToTab(1)}
            aria-label="Next section"
            className="shrink-0 rounded-lg border border-zinc-300 p-2 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <IconChevronRight className="h-4 w-4" />
          </button>
        </div>
        <div className="hidden w-full md:flex">
          {TAB_CONFIG.map((tab) => {
            const selected = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 px-3 py-1.5 text-sm font-medium transition-colors ${
                  selected
                    ? "bg-blue-600 text-white dark:bg-blue-500"
                    : "bg-white text-zinc-700 hover:bg-zinc-100 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-4">
        {activeTab === "overview" && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            <Card title="Disk Space">
              {diskSpaceLoading ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>
              ) : diskSpace ? (
                <>
                  <StatRow label="Mount point" value={diskSpace.mount_point} />
                  <StatRow label="Total" value={diskSpace.total_size} />
                  <StatRow label="Used" value={diskSpace.used_space} />
                  <StatRow label="Free" value={diskSpace.free_space} />
                  <UsageBar percent={diskSpace.used_percentage} />
                  <p className="mt-1 text-right text-xs text-zinc-500 dark:text-zinc-400">
                    {diskSpace.used_percentage.toFixed(1)}% used
                  </p>
                </>
              ) : (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">No data available.</p>
              )}
            </Card>

            <Card title="Memory Usage">
              {systemInfoLoading ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>
              ) : systemInfo ? (
                <>
                  <StatRow label="Total" value={systemInfo.memory.total} />
                  <StatRow label="Used" value={systemInfo.memory.used} />
                  <StatRow label="Free" value={systemInfo.memory.free} />
                  <UsageBar percent={systemInfo.memory.used_percentage} />
                  <p className="mt-1 text-right text-xs text-zinc-500 dark:text-zinc-400">
                    {systemInfo.memory.used_percentage.toFixed(1)}% used
                  </p>
                </>
              ) : (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">No data available.</p>
              )}
            </Card>

            <Card title="System Uptime">
              {systemInfoLoading ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>
              ) : systemInfo ? (
                <>
                  <StatRow label="Uptime" value={systemInfo.uptime_formatted} />
                  <StatRow label="Process uptime" value={systemInfo.process_uptime_formatted} />
                  <StatRow label="Hostname" value={systemInfo.hostname} />
                </>
              ) : (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">No data available.</p>
              )}
            </Card>
          </div>
        )}

        {activeTab === "history" && <SystemMetricsChart />}

        {activeTab === "disk-space" && (
          <div>
            {detailedDiskLoading ? (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>
            ) : !detailedDisk || detailedDisk.length === 0 ? (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">No disk information available.</p>
            ) : (
              <>
                {/* Mobile: stacked cards */}
                <ul className="flex flex-col gap-2 md:hidden">
                  {detailedDisk.map((entry) => (
                    <li
                      key={`${entry.filesystem}-${entry.mount_point}`}
                      className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 px-3 dark:divide-zinc-800 dark:border-zinc-700"
                    >
                      <StatRow label="Filesystem" value={entry.filesystem} />
                      <StatRow label="Mount point" value={entry.mount_point} />
                      <StatRow label="Total" value={entry.total_size} />
                      <StatRow label="Used" value={entry.used_space} />
                      <StatRow label="Available" value={entry.available_space} />
                      <StatRow label="Used %" value={`${entry.used_percentage.toFixed(1)}%`} />
                    </li>
                  ))}
                </ul>

                {/* Desktop: table */}
                <div className="hidden md:block">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                        <th className="px-2 py-2 text-left">Filesystem</th>
                        <th className="px-2 py-2 text-left">Mount point</th>
                        <th className="px-2 py-2 text-right">Total</th>
                        <th className="px-2 py-2 text-right">Used</th>
                        <th className="px-2 py-2 text-right">Available</th>
                        <th className="px-2 py-2 text-right">Used %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                      {detailedDisk.map((entry) => (
                        <tr key={`${entry.filesystem}-${entry.mount_point}`}>
                          <td className="px-2 py-2 text-zinc-900 dark:text-zinc-100">{entry.filesystem}</td>
                          <td className="px-2 py-2 text-zinc-500 dark:text-zinc-400">{entry.mount_point}</td>
                          <td className="px-2 py-2 text-right text-zinc-700 dark:text-zinc-300">{entry.total_size}</td>
                          <td className="px-2 py-2 text-right text-zinc-700 dark:text-zinc-300">{entry.used_space}</td>
                          <td className="px-2 py-2 text-right text-zinc-700 dark:text-zinc-300">
                            {entry.available_space}
                          </td>
                          <td className="px-2 py-2 text-right font-medium text-zinc-900 dark:text-zinc-100">
                            {entry.used_percentage.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === "system-info" && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card title="System Information">
              {systemInfoLoading ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>
              ) : systemInfo ? (
                <>
                  <StatRow label="Platform" value={systemInfo.platform} />
                  <StatRow label="Architecture" value={systemInfo.arch} />
                  <StatRow label="Hostname" value={systemInfo.hostname} />
                  <StatRow label="CPU cores" value={String(systemInfo.cpu_count)} />
                  <StatRow label="Python version" value={systemInfo.python_version} />
                </>
              ) : (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">No data available.</p>
              )}
            </Card>

            <Card title="Load Average">
              {systemInfoLoading ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>
              ) : systemInfo ? (
                <>
                  <StatRow label="1 min" value={systemInfo.load_average[0]?.toFixed(2) ?? "—"} />
                  <StatRow label="5 min" value={systemInfo.load_average[1]?.toFixed(2) ?? "—"} />
                  <StatRow label="15 min" value={systemInfo.load_average[2]?.toFixed(2) ?? "—"} />
                </>
              ) : (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">No data available.</p>
              )}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
