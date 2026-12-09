"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { RightDrawer } from "@/components/RightDrawer";
import { Dialog } from "@/components/Dialog";
import { useAuth } from "@/lib/hooks/use-auth";
import {
  copyDailyProductiveItems,
  createDailyProductiveItem,
  createDailyProductiveTemplate,
  deleteDailyProductiveItem,
  deleteDailyProductiveTemplate,
  fetchDailyProductiveItems,
  fetchDailyProductiveTemplates,
  getTodayIsoDate,
  isEditableIsoDate,
  patchDailyProductiveItem,
  patchDailyProductiveTemplate,
  reorderDailyProductiveItems,
  type DailyProductiveItemApi,
  type DailyProductiveTemplateApi,
  type DayOfWeek,
} from "@/lib/api/daily-productive-items";

const DAY_OPTIONS: { key: DayOfWeek; label: string }[] = [
  { key: "mon", label: "Mon" },
  { key: "tue", label: "Tue" },
  { key: "wed", label: "Wed" },
  { key: "thu", label: "Thu" },
  { key: "fri", label: "Fri" },
  { key: "sat", label: "Sat" },
  { key: "sun", label: "Sun" },
];

function isoToLocalDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function localDateToIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function shiftDate(d: Date, days: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + days);
  return next;
}

function DatePickerPortal({ children }: { children?: React.ReactNode }) {
  return createPortal(children, document.body);
}

function IconChecklist({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5a2 2 0 012-2h2a2 2 0 012 2v0a2 2 0 01-2 2h-2a2 2 0 01-2-2V5z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 14l2 2 4-4" />
    </svg>
  );
}

function IconPencil({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"
      />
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

function IconGrip({ className }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden>
      <circle cx="9" cy="6" r="1.5" />
      <circle cx="9" cy="12" r="1.5" />
      <circle cx="9" cy="18" r="1.5" />
      <circle cx="15" cy="6" r="1.5" />
      <circle cx="15" cy="12" r="1.5" />
      <circle cx="15" cy="18" r="1.5" />
    </svg>
  );
}

function IconRepeat({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M17 1l4 4-4 4M3 11V9a4 4 0 014-4h14" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M7 23l-4-4 4-4M21 13v2a4 4 0 01-4 4H3" />
    </svg>
  );
}

function IconMinus({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14" />
    </svg>
  );
}

function IconPlus({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
    </svg>
  );
}

function IconTrash({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 7h16M9 7V5a2 2 0 012-2h2a2 2 0 012 2v2m3 0-1 13a2 2 0 01-2 2H8a2 2 0 01-2-2L5 7h14z"
      />
    </svg>
  );
}

function IconSearch({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
      <circle cx="11" cy="11" r="7" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35" />
    </svg>
  );
}

function IconX({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function IconCheckSquare({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 12l3 3 5-6" />
    </svg>
  );
}

export function HeaderDailyProductiveList() {
  const { token, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState(getTodayIsoDate);
  const [addOpen, setAddOpen] = useState(false);
  const [addDraft, setAddDraft] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [toggleConfirm, setToggleConfirm] = useState<{ item: DailyProductiveItemApi; nextDone: boolean } | null>(
    null
  );
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<DailyProductiveItemApi | null>(null);
  const [editDraftText, setEditDraftText] = useState("");
  const [editDraftDate, setEditDraftDate] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<DailyProductiveItemApi | null>(null);
  const [localOrder, setLocalOrder] = useState<string[]>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const itemRefs = useRef<Map<string, HTMLLIElement>>(new Map());
  const dragIdRef = useRef<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [copyTargetDate, setCopyTargetDate] = useState(getTodayIsoDate);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);

  const [view, setView] = useState<"day" | "recurring">("day");
  const [recurAddOpen, setRecurAddOpen] = useState(false);
  const [recurDraftText, setRecurDraftText] = useState("");
  const [recurDraftDays, setRecurDraftDays] = useState<DayOfWeek[]>([]);
  const [recurError, setRecurError] = useState<string | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<DailyProductiveTemplateApi | null>(null);
  const [editTemplateDraftText, setEditTemplateDraftText] = useState("");
  const [editTemplateDraftDays, setEditTemplateDraftDays] = useState<DayOfWeek[]>([]);
  const [editTemplateError, setEditTemplateError] = useState<string | null>(null);
  const [deleteTemplateConfirm, setDeleteTemplateConfirm] = useState<DailyProductiveTemplateApi | null>(null);

  const todayIso = getTodayIsoDate();

  const todayQuery = useQuery({
    queryKey: ["daily-productive-items", token, todayIso],
    queryFn: () => fetchDailyProductiveItems(token as string, todayIso),
    enabled: Boolean(token) && isAuthenticated,
    refetchInterval: 60_000,
  });

  const listQuery = useQuery({
    queryKey: ["daily-productive-items", token, selectedDate],
    queryFn: () => fetchDailyProductiveItems(token as string, selectedDate),
    enabled: Boolean(token) && isAuthenticated && open,
  });

  const templatesQuery = useQuery({
    queryKey: ["daily-productive-templates", token],
    queryFn: () => fetchDailyProductiveTemplates(token as string),
    enabled: Boolean(token) && isAuthenticated && open,
  });
  const templates = templatesQuery.data ?? [];

  useEffect(() => {
    if (open) setSelectedDate(getTodayIsoDate());
    setEditingItem(null);
    setDeleteConfirm(null);
    setView("day");
    setEditingTemplate(null);
    setDeleteTemplateConfirm(null);
    setSearchQuery("");
    setSelectMode(false);
    setSelectedIds(new Set());
  }, [open]);

  useEffect(() => {
    setEditingItem(null);
    setDeleteConfirm(null);
    setSelectMode(false);
    setSelectedIds(new Set());
    setCopyError(null);
  }, [selectedDate]);

  const todayItems = todayQuery.data?.items ?? [];
  const todayTotal = todayItems.length;
  const todayDone = todayItems.filter((it) => it.is_done).length;
  const todayPct = todayTotal > 0 ? Math.round((todayDone / todayTotal) * 100) : 0;

  const items = listQuery.data?.items ?? [];
  const editable = listQuery.data?.editable ?? isEditableIsoDate(selectedDate);

  useEffect(() => {
    setLocalOrder(items.map((it) => it.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listQuery.data]);

  const orderedItems = localOrder
    .map((id) => items.find((it) => it.id === id))
    .filter((it): it is DailyProductiveItemApi => Boolean(it));

  const trimmedSearch = searchQuery.trim().toLowerCase();
  const visibleItems = trimmedSearch
    ? orderedItems.filter((it) => it.text.toLowerCase().includes(trimmedSearch))
    : orderedItems;

  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["daily-productive-items", token] });
  }, [queryClient, token]);

  const invalidateTemplates = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["daily-productive-templates", token] });
  }, [queryClient, token]);

  const toggleRecurDraftDay = (day: DayOfWeek) => {
    setRecurDraftDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const toggleEditTemplateDay = (day: DayOfWeek) => {
    setEditTemplateDraftDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const submitAddRecurring = () => {
    const text = recurDraftText.trim();
    if (!text || recurDraftDays.length === 0 || !token) return;
    void (async () => {
      try {
        await createDailyProductiveTemplate(token, text, recurDraftDays);
        setRecurDraftText("");
        setRecurDraftDays([]);
        setRecurAddOpen(false);
        setRecurError(null);
        invalidateTemplates();
        invalidate();
      } catch (err) {
        setRecurError(err instanceof Error ? err.message : "Could not add recurring item");
      }
    })();
  };

  const startEditTemplate = (template: DailyProductiveTemplateApi) => {
    setEditingTemplate(template);
    setEditTemplateDraftText(template.text);
    setEditTemplateDraftDays(template.days);
    setEditTemplateError(null);
  };

  const submitEditTemplate = () => {
    if (!editingTemplate || !token) return;
    const text = editTemplateDraftText.trim();
    if (!text || editTemplateDraftDays.length === 0) return;
    void (async () => {
      try {
        await patchDailyProductiveTemplate(token, editingTemplate.id, {
          text,
          days: editTemplateDraftDays,
        });
        setEditingTemplate(null);
        setEditTemplateError(null);
        invalidateTemplates();
      } catch (err) {
        setEditTemplateError(err instanceof Error ? err.message : "Could not update recurring item");
      }
    })();
  };

  const confirmDeleteTemplate = () => {
    if (!deleteTemplateConfirm || !token) return;
    const template = deleteTemplateConfirm;
    setDeleteTemplateConfirm(null);
    void (async () => {
      try {
        await deleteDailyProductiveTemplate(token, template.id);
        if (editingTemplate?.id === template.id) setEditingTemplate(null);
        invalidateTemplates();
      } catch (err) {
        setMutationError(err instanceof Error ? err.message : "Could not delete recurring item");
      }
    })();
  };

  const refresh = useCallback(() => {
    void todayQuery.refetch();
    void listQuery.refetch();
  }, [todayQuery, listQuery]);

  const handleDragPointerDown = (id: string) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!editable) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragIdRef.current = id;
    setDraggingId(id);
  };

  const handleDragPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const draggedId = dragIdRef.current;
    if (!draggedId) return;
    const pointerY = e.clientY;

    let closestId: string | null = null;
    let closestDistance = Infinity;
    itemRefs.current.forEach((el, id) => {
      if (id === draggedId) return;
      const rect = el.getBoundingClientRect();
      const mid = rect.top + rect.height / 2;
      const distance = Math.abs(pointerY - mid);
      if (distance < closestDistance) {
        closestDistance = distance;
        closestId = id;
      }
    });
    if (!closestId) return;

    setLocalOrder((prev) => {
      const fromIndex = prev.indexOf(draggedId);
      const toIndex = prev.indexOf(closestId as string);
      if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return prev;
      const next = [...prev];
      next.splice(fromIndex, 1);
      next.splice(toIndex, 0, draggedId);
      return next;
    });
  };

  const handleDragPointerUp = () => {
    const draggedId = dragIdRef.current;
    dragIdRef.current = null;
    setDraggingId(null);
    if (!draggedId || !token) return;
    const orderToSave = localOrder;
    void (async () => {
      try {
        await reorderDailyProductiveItems(token, selectedDate, orderToSave);
        setMutationError(null);
        invalidate();
      } catch (err) {
        setMutationError(err instanceof Error ? err.message : "Could not reorder items");
        invalidate();
      }
    })();
  };

  const submitAdd = () => {
    const text = addDraft.trim();
    if (!text || !token) return;
    void (async () => {
      try {
        await createDailyProductiveItem(token, selectedDate, text);
        setAddDraft("");
        setAddOpen(false);
        setAddError(null);
        invalidate();
      } catch (err) {
        setAddError(err instanceof Error ? err.message : "Could not add item");
      }
    })();
  };

  const confirmToggle = () => {
    if (!toggleConfirm || !token) return;
    const { item, nextDone } = toggleConfirm;
    setToggleConfirm(null);
    void (async () => {
      try {
        await patchDailyProductiveItem(token, item.id, { is_done: nextDone });
        setMutationError(null);
        invalidate();
      } catch (err) {
        setMutationError(err instanceof Error ? err.message : "Could not update item");
      }
    })();
  };

  const confirmDelete = () => {
    if (!deleteConfirm || !token) return;
    const item = deleteConfirm;
    setDeleteConfirm(null);
    void (async () => {
      try {
        await deleteDailyProductiveItem(token, item.id);
        if (editingItem?.id === item.id) setEditingItem(null);
        setMutationError(null);
        invalidate();
      } catch (err) {
        setMutationError(err instanceof Error ? err.message : "Could not delete item");
      }
    })();
  };

  const updateCount = (item: DailyProductiveItemApi, next: number) => {
    if (!token || !editable) return;
    const safe = Number.isFinite(next) ? next : 0;
    const clamped = Math.max(0, Math.trunc(safe));
    if (clamped === item.count) return;
    void (async () => {
      try {
        await patchDailyProductiveItem(token, item.id, { count: clamped });
        setMutationError(null);
        invalidate();
      } catch (err) {
        setMutationError(err instanceof Error ? err.message : "Could not update count");
      }
    })();
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const submitCopy = () => {
    if (!token || selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    const target = copyTargetDate;
    setCopying(true);
    void (async () => {
      try {
        await copyDailyProductiveItems(token, ids, target);
        setCopyError(null);
        setSelectMode(false);
        setSelectedIds(new Set());
        invalidate();
      } catch (err) {
        setCopyError(err instanceof Error ? err.message : "Could not copy items");
      } finally {
        setCopying(false);
      }
    })();
  };

  const startEdit = (item: DailyProductiveItemApi) => {
    setEditingItem(item);
    setEditDraftText(item.text);
    setEditDraftDate(item.item_date);
    setEditError(null);
  };

  const submitEdit = () => {
    if (!editingItem || !token) return;
    const text = editDraftText.trim();
    if (!text) return;
    const patch: { text?: string; item_date?: string } = {};
    if (text !== editingItem.text) patch.text = text;
    if (editDraftDate !== editingItem.item_date) patch.item_date = editDraftDate;
    if (Object.keys(patch).length === 0) {
      setEditingItem(null);
      return;
    }
    void (async () => {
      try {
        await patchDailyProductiveItem(token, editingItem.id, patch);
        setEditingItem(null);
        setEditError(null);
        invalidate();
      } catch (err) {
        setEditError(err instanceof Error ? err.message : "Could not update item");
      }
    })();
  };

  if (!isAuthenticated) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Daily productive list"
        title="Daily productive list"
        className="flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800/50 dark:text-zinc-200 dark:hover:bg-zinc-700/50"
      >
        <IconChecklist className="h-4 w-4 shrink-0" />
        <span className="tabular-nums whitespace-nowrap">
          {todayDone}/{todayTotal}
          <span className="hidden text-zinc-500 dark:text-zinc-400 sm:inline"> · {todayPct}%</span>
        </span>
      </button>

      <RightDrawer
        open={open}
        onClose={() => setOpen(false)}
        title="Productive list"
        width="4xl"
        actions={
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            {view === "day" ? (
              <>
                <DatePicker
                  selected={isoToLocalDate(selectedDate)}
                  onChange={(date: Date | null) => {
                    if (date) setSelectedDate(localDateToIso(date));
                  }}
                  maxDate={shiftDate(isoToLocalDate(todayIso), 7)}
                  dateFormat="yyyy-MM-dd"
                  popperPlacement="bottom-start"
                  popperContainer={DatePickerPortal}
                  className="min-w-0 rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-900 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
                />
                <div className="flex min-w-[96px] flex-1 items-center gap-1 rounded-md border border-zinc-300 bg-white px-2 py-1 dark:border-zinc-600 dark:bg-zinc-900">
                  <IconSearch className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search"
                    className="w-full min-w-0 bg-transparent text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="shrink-0 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                    >
                      <IconX className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={refresh}
                  disabled={listQuery.isFetching}
                  aria-label="Refresh list"
                  title="Refresh"
                  className="shrink-0 rounded-md border border-zinc-300 bg-white p-1.5 text-zinc-600 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  <IconRefresh className={`h-3.5 w-3.5 ${listQuery.isFetching ? "animate-spin" : ""}`} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectMode((prev) => {
                      const next = !prev;
                      if (next) setCopyTargetDate(getTodayIsoDate());
                      return next;
                    });
                    setSelectedIds(new Set());
                    setCopyError(null);
                  }}
                  aria-label={selectMode ? "Cancel selecting" : "Select items to copy"}
                  title={selectMode ? "Cancel selecting" : "Select items to copy to another date"}
                  className={`shrink-0 rounded-md border p-1.5 ${
                    selectMode
                      ? "border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                      : "border-zinc-300 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  }`}
                >
                  <IconCheckSquare className="h-3.5 w-3.5" />
                </button>
              </>
            ) : null}
            <button
              type="button"
              onClick={() => setView(view === "day" ? "recurring" : "day")}
              aria-label={view === "day" ? "View recurring items" : "View day's list"}
              title={view === "day" ? "Recurring items" : "Back to day's list"}
              className={`shrink-0 rounded-md border p-1.5 ${
                view === "recurring"
                  ? "border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                  : "border-zinc-300 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              }`}
            >
              <IconRepeat className="h-3.5 w-3.5" />
            </button>
            {view === "day" && editable ? (
              <button
                type="button"
                onClick={() => {
                  setAddDraft("");
                  setAddError(null);
                  setAddOpen(true);
                }}
                className="shrink-0 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700 dark:bg-blue-500"
              >
                Add
              </button>
            ) : null}
            {view === "recurring" ? (
              <button
                type="button"
                onClick={() => {
                  setRecurDraftText("");
                  setRecurDraftDays([]);
                  setRecurError(null);
                  setRecurAddOpen(true);
                }}
                className="shrink-0 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700 dark:bg-blue-500"
              >
                Add recurring
              </button>
            ) : null}
          </div>
        }
      >
        {view === "day" ? (
        <div className="space-y-3">
          {!editable ? (
            <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100">
              This date is view-only. Only dates within 7 days of today can be changed.
            </p>
          ) : null}
          {mutationError ? (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200">
              {mutationError}
            </p>
          ) : null}

          {selectMode ? (
            <div className="space-y-2 rounded-md border border-blue-200 bg-blue-50 p-2 dark:border-blue-800 dark:bg-blue-950/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-blue-900 dark:text-blue-200">
                  {selectedIds.size} selected — tap items below, then pick a date to copy to
                </p>
                <DatePicker
                  selected={isoToLocalDate(copyTargetDate)}
                  onChange={(date: Date | null) => {
                    if (date) setCopyTargetDate(localDateToIso(date));
                  }}
                  minDate={shiftDate(isoToLocalDate(todayIso), -7)}
                  maxDate={shiftDate(isoToLocalDate(todayIso), 7)}
                  dateFormat="yyyy-MM-dd"
                  popperPlacement="bottom-end"
                  popperContainer={DatePickerPortal}
                  className="min-w-0 rounded-md border border-blue-300 bg-white px-2 py-1 text-xs text-zinc-900 dark:border-blue-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>
              {copyError ? <p className="text-xs text-red-600 dark:text-red-400">{copyError}</p> : null}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectMode(false);
                    setSelectedIds(new Set());
                    setCopyError(null);
                  }}
                  className="rounded-md border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={submitCopy}
                  disabled={selectedIds.size === 0 || copying}
                  className="rounded-md bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500"
                >
                  {copying ? "Copying…" : `Copy to date (${selectedIds.size})`}
                </button>
              </div>
            </div>
          ) : null}

          {addOpen ? (
            <div className="space-y-2 rounded-md border border-zinc-200 bg-zinc-50 p-2 dark:border-zinc-700 dark:bg-zinc-800/50">
              <input
                autoFocus
                type="text"
                value={addDraft}
                onChange={(e) => setAddDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submitAdd();
                  if (e.key === "Escape") setAddOpen(false);
                }}
                placeholder="e.g. Finish the report"
                maxLength={500}
                className="w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
              />
              {addError ? <p className="text-xs text-red-600 dark:text-red-400">{addError}</p> : null}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="rounded-md border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={submitAdd}
                  disabled={!addDraft.trim()}
                  className="rounded-md bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500"
                >
                  Add
                </button>
              </div>
            </div>
          ) : null}

          {listQuery.isLoading ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>
          ) : listQuery.isError ? (
            <p className="text-sm text-red-700 dark:text-red-300">Could not load the list for this date.</p>
          ) : items.length === 0 ? (
            <p className="rounded-md border border-dashed border-zinc-300 bg-zinc-50/80 px-3 py-6 text-center text-sm text-zinc-600 dark:border-zinc-600 dark:bg-zinc-900/40 dark:text-zinc-400">
              No items yet{editable ? " — use Add to create your first one." : "."}
            </p>
          ) : visibleItems.length === 0 ? (
            <p className="rounded-md border border-dashed border-zinc-300 bg-zinc-50/80 px-3 py-6 text-center text-sm text-zinc-600 dark:border-zinc-600 dark:bg-zinc-900/40 dark:text-zinc-400">
              No items match &ldquo;{searchQuery.trim()}&rdquo;.
            </p>
          ) : (
            <ul className="divide-y divide-zinc-100 rounded-md border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-700">
              {visibleItems.map((item) =>
                editingItem?.id === item.id ? (
                  <li key={item.id} className="space-y-2 bg-zinc-50 px-3 py-2 dark:bg-zinc-800/50">
                    <input
                      autoFocus
                      type="text"
                      value={editDraftText}
                      onChange={(e) => setEditDraftText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") submitEdit();
                        if (e.key === "Escape") setEditingItem(null);
                      }}
                      maxLength={500}
                      className="w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                    <DatePicker
                      selected={isoToLocalDate(editDraftDate)}
                      onChange={(date: Date | null) => {
                        if (date) setEditDraftDate(localDateToIso(date));
                      }}
                      minDate={shiftDate(isoToLocalDate(todayIso), -7)}
                      maxDate={shiftDate(isoToLocalDate(todayIso), 7)}
                      dateFormat="yyyy-MM-dd"
                      popperPlacement="bottom-start"
                      popperContainer={DatePickerPortal}
                      className="w-full rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-900 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
                    />
                    {editError ? <p className="text-xs text-red-600 dark:text-red-400">{editError}</p> : null}
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingItem(null)}
                        className="rounded-md border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={submitEdit}
                        disabled={!editDraftText.trim()}
                        className="rounded-md bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500"
                      >
                        Save
                      </button>
                    </div>
                  </li>
                ) : (
                  <li
                    key={item.id}
                    ref={(el) => {
                      if (el) itemRefs.current.set(item.id, el);
                      else itemRefs.current.delete(item.id);
                    }}
                    onClick={() => {
                      if (selectMode) {
                        toggleSelected(item.id);
                        return;
                      }
                      if (!editable) return;
                      setToggleConfirm({ item, nextDone: !item.is_done });
                    }}
                    className={`flex items-center gap-2.5 px-3 py-2 ${
                      editable || selectMode ? "cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/60" : ""
                    } ${draggingId === item.id ? "opacity-50" : ""} ${
                      selectMode && selectedIds.has(item.id) ? "bg-blue-50 dark:bg-blue-950/30" : ""
                    }`}
                  >
                    {editable && !selectMode && !trimmedSearch ? (
                      <button
                        type="button"
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={handleDragPointerDown(item.id)}
                        onPointerMove={handleDragPointerMove}
                        onPointerUp={handleDragPointerUp}
                        onPointerCancel={handleDragPointerUp}
                        aria-label="Drag to reorder"
                        title="Drag to reorder"
                        className="shrink-0 touch-none rounded-md p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 active:cursor-grabbing dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                      >
                        <IconGrip className="h-4 w-4" />
                      </button>
                    ) : null}
                    <input
                      type="checkbox"
                      checked={selectMode ? selectedIds.has(item.id) : item.is_done}
                      disabled={!selectMode && !editable}
                      readOnly
                      className="pointer-events-none h-4 w-4 shrink-0 rounded border-zinc-300 text-blue-600 focus:ring-blue-500 disabled:cursor-not-allowed dark:border-zinc-600 dark:bg-zinc-900"
                    />
                    <span
                      className={`min-w-0 flex-1 break-words text-sm ${
                        item.is_done
                          ? "text-zinc-400 line-through dark:text-zinc-500"
                          : "text-zinc-800 dark:text-zinc-200"
                      }`}
                    >
                      {item.text}
                      {item.template_id ? (
                        <IconRepeat className="ml-1.5 inline-block h-3 w-3 text-blue-500 dark:text-blue-400" />
                      ) : null}
                    </span>
                    {!selectMode ? (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex shrink-0 items-center gap-0.5 rounded-md border border-zinc-200 bg-zinc-50 px-0.5 dark:border-zinc-700 dark:bg-zinc-800/60"
                      >
                        <button
                          type="button"
                          onClick={() => updateCount(item, item.count - 1)}
                          disabled={!editable || item.count <= 0}
                          aria-label="Decrease count"
                          title="Decrease count"
                          className="rounded p-1 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-800 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
                        >
                          <IconMinus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          step={1}
                          value={item.count}
                          disabled={!editable}
                          onChange={(e) => updateCount(item, parseInt(e.target.value, 10))}
                          onWheel={(e) => (e.target as HTMLInputElement).blur()}
                          className="w-9 bg-transparent text-center text-xs tabular-nums text-zinc-700 focus:outline-none disabled:cursor-not-allowed dark:text-zinc-200"
                        />
                        <button
                          type="button"
                          onClick={() => updateCount(item, item.count + 1)}
                          disabled={!editable}
                          aria-label="Increase count"
                          title="Increase count"
                          className="rounded p-1 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-800 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
                        >
                          <IconPlus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : null}
                    {editable && !selectMode ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          startEdit(item);
                        }}
                        aria-label="Edit item"
                        title="Edit"
                        className="shrink-0 rounded-md p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                      >
                        <IconPencil className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                    {editable && !selectMode ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteConfirm(item);
                        }}
                        aria-label="Delete item"
                        title="Delete"
                        className="shrink-0 rounded-md p-1 text-zinc-400 hover:bg-red-100 hover:text-red-700 dark:hover:bg-red-900/40 dark:hover:text-red-300"
                      >
                        <IconTrash className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </li>
                )
              )}
            </ul>
          )}
        </div>
        ) : (
        <div className="space-y-3">
          {recurError ? (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200">
              {recurError}
            </p>
          ) : null}
          {mutationError ? (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200">
              {mutationError}
            </p>
          ) : null}

          {recurAddOpen ? (
            <div className="space-y-2 rounded-md border border-zinc-200 bg-zinc-50 p-2 dark:border-zinc-700 dark:bg-zinc-800/50">
              <input
                autoFocus
                type="text"
                value={recurDraftText}
                onChange={(e) => setRecurDraftText(e.target.value)}
                placeholder="e.g. Take vitamins"
                maxLength={500}
                className="w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
              />
              <div className="flex flex-wrap gap-1.5">
                {DAY_OPTIONS.map((d) => (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => toggleRecurDraftDay(d.key)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                      recurDraftDays.includes(d.key)
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-zinc-300 bg-white text-zinc-700 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-200"
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRecurAddOpen(false)}
                  className="rounded-md border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={submitAddRecurring}
                  disabled={!recurDraftText.trim() || recurDraftDays.length === 0}
                  className="rounded-md bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500"
                >
                  Add
                </button>
              </div>
            </div>
          ) : null}

          {templatesQuery.isLoading ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>
          ) : templates.length === 0 ? (
            <p className="rounded-md border border-dashed border-zinc-300 bg-zinc-50/80 px-3 py-6 text-center text-sm text-zinc-600 dark:border-zinc-600 dark:bg-zinc-900/40 dark:text-zinc-400">
              No recurring items yet — use &ldquo;Add recurring&rdquo; to create one.
            </p>
          ) : (
            <ul className="divide-y divide-zinc-100 rounded-md border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-700">
              {templates.map((template) =>
                editingTemplate?.id === template.id ? (
                  <li key={template.id} className="space-y-2 bg-zinc-50 px-3 py-2 dark:bg-zinc-800/50">
                    <input
                      autoFocus
                      type="text"
                      value={editTemplateDraftText}
                      onChange={(e) => setEditTemplateDraftText(e.target.value)}
                      maxLength={500}
                      className="w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {DAY_OPTIONS.map((d) => (
                        <button
                          key={d.key}
                          type="button"
                          onClick={() => toggleEditTemplateDay(d.key)}
                          className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                            editTemplateDraftDays.includes(d.key)
                              ? "border-blue-600 bg-blue-600 text-white"
                              : "border-zinc-300 bg-white text-zinc-700 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-200"
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                    {editTemplateError ? (
                      <p className="text-xs text-red-600 dark:text-red-400">{editTemplateError}</p>
                    ) : null}
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingTemplate(null)}
                        className="rounded-md border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={submitEditTemplate}
                        disabled={!editTemplateDraftText.trim() || editTemplateDraftDays.length === 0}
                        className="rounded-md bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500"
                      >
                        Save
                      </button>
                    </div>
                  </li>
                ) : (
                  <li key={template.id} className="flex items-start gap-2.5 px-3 py-2">
                    <IconRepeat className="mt-0.5 h-4 w-4 shrink-0 text-blue-500 dark:text-blue-400" />
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm text-zinc-800 dark:text-zinc-200">{template.text}</p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {DAY_OPTIONS.filter((d) => template.days.includes(d.key))
                          .map((d) => d.label)
                          .join(", ")}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => startEditTemplate(template)}
                      aria-label="Edit recurring item"
                      title="Edit"
                      className="shrink-0 rounded-md p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                    >
                      <IconPencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTemplateConfirm(template)}
                      aria-label="Delete recurring item"
                      title="Delete"
                      className="shrink-0 rounded-md p-1 text-zinc-400 hover:bg-red-100 hover:text-red-700 dark:hover:bg-red-900/40 dark:hover:text-red-300"
                    >
                      <IconTrash className="h-3.5 w-3.5" />
                    </button>
                  </li>
                )
              )}
            </ul>
          )}
        </div>
        )}
      </RightDrawer>

      <Dialog
        isOpen={toggleConfirm !== null}
        onClose={() => setToggleConfirm(null)}
        title={toggleConfirm?.nextDone ? "Mark as done" : "Mark as not done"}
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            {toggleConfirm?.nextDone ? "Mark" : "Unmark"}{" "}
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">{toggleConfirm?.item.text}</span> as{" "}
            {toggleConfirm?.nextDone ? "done" : "not done"}?
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setToggleConfirm(null)}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmToggle}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 dark:bg-blue-500"
            >
              Confirm
            </button>
          </div>
        </div>
      </Dialog>

      <Dialog
        isOpen={deleteConfirm !== null}
        onClose={() => setDeleteConfirm(null)}
        title="Delete item"
        size="sm"
        variant="danger"
      >
        <div className="space-y-4">
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            Delete <span className="font-semibold text-zinc-900 dark:text-zinc-100">{deleteConfirm?.text}</span>?
            This can&apos;t be undone.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteConfirm(null)}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmDelete}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 dark:bg-red-500"
            >
              Delete
            </button>
          </div>
        </div>
      </Dialog>

      <Dialog
        isOpen={deleteTemplateConfirm !== null}
        onClose={() => setDeleteTemplateConfirm(null)}
        title="Delete recurring item"
        size="sm"
        variant="danger"
      >
        <div className="space-y-4">
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            Stop creating{" "}
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">{deleteTemplateConfirm?.text}</span>{" "}
            on new days? Items already created from it are kept.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTemplateConfirm(null)}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmDeleteTemplate}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 dark:bg-red-500"
            >
              Delete
            </button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
