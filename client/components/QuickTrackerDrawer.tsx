"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import moment from "moment";
import { RightDrawer } from "@/components/RightDrawer";
import { useAuth } from "@/lib/hooks/use-auth";
import {
  TIME_TRACKER_PALETTE,
  formatDurationMs,
  type TimeTrackerEntry,
  type TimeTrackerKind,
} from "@/lib/time-tracker-storage";
import { emitTrackerPreset } from "@/lib/time-tracker-preset-bridge";
import { listRecentTimeEntries } from "@/lib/api/time-entries";

function IconFolder({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      viewBox="0 0 24 24"
      aria-hidden
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z"
      />
    </svg>
  );
}

function IconPlay({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M8 5v14l11-7L8 5z" />
    </svg>
  );
}

function localDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatLongDateFromDayKey(dayKey: string): string {
  const m = moment(dayKey, "YYYY-MM-DD");
  return m.isValid() ? m.format("dddd, LL") : dayKey;
}

function daySectionTitle(dayKey: string, now: Date): string {
  const todayKey = localDateKey(now);
  const yest = new Date(now);
  yest.setDate(yest.getDate() - 1);
  const yesterdayKey = localDateKey(yest);
  if (dayKey === todayKey) return "Today";
  if (dayKey === yesterdayKey) return "Yesterday";
  return formatLongDateFromDayKey(dayKey);
}

function bucketEntriesByStartedDay(
  entries: TimeTrackerEntry[],
  now: Date
): { dayKey: string; title: string; items: TimeTrackerEntry[]; totalMs: number }[] {
  const dayMap = new Map<string, TimeTrackerEntry[]>();
  for (const e of entries) {
    const k = localDateKey(new Date(e.startedAt));
    const list = dayMap.get(k);
    if (list) list.push(e);
    else dayMap.set(k, [e]);
  }
  const keys = [...dayMap.keys()].sort((a, b) => b.localeCompare(a));
  return keys.map((dayKey) => {
    const items = dayMap.get(dayKey)!;
    return {
      dayKey,
      title: daySectionTitle(dayKey, now),
      items,
      totalMs: items.reduce((sum, e) => sum + e.durationMs, 0),
    };
  });
}

type SubjectGroup = {
  groupKey: string;
  kind: TimeTrackerKind;
  name: string;
  entries: TimeTrackerEntry[];
  totalMs: number;
};

function subjectFk(e: TimeTrackerEntry): number | null {
  return e.kind === "goal" ? e.goalId : e.projectId;
}

/** Mirrors TimeTrackingPanel.tsx's groupDayItemsBySubject: one row per project/goal, matched by resolved FK first, falling back to name for legacy entries. */
function groupDayItemsBySubject(dayItems: TimeTrackerEntry[]): SubjectGroup[] {
  const map = new Map<string, TimeTrackerEntry[]>();
  const fkGroupKeyByName = new Map<string, string>();

  for (const e of dayItems) {
    const fk = subjectFk(e);
    if (fk == null) continue;
    const k = `${e.kind}:fk:${fk}`;
    const nameKey = `${e.kind}:${e.subjectName.trim().toLowerCase()}`;
    if (!fkGroupKeyByName.has(nameKey)) fkGroupKeyByName.set(nameKey, k);
    const list = map.get(k);
    if (list) list.push(e);
    else map.set(k, [e]);
  }

  for (const e of dayItems) {
    if (subjectFk(e) != null) continue;
    const nameKey = `${e.kind}:${e.subjectName.trim().toLowerCase()}`;
    const k = fkGroupKeyByName.get(nameKey) ?? `${e.kind}:name:${nameKey}`;
    const list = map.get(k);
    if (list) list.push(e);
    else map.set(k, [e]);
  }

  const groups: SubjectGroup[] = [];
  for (const [groupKey, list] of map) {
    list.sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    );
    const first = list[0]!;
    const totalMs = list.reduce((s, x) => s + x.durationMs, 0);
    groups.push({
      groupKey,
      kind: first.kind,
      name: first.subjectName,
      entries: list,
      totalMs,
    });
  }
  groups.sort(
    (a, b) =>
      new Date(b.entries[0]!.startedAt).getTime() -
      new Date(a.entries[0]!.startedAt).getTime()
  );
  return groups;
}

type CategoryBreakdownRow = {
  categoryId: string | null;
  name: string;
  totalMs: number;
};

const UNCATEGORIZED_LABEL = "Uncategorized";

/** Mirrors TimeTrackingPanel.tsx's categoryBreakdownForDay: groups by each entry's own frozen category, not the project's current one. */
function categoryBreakdownForDay(dayItems: TimeTrackerEntry[]): CategoryBreakdownRow[] {
  const totals = new Map<string, number>();
  const namesByKey = new Map<string, string>();
  for (const e of dayItems) {
    if (e.kind !== "project") continue;
    const key = e.categoryId != null ? String(e.categoryId) : "__uncategorized__";
    totals.set(key, (totals.get(key) ?? 0) + e.durationMs);
    if (!namesByKey.has(key)) {
      namesByKey.set(key, e.categoryName ?? UNCATEGORIZED_LABEL);
    }
  }
  const rows: CategoryBreakdownRow[] = [];
  for (const [key, totalMs] of totals) {
    rows.push({
      categoryId: key === "__uncategorized__" ? null : key,
      name: namesByKey.get(key) ?? UNCATEGORIZED_LABEL,
      totalMs,
    });
  }
  rows.sort((a, b) => b.totalMs - a.totalMs);
  return rows;
}

function resumeGroup(g: SubjectGroup, onDone: () => void) {
  const first = g.entries[0];
  if (!first) return;
  emitTrackerPreset({
    kind: g.kind,
    subjectId: typeof first.subjectId === "string" ? first.subjectId : "",
    subjectName: g.name,
    autoStart: true,
    description: typeof first.description === "string" ? first.description : "",
    goalId: g.kind === "goal" ? first.goalId : null,
    projectId: g.kind === "project" ? first.projectId : null,
    ...(g.kind === "project"
      ? {
          parentGoalId: first.parentGoalId ?? null,
          parentGoalName: first.parentGoalName ?? null,
        }
      : {}),
  });
  onDone();
}

function GroupRow({ g, onResume }: { g: SubjectGroup; onResume: (g: SubjectGroup) => void }) {
  return (
    <li className="flex min-w-0 items-center gap-2 border-t border-zinc-200 px-3 py-2 first:border-t-0 dark:border-zinc-800">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
          {g.name}
          <span className="ml-1.5 font-normal text-zinc-500 dark:text-zinc-400">
            ({g.entries.length})
          </span>
        </p>
      </div>
      <span className="shrink-0 truncate font-mono text-xs text-zinc-600 dark:text-zinc-400">
        {formatDurationMs(g.totalMs)}
      </span>
      <button
        type="button"
        onClick={() => onResume(g)}
        aria-label={
          g.kind === "project" ? `Resume tracking ${g.name}` : `Resume tracking ${g.name}`
        }
        title="Resume tracking"
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
      >
        <IconPlay className="h-4 w-4" />
      </button>
    </li>
  );
}

export function QuickTrackerDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { token } = useAuth();
  const [search, setSearch] = useState("");
  const entriesQuery = useQuery({
    queryKey: ["quick-tracker-recent-entries"],
    queryFn: () => listRecentTimeEntries(token!, 2000),
    enabled: open && !!token,
  });
  const entries = entriesQuery.data ?? [];

  const dayBuckets = useMemo(
    () => bucketEntriesByStartedDay(entries, new Date()),
    [entries]
  );

  const handleResume = (g: SubjectGroup) => resumeGroup(g, onClose);
  const searchTerm = search.trim().toLowerCase();

  return (
    <RightDrawer
      open={open}
      onClose={onClose}
      title="Resume tracking"
      width="5xl"
      actions={
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search projects…"
          aria-label="Search projects"
          className="w-full min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
        />
      }
    >
      {dayBuckets.length === 0 ? (
        <p className="p-2 text-sm text-zinc-500 dark:text-zinc-400">
          No entries yet. Start a goal or project with the time tracker, then stop to
          record a session.
        </p>
      ) : (
        <div className="flex flex-col gap-5">
          {dayBuckets.map((day) => {
            const subjectGroups = groupDayItemsBySubject(day.items);
            const projectGroups = subjectGroups
              .filter((g) => g.kind === "project")
              .filter((g) => g.name.toLowerCase().includes(searchTerm));
            const goalGroups = subjectGroups
              .filter((g) => g.kind === "goal")
              .filter((g) => g.name.toLowerCase().includes(searchTerm));
            if (searchTerm && projectGroups.length === 0 && goalGroups.length === 0) {
              return null;
            }
            const categoryBreakdown = categoryBreakdownForDay(day.items);
            const categoryBreakdownTotalMs = categoryBreakdown.reduce(
              (sum, row) => sum + row.totalMs,
              0
            );

            return (
              <section key={day.dayKey} className="min-w-0">
                <h2 className="mb-2 flex items-baseline justify-between gap-2 text-sm font-semibold">
                  <span className="text-indigo-700 dark:text-indigo-400">{day.title}</span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                    {formatDurationMs(day.totalMs)}
                  </span>
                </h2>
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:items-start">
                  <div className="flex flex-col gap-3">
                    {projectGroups.length > 0 ? (
                      <ul
                        role="list"
                        className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800"
                        aria-label="Projects"
                      >
                        {projectGroups.map((g) => (
                          <GroupRow key={g.groupKey} g={g} onResume={handleResume} />
                        ))}
                      </ul>
                    ) : null}
                    {goalGroups.length > 0 ? (
                      <ul
                        role="list"
                        className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800"
                        aria-label="Goals"
                      >
                        {goalGroups.map((g) => (
                          <GroupRow key={g.groupKey} g={g} onResume={handleResume} />
                        ))}
                      </ul>
                    ) : null}
                  </div>

                  {categoryBreakdown.length > 0 ? (
                    <div className="min-w-0 rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
                      <ul className="flex flex-col gap-1.5">
                        {categoryBreakdown.map((row, idx) => {
                          const rawPct =
                            categoryBreakdownTotalMs > 0
                              ? (row.totalMs / categoryBreakdownTotalMs) * 100
                              : 0;
                          const pct = categoryBreakdownTotalMs > 0 ? Math.max(rawPct, 3) : 0;
                          const color = TIME_TRACKER_PALETTE[idx % TIME_TRACKER_PALETTE.length];
                          return (
                            <li
                              key={row.categoryId ?? "uncategorized"}
                              className="relative flex items-center gap-2 overflow-hidden rounded-lg border border-zinc-200 px-3 py-2 text-sm dark:border-zinc-700"
                            >
                              <div
                                className="absolute inset-y-0 left-0"
                                style={{ width: `${pct}%`, backgroundColor: color }}
                              />
                              <span className="relative flex min-w-0 flex-1 items-center justify-between gap-2">
                                <span className="truncate font-bold text-zinc-900 dark:text-white">
                                  {row.name}
                                </span>
                                <span className="shrink-0 font-mono text-xs font-bold text-zinc-800 dark:text-zinc-100">
                                  {formatDurationMs(row.totalMs)} ·{" "}
                                  <span style={{ color }}>{Math.round(rawPct)}%</span>
                                </span>
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ) : null}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </RightDrawer>
  );
}

export { IconFolder as QuickTrackerTriggerIcon };
