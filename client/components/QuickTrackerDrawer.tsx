"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import moment from "moment";
import { Dialog } from "@/components/Dialog";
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
import {
  deleteLowEnergyItem,
  fetchLowEnergyItems,
  patchLowEnergyItem,
  postLowEnergyItem,
  type LowEnergyItemApi,
} from "@/lib/api/low-energy-items";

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

function IconRefresh({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 4v5h5M20 20v-5h-5M4.5 9a7.5 7.5 0 0113-4.5L20 7M19.5 15a7.5 7.5 0 01-13 4.5L4 17"
      />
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

function LowEnergyRowMenu({
  onEdit,
  onDeleteClick,
}: {
  onEdit: () => void;
  onDeleteClick: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [menuFixed, setMenuFixed] = useState<{ top: number; right: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const updateMenuPosition = useCallback(() => {
    const el = buttonRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const gapBelowButton = 4;
    // Matches biz-poa's DropdownMenu `offset={{x,y}}` convention; small nudge
    // since this trigger is a small icon button inside a bordered list row.
    const offset = { x: -16, y: -44 };
    setMenuFixed({
      top: r.bottom + gapBelowButton + offset.y,
      right: window.innerWidth - r.right - offset.x,
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setMenuFixed(null);
      return;
    }
    updateMenuPosition();
    const onScrollOrResize = () => updateMenuPosition();
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open, updateMenuPosition]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  return (
    <div className="flex justify-end" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="More actions"
        onClick={() => setOpen((o) => !o)}
        className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
      >
        <svg className="h-5 w-5" viewBox="0 0 17 17" fill="currentColor" aria-hidden>
          <path d="M16 2v2h-11v-2h11zM5 9h11v-2h-11v2zM5 14h11v-2h-11v2zM2 2c-0.552 0-1 0.447-1 1s0.448 1 1 1 1-0.447 1-1-0.448-1-1-1zM2 7c-0.552 0-1 0.447-1 1s0.448 1 1 1 1-0.447 1-1-0.448-1-1-1zM2 12c-0.552 0-1 0.447-1 1s0.448 1 1 1 1-0.447 1-1-0.448-1-1-1z" />
        </svg>
      </button>
      {open && menuFixed ? (
        <ul
          className="fixed z-[70] min-w-32 rounded-lg border border-zinc-200 bg-white py-1 text-sm shadow-lg dark:border-zinc-600 dark:bg-zinc-900"
          style={{ top: menuFixed.top, right: menuFixed.right }}
          role="menu"
        >
          <li role="none">
            <button
              type="button"
              role="menuitem"
              className="w-full px-3 py-2 text-left text-zinc-800 hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-800"
              onClick={() => {
                setOpen(false);
                onEdit();
              }}
            >
              Edit
            </button>
          </li>
          <li role="none">
            <button
              type="button"
              role="menuitem"
              className="w-full px-3 py-2 text-left text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
              onClick={() => {
                setOpen(false);
                onDeleteClick();
              }}
            >
              Delete
            </button>
          </li>
        </ul>
      ) : null}
    </div>
  );
}

function LowEnergyRow({
  item,
  isEditing,
  editDraft,
  onEditDraftChange,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  onDelete,
}: {
  item: LowEnergyItemApi;
  isEditing: boolean;
  editDraft: string;
  onEditDraftChange: (value: string) => void;
  onStartEdit: () => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onDelete: () => void;
}) {
  if (isEditing) {
    return (
      <li className="flex min-w-0 items-center gap-2 border-t border-zinc-200 px-3 py-2 first:border-t-0 dark:border-zinc-800">
        <input
          type="text"
          autoFocus
          value={editDraft}
          onChange={(e) => onEditDraftChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") onSaveEdit();
            if (e.key === "Escape") onCancelEdit();
          }}
          className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
        />
        <button
          type="button"
          onClick={onSaveEdit}
          className="shrink-0 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          Save
        </button>
        <button
          type="button"
          onClick={onCancelEdit}
          className="shrink-0 rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:border-zinc-600 dark:text-zinc-200"
        >
          Cancel
        </button>
      </li>
    );
  }
  return (
    <li className="flex min-w-0 items-center gap-2 border-t border-zinc-200 px-3 py-2 first:border-t-0 dark:border-zinc-800">
      <p className="min-w-0 flex-1 truncate text-sm text-zinc-900 dark:text-zinc-100">
        {item.text}
      </p>
      <LowEnergyRowMenu onEdit={onStartEdit} onDeleteClick={onDelete} />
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
  const [tab, setTab] = useState<"tracking" | "low-energy">("tracking");
  const [search, setSearch] = useState("");
  // Fetching is manual (via the refresh icon) after the first load - these
  // queries never auto-refetch just because the drawer re-opens or the tab
  // is switched back to.
  const entriesFetchedRef = useRef(false);
  const lowEnergyFetchedRef = useRef(false);
  const entriesQuery = useQuery({
    queryKey: ["quick-tracker-recent-entries"],
    queryFn: () => listRecentTimeEntries(token!, 2000),
    enabled: false,
  });
  const entries = entriesQuery.data ?? [];

  const lowEnergyQuery = useQuery({
    queryKey: ["low-energy-items", token],
    queryFn: () => fetchLowEnergyItems(token!),
    enabled: false,
  });
  const lowEnergyItems = useMemo(
    () => (lowEnergyQuery.data ?? []).slice().sort((a, b) => a.text.localeCompare(b.text)),
    [lowEnergyQuery.data]
  );
  const [lowEnergyAddOpen, setLowEnergyAddOpen] = useState(false);
  const [newLowEnergyText, setNewLowEnergyText] = useState("");
  const [lowEnergyError, setLowEnergyError] = useState<string | null>(null);
  const [editingLowEnergyId, setEditingLowEnergyId] = useState<string | null>(null);
  const [editLowEnergyDraft, setEditLowEnergyDraft] = useState("");
  const [deleteLowEnergyConfirm, setDeleteLowEnergyConfirm] = useState<LowEnergyItemApi | null>(
    null
  );

  useEffect(() => {
    if (open) {
      setTab("tracking");
      setSearch("");
      setLowEnergyAddOpen(false);
      setNewLowEnergyText("");
      setLowEnergyError(null);
      setEditingLowEnergyId(null);
      setDeleteLowEnergyConfirm(null);
    }
  }, [open]);

  // Load each tab's data lazily, once ever - not on every open/tab-switch.
  // Afterwards it's only refetched via the manual refresh icon.
  useEffect(() => {
    if (!open || !token) return;
    if (tab === "tracking" && !entriesFetchedRef.current) {
      entriesFetchedRef.current = true;
      void entriesQuery.refetch();
    }
    if (tab === "low-energy" && !lowEnergyFetchedRef.current) {
      lowEnergyFetchedRef.current = true;
      void lowEnergyQuery.refetch();
    }
    // entriesQuery/lowEnergyQuery intentionally excluded - refetch is stable
    // enough for this one-shot-per-tab trigger, and including them would
    // re-run this effect on every fetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab, token]);

  const handleManualRefresh = () => {
    if (tab === "tracking") void entriesQuery.refetch();
    else void lowEnergyQuery.refetch();
  };
  const isRefreshing = tab === "tracking" ? entriesQuery.isFetching : lowEnergyQuery.isFetching;

  // A plain `invalidateQueries` wouldn't refetch this - it's permanently
  // `enabled: false` now, so only an explicit refetch() (here, or from the
  // manual refresh icon) ever re-fetches it.
  const invalidateLowEnergy = () => lowEnergyQuery.refetch();

  const handleAddLowEnergyItem = () => {
    const text = newLowEnergyText.trim();
    if (!text || !token) return;
    setLowEnergyError(null);
    void (async () => {
      try {
        await postLowEnergyItem(token, text);
        setNewLowEnergyText("");
        setLowEnergyAddOpen(false);
        invalidateLowEnergy();
      } catch (err) {
        setLowEnergyError(err instanceof Error ? err.message : "Failed to add item");
      }
    })();
  };

  const handleSaveLowEnergyEdit = () => {
    if (!editingLowEnergyId || !token) return;
    const text = editLowEnergyDraft.trim();
    if (!text) return;
    setLowEnergyError(null);
    void (async () => {
      try {
        await patchLowEnergyItem(token, editingLowEnergyId, text);
        setEditingLowEnergyId(null);
        invalidateLowEnergy();
      } catch (err) {
        setLowEnergyError(err instanceof Error ? err.message : "Failed to update item");
      }
    })();
  };

  const confirmDeleteLowEnergyItem = () => {
    if (!deleteLowEnergyConfirm || !token) return;
    const item = deleteLowEnergyConfirm;
    setDeleteLowEnergyConfirm(null);
    void (async () => {
      try {
        await deleteLowEnergyItem(token, item.id);
        invalidateLowEnergy();
      } catch (err) {
        setLowEnergyError(err instanceof Error ? err.message : "Failed to remove item");
      }
    })();
  };

  const filteredLowEnergyItems = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return lowEnergyItems;
    return lowEnergyItems.filter((it) => it.text.toLowerCase().includes(term));
  }, [lowEnergyItems, search]);

  const dayBuckets = useMemo(
    () => bucketEntriesByStartedDay(entries, new Date()),
    [entries]
  );

  const handleResume = (g: SubjectGroup) => resumeGroup(g, onClose);
  const searchTerm = search.trim().toLowerCase();

  return (
    <>
    <RightDrawer
      open={open}
      onClose={onClose}
      title="Resume tracking"
      width="5xl"
      actions={
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tab === "tracking" ? "Search projects…" : "Search low-energy items…"}
            aria-label="Search"
            className="min-w-[160px] flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
          />
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            aria-label="Refresh"
            title="Refresh"
            className="shrink-0 rounded-md border border-zinc-300 bg-white p-1.5 text-zinc-600 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <IconRefresh className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
          </button>
          <div className="flex shrink-0 overflow-hidden rounded-lg border border-zinc-300 dark:border-zinc-600">
            <button
              type="button"
              onClick={() => setTab("tracking")}
              className={`px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === "tracking"
                  ? "bg-emerald-600 text-white"
                  : "bg-white text-zinc-600 hover:bg-zinc-100 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
              }`}
            >
              Tracking
            </button>
            <button
              type="button"
              onClick={() => setTab("low-energy")}
              className={`px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === "low-energy"
                  ? "bg-emerald-600 text-white"
                  : "bg-white text-zinc-600 hover:bg-zinc-100 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
              }`}
            >
              Low energy
            </button>
          </div>
          {tab === "low-energy" ? (
            <button
              type="button"
              onClick={() => {
                setNewLowEnergyText("");
                setLowEnergyError(null);
                setLowEnergyAddOpen(true);
              }}
              className="shrink-0 rounded-md bg-emerald-600 px-2.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Add
            </button>
          ) : null}
        </div>
      }
    >
      {tab === "low-energy" ? (
        <div className="flex flex-col gap-3">
          {lowEnergyAddOpen ? (
            <div className="space-y-2 rounded-md border border-zinc-200 bg-zinc-50 p-2 dark:border-zinc-700 dark:bg-zinc-800/50">
              <input
                autoFocus
                type="text"
                value={newLowEnergyText}
                onChange={(e) => setNewLowEnergyText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAddLowEnergyItem();
                  if (e.key === "Escape") setLowEnergyAddOpen(false);
                }}
                placeholder="e.g. Send LinkedIn connection requests"
                maxLength={500}
                className="w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
              />
              {lowEnergyError ? (
                <p className="text-xs text-red-600 dark:text-red-400">{lowEnergyError}</p>
              ) : null}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLowEnergyAddOpen(false)}
                  className="rounded-md border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAddLowEnergyItem}
                  disabled={!newLowEnergyText.trim()}
                  className="rounded-md bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500"
                >
                  Add
                </button>
              </div>
            </div>
          ) : null}
          {!lowEnergyAddOpen && lowEnergyError ? (
            <p className="text-sm text-red-600 dark:text-red-400">{lowEnergyError}</p>
          ) : null}
          {lowEnergyQuery.isLoading ? (
            <p className="p-2 text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>
          ) : filteredLowEnergyItems.length === 0 ? (
            <p className="p-2 text-sm text-zinc-500 dark:text-zinc-400">
              {lowEnergyItems.length === 0
                ? "No low-energy items yet. Add a few things you can always turn to."
                : "No items match your search."}
            </p>
          ) : (
            <ul
              role="list"
              className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800"
            >
              {filteredLowEnergyItems.map((item) => (
                <LowEnergyRow
                  key={item.id}
                  item={item}
                  isEditing={editingLowEnergyId === item.id}
                  editDraft={editLowEnergyDraft}
                  onEditDraftChange={setEditLowEnergyDraft}
                  onStartEdit={() => {
                    setEditingLowEnergyId(item.id);
                    setEditLowEnergyDraft(item.text);
                  }}
                  onSaveEdit={handleSaveLowEnergyEdit}
                  onCancelEdit={() => setEditingLowEnergyId(null)}
                  onDelete={() => setDeleteLowEnergyConfirm(item)}
                />
              ))}
            </ul>
          )}
        </div>
      ) : dayBuckets.length === 0 ? (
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

    <Dialog
      isOpen={deleteLowEnergyConfirm !== null}
      onClose={() => setDeleteLowEnergyConfirm(null)}
      title="Delete item"
      size="sm"
    >
      <div className="space-y-4">
        <p className="text-sm text-zinc-700 dark:text-zinc-300">
          Delete{" "}
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
            {deleteLowEnergyConfirm?.text ?? ""}
          </span>
          ? This cannot be undone.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteLowEnergyConfirm(null)}
            className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirmDeleteLowEnergyItem}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500"
          >
            Delete
          </button>
        </div>
      </div>
    </Dialog>
    </>
  );
}

export { IconFolder as QuickTrackerTriggerIcon };
