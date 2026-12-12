"use client";

import { useMemo, useState } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { useSystemMetricsHistory } from "@/lib/hooks/use-system-monitor";

const RANGE_OPTIONS = [
  { value: "1h", label: "Last hour" },
  { value: "6h", label: "Last 6 hours" },
  { value: "24h", label: "Last 24 hours" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "180d", label: "Last 6 months" },
  { value: "365d", label: "Last year" },
];

// Colors validated with the dataviz skill's palette validator for CVD-safe adjacent contrast
const COLOR_PRIMARY = "#2a78d6"; // CPU / RX
const COLOR_SECONDARY = "#008300"; // Memory / TX

export function SystemMetricsChart() {
  const [range, setRange] = useState("24h");
  const { data, isLoading } = useSystemMetricsHistory(range);
  const points = data?.points ?? [];

  const formatTick = useMemo(() => {
    const useDateOnly = range === "7d" || range === "30d" || range === "180d" || range === "365d";
    return (timestamp: string) => {
      const date = new Date(timestamp);
      return useDateOnly
        ? date.toLocaleDateString(undefined, { month: "short", day: "numeric" })
        : date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
    };
  }, [range]);

  const chartData = useMemo(
    () =>
      points.map((p) => ({
        timestamp: p.timestamp,
        label: formatTick(p.timestamp),
        cpu: p.cpu_percent,
        memory: p.memory_used_percent,
        rx: p.network_rx_kbps,
        tx: p.network_tx_kbps,
      })),
    [points, formatTick]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h4 className="text-sm font-medium text-zinc-500 dark:text-zinc-400">CPU &amp; memory, network usage over time</h4>
        <select
          value={range}
          onChange={(e) => setRange(e.target.value)}
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100 sm:w-44"
        >
          {RANGE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <div className="flex h-80 w-full items-center justify-center text-zinc-500 dark:text-zinc-400">Loading metrics...</div>
      ) : chartData.length === 0 ? (
        <div className="flex h-80 w-full items-center justify-center px-4 text-center text-zinc-500 dark:text-zinc-400">
          {data?.message ?? "No metrics available for this range."}
        </div>
      ) : (
        <>
          <div>
            <p className="mb-2 text-sm font-medium text-zinc-700 dark:text-zinc-300">CPU &amp; memory (%)</p>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-zinc-200 dark:text-zinc-700" />
                  <XAxis dataKey="label" fontSize={12} stroke="currentColor" className="text-zinc-500 dark:text-zinc-400" />
                  <YAxis domain={[0, 100]} fontSize={12} unit="%" stroke="currentColor" className="text-zinc-500 dark:text-zinc-400" />
                  <Tooltip
                    labelFormatter={(_, payload) => (payload?.[0]?.payload ? new Date(payload[0].payload.timestamp).toLocaleString() : "")}
                    contentStyle={{ borderRadius: 8, border: "1px solid #e4e4e7" }}
                  />
                  <Legend />
                  <Line type="monotone" dataKey="cpu" name="CPU" stroke={COLOR_PRIMARY} strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="memory" name="Memory" stroke={COLOR_SECONDARY} strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-medium text-zinc-700 dark:text-zinc-300">Network (KB/s)</p>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-zinc-200 dark:text-zinc-700" />
                  <XAxis dataKey="label" fontSize={12} stroke="currentColor" className="text-zinc-500 dark:text-zinc-400" />
                  <YAxis fontSize={12} unit=" KB/s" stroke="currentColor" className="text-zinc-500 dark:text-zinc-400" />
                  <Tooltip
                    labelFormatter={(_, payload) => (payload?.[0]?.payload ? new Date(payload[0].payload.timestamp).toLocaleString() : "")}
                    contentStyle={{ borderRadius: 8, border: "1px solid #e4e4e7" }}
                  />
                  <Legend />
                  <Line type="monotone" dataKey="rx" name="Received" stroke={COLOR_PRIMARY} strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="tx" name="Sent" stroke={COLOR_SECONDARY} strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
