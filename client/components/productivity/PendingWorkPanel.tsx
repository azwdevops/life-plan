"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, memo } from "react";
import { createPortal } from "react-dom";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { Dialog } from "@/components/Dialog";
import { RightDrawer } from "@/components/RightDrawer";
import {
  addPendingCategory,
  addPendingItem,
  computePendingDurationDays,
  createEmptyPendingWorkStore,
  isPendingCategoryNameTaken,
  isPendingItemTitleTakenInCategory,
  loadPendingWorkStore,
  removePendingCategory,
  removePendingItem,
  renamePendingCategory,
  renamePendingItem,
  savePendingWorkStore,
  savePendingWorkVisibility,
  setAllCategoriesVisible,
  setPendingItemStatus,
  toggleVisibleCategory,
  type PendingWorkStatus,
  type PendingWorkStore,
} from "@/lib/pending-work-storage";
import {
  deletePendingCategory,
  deletePendingItem,
  fetchPendingWorkStore,
  patchPendingCategory,
  patchPendingItem,
  patchPendingItemStatus,
  postPendingCategory,
  postPendingItem,
} from "@/lib/api/pending-work";
import { useAuth } from "@/lib/hooks/use-auth";

const STATUS_FILTERS: Array<{ value: PendingWorkStatus | "all"; label: string }> = [
  { value: "pending", label: "Pending" },
  { value: "ongoing", label: "Ongoing" },
  { value: "completed", label: "Completed" },
  { value: "all", label: "All" },
];

const STATUS_LABELS: Record<PendingWorkStatus, string> = {
  pending: "Pending",
  ongoing: "Ongoing",
  completed: "Completed",
};

function formatPendingDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

/** Calendar-day timestamp (ignores time-of-day) so same-day stage dates compare as equal, not "before". */
function dayStart(d: Date): number {
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
}

function IconMenuAlt({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 17 17" fill="currentColor" aria-hidden>
      <path d="M16 2v2h-11v-2h11zM5 9h11v-2h-11v2zM5 14h11v-2h-11v2zM2 2c-0.552 0-1 0.447-1 1s0.448 1 1 1 1-0.447 1-1-0.448-1-1-1zM2 7c-0.552 0-1 0.447-1 1s0.448 1 1 1 1-0.447 1-1-0.448-1-1-1zM2 12c-0.552 0-1 0.447-1 1s0.448 1 1 1 1-0.447 1-1-0.448-1-1-1z" />
    </svg>
  );
}

function PendingBoardMenu({
  onEditName,
  onAddItem,
  onHide,
  onDelete,
}: {
  onEditName: () => void;
  onAddItem: () => void;
  onHide: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [menuFixed, setMenuFixed] = useState<{ top: number; right: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const updateMenuPosition = useCallback(() => {
    const el = buttonRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const offset = { x: 0, y: 0 };
    setMenuFixed({
      top: r.bottom + 4 + offset.y,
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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="flex justify-end" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Board actions"
        onClick={() => setOpen((o) => !o)}
        className="shrink-0 rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-200/90 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
      >
        <IconMenuAlt className="h-5 w-5" />
      </button>
      {open && menuFixed ? (
        <ul
          className="fixed z-80 min-w-36 rounded-lg border border-zinc-200 bg-white py-1 text-sm shadow-lg dark:border-zinc-600 dark:bg-zinc-900"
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
                onEditName();
              }}
            >
              Edit name
            </button>
          </li>
          <li role="none">
            <button
              type="button"
              role="menuitem"
              className="w-full px-3 py-2 text-left text-zinc-800 hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-800"
              onClick={() => {
                setOpen(false);
                onAddItem();
              }}
            >
              Add item
            </button>
          </li>
          <li role="none">
            <button
              type="button"
              role="menuitem"
              className="w-full px-3 py-2 text-left text-zinc-800 hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-800"
              onClick={() => {
                setOpen(false);
                onHide();
              }}
            >
              Hide board
            </button>
          </li>
          <li role="none">
            <button
              type="button"
              role="menuitem"
              className="w-full px-3 py-2 text-left text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
              onClick={() => {
                setOpen(false);
                onDelete();
              }}
            >
              Delete board
            </button>
          </li>
        </ul>
      ) : null}
    </div>
  );
}

function PendingItemMenu({ onEdit, onRemove }: { onEdit: () => void; onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  const [menuFixed, setMenuFixed] = useState<{ top: number; right: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const updateMenuPosition = useCallback(() => {
    const el = buttonRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const offset = { x: 0, y: 0 };
    setMenuFixed({
      top: r.bottom + 4 + offset.y,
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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="flex justify-end" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Item actions"
        onClick={() => setOpen((o) => !o)}
        className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
      >
        <IconMenuAlt className="h-4 w-4" />
      </button>
      {open && menuFixed ? (
        <ul
          className="fixed z-80 min-w-32 rounded-lg border border-zinc-200 bg-white py-1 text-sm shadow-lg dark:border-zinc-600 dark:bg-zinc-900"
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
                onRemove();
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

export const PendingWorkPanel = memo(function PendingWorkPanel() {
  const { token } = useAuth();
  const [store, setStore] = useState<PendingWorkStore>(() =>
    token ? createEmptyPendingWorkStore() : loadPendingWorkStore()
  );
  /** loading | error only used when syncing from API (authenticated). */
  const [remoteInit, setRemoteInit] = useState<"loading" | "ready" | "error">(() =>
    token ? "loading" : "ready"
  );
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [itemDrawerOpen, setItemDrawerOpen] = useState(false);
  const [itemDrawerEditingId, setItemDrawerEditingId] = useState<string | null>(null);
  const [itemStatusDraft, setItemStatusDraft] = useState<PendingWorkStatus>("pending");
  const [itemPendingSinceDraft, setItemPendingSinceDraft] = useState<Date>(() => new Date());
  const [itemOngoingSinceDraft, setItemOngoingSinceDraft] = useState<Date | null>(null);
  const [itemCompletedOnDraft, setItemCompletedOnDraft] = useState<Date | null>(null);
  const [statusFilter, setStatusFilter] = useState<PendingWorkStatus | "all">("pending");
  const [boardSearchByCategory, setBoardSearchByCategory] = useState<Record<string, string>>({});
  const [removeItemConfirm, setRemoveItemConfirm] = useState<{ id: string; title: string } | null>(null);
  const [removeCategoryConfirm, setRemoveCategoryConfirm] = useState<{
    id: string;
    name: string;
    itemCount: number;
  } | null>(null);
  const [deleteCategoryPassword, setDeleteCategoryPassword] = useState("");
  const [deleteCategoryError, setDeleteCategoryError] = useState<string | null>(null);
  const [isDeletingCategory, setIsDeletingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [itemCategoryId, setItemCategoryId] = useState("");
  const [itemTitle, setItemTitle] = useState("");
  const [itemCategorySearch, setItemCategorySearch] = useState("");
  const [itemCategoryComboOpen, setItemCategoryComboOpen] = useState(false);
  const itemCategoryComboRef = useRef<HTMLDivElement>(null);
  const itemCategoryListPortalRef = useRef<HTMLDivElement>(null);
  const itemComboInputRef = useRef<HTMLInputElement>(null);
  const [itemComboListLayout, setItemComboListLayout] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);
  const [categorySearch, setCategorySearch] = useState("");
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const categoryPickerRef = useRef<HTMLDivElement>(null);
  const categoryTriggerRef = useRef<HTMLInputElement>(null);
  const [categoryMenuLayout, setCategoryMenuLayout] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);

  const updateCategoryMenuLayout = useCallback(() => {
    const btn = categoryTriggerRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const gap = 6;
    const edge = 8;
    const width = Math.min(r.width, window.innerWidth - edge * 2);
    const left = Math.min(Math.max(edge, r.left), window.innerWidth - width - edge);
    const top = r.bottom + gap;
    const maxHeight = Math.max(200, window.innerHeight - top - edge);
    setCategoryMenuLayout({ top, left, width, maxHeight });
  }, []);

  useLayoutEffect(() => {
    if (!categoryDropdownOpen) {
      setCategoryMenuLayout(null);
      return;
    }
    updateCategoryMenuLayout();
    const onReposition = () => updateCategoryMenuLayout();
    window.addEventListener("resize", onReposition);
    document.addEventListener("scroll", onReposition, true);
    return () => {
      window.removeEventListener("resize", onReposition);
      document.removeEventListener("scroll", onReposition, true);
    };
  }, [categoryDropdownOpen, updateCategoryMenuLayout]);

  useEffect(() => {
    if (!categoryDropdownOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const el = categoryPickerRef.current;
      if (el && !el.contains(e.target as Node)) setCategoryDropdownOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCategoryDropdownOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [categoryDropdownOpen]);

  useEffect(() => {
    if (!categoryDropdownOpen) setCategorySearch("");
  }, [categoryDropdownOpen]);

  useEffect(() => {
    if (!token) {
      setStore(loadPendingWorkStore());
      setRemoteInit("ready");
      return;
    }
    let cancelled = false;
    setRemoteInit("loading");
    fetchPendingWorkStore(token)
      .then((s) => {
        if (!cancelled) {
          setStore(s);
          setRemoteInit("ready");
        }
      })
      .catch(() => {
        if (!cancelled) setRemoteInit("error");
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const updateStoreLocal = useCallback((fn: (s: PendingWorkStore) => PendingWorkStore) => {
    setStore((prev) => {
      const next = fn(prev);
      savePendingWorkStore(next);
      return next;
    });
  }, []);

  const toggleCategoryVisible = useCallback(
    (categoryId: string) => {
      if (!token) {
        updateStoreLocal((s) => toggleVisibleCategory(s, categoryId));
        return;
      }
      setStore((prev) => {
        const next = toggleVisibleCategory(prev, categoryId);
        savePendingWorkVisibility(next.visibleCategoryIds);
        return next;
      });
      setMutationError(null);
    },
    [token, updateStoreLocal]
  );

  const setAllBoardsVisible = useCallback(
    (visible: boolean) => {
      if (!token) {
        updateStoreLocal((s) => setAllCategoriesVisible(s, visible));
        return;
      }
      setStore((prev) => {
        const next = setAllCategoriesVisible(prev, visible);
        savePendingWorkVisibility(next.visibleCategoryIds);
        return next;
      });
      setMutationError(null);
    },
    [token, updateStoreLocal]
  );

  const visibleCategories = useMemo(() => {
    const vis = new Set(store.visibleCategoryIds);
    return store.categories.filter((c) => vis.has(c.id));
  }, [store.categories, store.visibleCategoryIds]);

  const itemsByCategory = useMemo(() => {
    const m = new Map<string, typeof store.items>();
    for (const c of store.categories) {
      m.set(c.id, []);
    }
    for (const it of store.items) {
      const list = m.get(it.categoryId);
      if (list) list.push(it);
    }
    return m;
  }, [store.categories, store.items]);

  const filteredCategoriesForPicker = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    if (!q) return store.categories;
    return store.categories.filter((c) => c.name.toLowerCase().includes(q));
  }, [store.categories, categorySearch]);

  const filteredCategoriesForItemDialog = useMemo(() => {
    const q = itemCategorySearch.trim().toLowerCase();
    if (!q) return store.categories;
    return store.categories.filter((c) => c.name.toLowerCase().includes(q));
  }, [store.categories, itemCategorySearch]);

  useEffect(() => {
    if (!itemDrawerOpen) {
      setItemCategorySearch("");
      setItemCategoryComboOpen(false);
      setItemComboListLayout(null);
    }
  }, [itemDrawerOpen]);

  useLayoutEffect(() => {
    if (!itemCategoryComboOpen) {
      setItemComboListLayout(null);
      return;
    }
    const measure = () => {
      const el = itemComboInputRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setItemComboListLayout({
        top: r.bottom + 4,
        left: r.left,
        width: r.width,
        maxHeight: Math.max(120, window.innerHeight - r.bottom - 12),
      });
    };
    measure();
    window.addEventListener("resize", measure);
    document.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      document.removeEventListener("scroll", measure, true);
    };
  }, [itemCategoryComboOpen]);

  useEffect(() => {
    if (!itemCategoryComboOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (itemCategoryComboRef.current?.contains(t)) return;
      if (itemCategoryListPortalRef.current?.contains(t)) return;
      setItemCategoryComboOpen(false);
      setItemCategorySearch("");
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [itemCategoryComboOpen]);

  const openAddItem = () => {
    setItemDrawerEditingId(null);
    setItemCategoryId(store.categories[0]?.id ?? "");
    setItemTitle("");
    setItemStatusDraft("pending");
    setItemPendingSinceDraft(new Date());
    setItemOngoingSinceDraft(null);
    setItemCompletedOnDraft(null);
    setItemCategoryComboOpen(false);
    setItemCategorySearch("");
    setItemDrawerOpen(true);
  };

  const openAddItemForBoard = (categoryId: string) => {
    setItemDrawerEditingId(null);
    setItemCategoryId(categoryId);
    setItemTitle("");
    setItemStatusDraft("pending");
    setItemPendingSinceDraft(new Date());
    setItemOngoingSinceDraft(null);
    setItemCompletedOnDraft(null);
    setItemCategoryComboOpen(false);
    setItemCategorySearch("");
    setItemDrawerOpen(true);
  };

  const openEditItem = (item: {
    id: string;
    categoryId: string;
    title: string;
    status: PendingWorkStatus;
    createdAt: string;
    ongoingAt: string | null;
    completedAt: string | null;
  }) => {
    setEditingBoardCategoryId(null);
    setItemDrawerEditingId(item.id);
    setItemCategoryId(item.categoryId);
    setItemTitle(item.title);
    setItemStatusDraft(item.status);
    setItemPendingSinceDraft(new Date(item.createdAt));
    setItemOngoingSinceDraft(item.ongoingAt ? new Date(item.ongoingAt) : null);
    setItemCompletedOnDraft(item.completedAt ? new Date(item.completedAt) : null);
    setItemCategoryComboOpen(false);
    setItemCategorySearch("");
    setItemDrawerOpen(true);
  };

  const selectedItemCategoryName = useMemo(
    () => store.categories.find((c) => c.id === itemCategoryId)?.name ?? "",
    [store.categories, itemCategoryId]
  );

  const [editingBoardCategoryId, setEditingBoardCategoryId] = useState<string | null>(null);
  const [editingBoardNameDraft, setEditingBoardNameDraft] = useState("");
  const boardTitleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editingBoardCategoryId || !boardTitleInputRef.current) return;
    boardTitleInputRef.current.focus();
    boardTitleInputRef.current.select();
  }, [editingBoardCategoryId]);

  const commitBoardRename = (categoryId: string) => {
    const t = editingBoardNameDraft.trim();
    setEditingBoardCategoryId(null);
    if (!t) return;
    if (!token) {
      updateStoreLocal((s) => renamePendingCategory(s, categoryId, t));
      return;
    }
    void (async () => {
      try {
        const row = await patchPendingCategory(token, categoryId, t);
        setStore((prev) => ({
          ...prev,
          categories: prev.categories.map((c) => (c.id === row.id ? { ...c, name: row.name } : c)),
        }));
        setMutationError(null);
      } catch {
        setMutationError("Could not save the board name.");
      }
    })();
  };

  const cancelBoardRename = () => {
    setEditingBoardCategoryId(null);
    setEditingBoardNameDraft("");
  };

  const handleStatusChange = (
    itemId: string,
    nextStatus: PendingWorkStatus,
    dates?: { ongoingAt?: string; completedAt?: string }
  ) => {
    if (!token) {
      updateStoreLocal((s) => setPendingItemStatus(s, itemId, nextStatus, dates));
      return Promise.resolve();
    }
    return (async () => {
      try {
        const row = await patchPendingItemStatus(token, itemId, nextStatus, dates);
        setStore((prev) => ({
          ...prev,
          items: prev.items.map((i) =>
            i.id === row.id
              ? {
                  ...i,
                  status: row.status,
                  createdAt: row.created_at,
                  ongoingAt: row.ongoing_at,
                  completedAt: row.completed_at,
                }
              : i
          ),
        }));
        setMutationError(null);
      } catch (err) {
        setMutationError(err instanceof Error ? err.message : "Could not update the status.");
      }
    })();
  };

  const submitCategory = () => {
    const name = newCategoryName.trim();
    if (!name) return;
    if (!token) {
      if (isPendingCategoryNameTaken(store, name)) {
        setMutationError("A category with this name already exists.");
        return;
      }
      updateStoreLocal((s) => addPendingCategory(s, name));
      setNewCategoryName("");
      setCategoryDialogOpen(false);
      setMutationError(null);
      return;
    }
    void (async () => {
      try {
        const res = await postPendingCategory(token, name);
        setStore((prev) => {
          const nextVisible = prev.visibleCategoryIds.includes(res.category.id)
            ? prev.visibleCategoryIds
            : [...prev.visibleCategoryIds, res.category.id];
          savePendingWorkVisibility(nextVisible);
          return {
            ...prev,
            categories: [...prev.categories, { id: res.category.id, name: res.category.name }],
            visibleCategoryIds: nextVisible,
          };
        });
        setNewCategoryName("");
        setCategoryDialogOpen(false);
        setMutationError(null);
      } catch (err) {
        setMutationError(err instanceof Error ? err.message : "Could not create the category.");
      }
    })();
  };

  const submitItem = () => {
    const title = itemTitle.trim();
    if (!title) return;
    const pendingSinceIso = itemPendingSinceDraft.toISOString();

    if (itemDrawerEditingId) {
      const itemId = itemDrawerEditingId;
      if (itemOngoingSinceDraft && dayStart(itemOngoingSinceDraft) < dayStart(itemPendingSinceDraft)) {
        setMutationError("Ongoing date cannot be before the pending date.");
        return;
      }
      if (itemCompletedOnDraft) {
        const ongoingFloor = itemOngoingSinceDraft ?? itemPendingSinceDraft;
        if (dayStart(itemCompletedOnDraft) < dayStart(ongoingFloor)) {
          setMutationError("Completed date cannot be before the ongoing date.");
          return;
        }
      }
      const statusDates = {
        ongoingAt: itemOngoingSinceDraft ? itemOngoingSinceDraft.toISOString() : undefined,
        completedAt: itemCompletedOnDraft ? itemCompletedOnDraft.toISOString() : undefined,
      };
      if (!token) {
        if (isPendingItemTitleTakenInCategory(store, itemCategoryId, title, itemId)) {
          setMutationError("An item with this title already exists in this category.");
          return;
        }
        updateStoreLocal((s) => {
          const renamed = renamePendingItem(s, itemId, title, pendingSinceIso);
          return setPendingItemStatus(renamed, itemId, itemStatusDraft, statusDates);
        });
        setItemDrawerOpen(false);
        setMutationError(null);
        return;
      }
      void (async () => {
        try {
          const row = await patchPendingItem(token, itemId, title, pendingSinceIso);
          setStore((prev) => ({
            ...prev,
            items: prev.items.map((i) =>
              i.id === row.id
                ? {
                    ...i,
                    title: row.title,
                    categoryId: row.category_id,
                    status: row.status,
                    createdAt: row.created_at,
                    ongoingAt: row.ongoing_at,
                    completedAt: row.completed_at,
                  }
                : i
            ),
          }));
          await handleStatusChange(itemId, itemStatusDraft, statusDates);
          setItemDrawerOpen(false);
          setMutationError(null);
        } catch (err) {
          setMutationError(err instanceof Error ? err.message : "Could not save the item.");
        }
      })();
      return;
    }

    if (!itemCategoryId) return;
    if (!token) {
      if (isPendingItemTitleTakenInCategory(store, itemCategoryId, title)) {
        setMutationError("An item with this title already exists in this category.");
        return;
      }
      updateStoreLocal((s) => addPendingItem(s, itemCategoryId, title, pendingSinceIso));
      setItemTitle("");
      setItemDrawerOpen(false);
      setMutationError(null);
      return;
    }
    void (async () => {
      try {
        const row = await postPendingItem(token, itemCategoryId, title, pendingSinceIso);
        setStore((prev) => ({
          ...prev,
          items: [
            ...prev.items,
            {
              id: row.id,
              categoryId: row.category_id,
              title: row.title,
              note: "",
              status: row.status,
              createdAt: row.created_at,
              ongoingAt: row.ongoing_at,
              completedAt: row.completed_at,
            },
          ],
        }));
        setItemTitle("");
        setItemDrawerOpen(false);
        setMutationError(null);
      } catch (err) {
        setMutationError(err instanceof Error ? err.message : "Could not create the item.");
      }
    })();
  };

  const retryLoadRemote = () => {
    if (!token) return;
    setRemoteInit("loading");
    void fetchPendingWorkStore(token)
      .then((s) => {
        setStore(s);
        setRemoteInit("ready");
        setMutationError(null);
      })
      .catch(() => setRemoteInit("error"));
  };

  if (token && remoteInit === "loading") {
    return (
      <div className="flex min-h-[200px] items-center justify-center text-sm text-zinc-500 dark:text-zinc-400">
        Loading pending work…
      </div>
    );
  }

  if (token && remoteInit === "error") {
    return (
      <div className="space-y-4 rounded-xl border border-red-200 bg-red-50/80 px-4 py-6 text-center dark:border-red-900/60 dark:bg-red-950/40">
        <p className="text-sm text-red-800 dark:text-red-200">Could not load pending work from the server.</p>
        <button
          type="button"
          onClick={retryLoadRemote}
          className="rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 dark:bg-red-600 dark:hover:bg-red-500"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 space-y-6">
      {mutationError ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100">
          {mutationError}
        </p>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        {store.categories.length > 0 ? (
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setAllBoardsVisible(true)}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
            >
              Show all
            </button>
            <span className="text-zinc-300 dark:text-zinc-600" aria-hidden>
              |
            </span>
            <button
              type="button"
              onClick={() => setAllBoardsVisible(false)}
              className="text-xs font-medium text-zinc-600 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            >
              Hide all
            </button>
          </div>
        ) : null}
        {store.categories.length > 0 ? (
          <div ref={categoryPickerRef} className="relative w-full sm:w-64">
            <input
              ref={categoryTriggerRef}
              id="pending-category-combo"
              type="text"
              role="combobox"
              aria-expanded={categoryDropdownOpen}
              aria-haspopup="listbox"
              aria-controls="pending-category-listbox"
              autoComplete="off"
              value={categorySearch}
              placeholder="Categories"
              onChange={(e) => {
                setCategorySearch(e.target.value);
                if (!categoryDropdownOpen) setCategoryDropdownOpen(true);
              }}
              onFocus={() => setCategoryDropdownOpen(true)}
              onClick={() => setCategoryDropdownOpen(true)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && categoryDropdownOpen) {
                  e.stopPropagation();
                  setCategoryDropdownOpen(false);
                }
              }}
              className="w-full rounded-lg border border-zinc-300 bg-white py-2 pl-3 pr-9 text-sm text-zinc-900 placeholder:text-zinc-400 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
            />
            <svg
              className={`pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500 transition-transform dark:text-zinc-400 ${categoryDropdownOpen ? "rotate-180" : ""}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
            {categoryDropdownOpen && categoryMenuLayout ? (
              <div
                className="fixed z-80 flex flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white py-1 shadow-xl ring-1 ring-black/5 dark:border-zinc-600 dark:bg-zinc-900 dark:ring-white/10"
                style={{
                  top: categoryMenuLayout.top,
                  left: categoryMenuLayout.left,
                  width: categoryMenuLayout.width,
                  maxHeight: categoryMenuLayout.maxHeight,
                }}
              >
                <div
                  id="pending-category-listbox"
                  className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
                  role="listbox"
                  aria-label="Categories — click to toggle board visibility"
                  aria-multiselectable="true"
                >
                  {filteredCategoriesForPicker.length === 0 ? (
                    <p className="px-3 py-4 text-center text-sm text-zinc-500 dark:text-zinc-400">
                      No categories match.
                    </p>
                  ) : (
                    filteredCategoriesForPicker.map((c) => {
                      const active = store.visibleCategoryIds.includes(c.id);
                      return (
                        <div
                          key={c.id}
                          className={[
                            "flex w-full items-stretch border-b border-zinc-100 last:border-b-0 dark:border-zinc-700",
                            active ? "bg-blue-100 dark:bg-blue-950/50" : "",
                          ].join(" ")}
                        >
                          <button
                            type="button"
                            role="option"
                            aria-selected={active}
                            onClick={() => toggleCategoryVisible(c.id)}
                            className={[
                              "min-w-0 flex-1 px-3 py-2.5 text-left text-sm transition-colors",
                              active
                                ? "font-medium text-blue-950 ring-2 ring-inset ring-blue-500/40 dark:text-blue-100 dark:ring-blue-400/50"
                                : "text-zinc-800 hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-800/80",
                            ].join(" ")}
                          >
                            <span className="block truncate">{c.name}</span>
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
        <label className="sr-only" htmlFor="pending-status-filter">
          Filter by status
        </label>
        <select
          id="pending-status-filter"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as PendingWorkStatus | "all")}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
        >
          {STATUS_FILTERS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setNewCategoryName("");
              setCategoryDialogOpen(true);
            }}
            className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 shadow-sm transition hover:bg-zinc-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
          >
            Add category
          </button>
          <button
            type="button"
            onClick={openAddItem}
            disabled={store.categories.length === 0}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600"
          >
            Add item
          </button>
        </div>
      </div>
      {store.categories.length === 0 ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          {token
            ? "Add a category first, then add items. Your boards are saved to your account."
            : "Add a category first, then add items. Everything is saved in your browser."}
        </p>
      ) : null}

      {store.categories.length > 0 && visibleCategories.length === 0 ? (
        <p className="text-sm text-amber-800 dark:text-amber-200/90">
          No columns selected. Open Categories and activate at least one to see boards.
        </p>
      ) : null}

      {visibleCategories.length > 0 ? (
        <div className="overflow-x-auto pb-2">
          <div className="flex gap-4" style={{ width: "max-content" }}>
            {visibleCategories.map((cat) => {
              const allColumnItems = itemsByCategory.get(cat.id) ?? [];
              const boardSearch = boardSearchByCategory[cat.id] ?? "";
              const boardSearchQuery = boardSearch.trim().toLowerCase();
              const columnItems = allColumnItems
                .filter((it) => statusFilter === "all" || it.status === statusFilter)
                .filter((it) => !boardSearchQuery || it.title.toLowerCase().includes(boardSearchQuery));
              return (
                <div
                  key={cat.id}
                  className="flex w-[280px] shrink-0 flex-col rounded-xl border border-zinc-200 bg-zinc-100/80 dark:border-zinc-700 dark:bg-zinc-900/50 sm:w-[300px]"
                >
                  <div className="flex flex-col gap-1.5 border-b border-zinc-200 px-3 py-2.5 dark:border-zinc-700">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        {editingBoardCategoryId === cat.id ? (
                          <input
                            ref={boardTitleInputRef}
                            value={editingBoardNameDraft}
                            onChange={(e) => setEditingBoardNameDraft(e.target.value)}
                            onBlur={() => commitBoardRename(cat.id)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                commitBoardRename(cat.id);
                              }
                              if (e.key === "Escape") {
                                e.preventDefault();
                                cancelBoardRename();
                              }
                            }}
                            className="w-full rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm font-semibold text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
                            aria-label="Board name"
                          />
                        ) : (
                          <h3 className="min-w-0 truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {cat.name}
                          </h3>
                        )}
                      </div>
                      <PendingBoardMenu
                        onEditName={() => {
                          setEditingBoardCategoryId(cat.id);
                          setEditingBoardNameDraft(cat.name);
                        }}
                        onAddItem={() => openAddItemForBoard(cat.id)}
                        onHide={() => toggleCategoryVisible(cat.id)}
                        onDelete={() =>
                          setRemoveCategoryConfirm({
                            id: cat.id,
                            name: cat.name,
                            itemCount: allColumnItems.length,
                          })
                        }
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <p className="shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
                        {allColumnItems.length} {allColumnItems.length === 1 ? "item" : "items"}
                      </p>
                      <label className="sr-only" htmlFor={`pending-board-search-${cat.id}`}>
                        Search items in {cat.name}
                      </label>
                      <input
                        id={`pending-board-search-${cat.id}`}
                        type="search"
                        value={boardSearch}
                        onChange={(e) =>
                          setBoardSearchByCategory((prev) => ({ ...prev, [cat.id]: e.target.value }))
                        }
                        placeholder="Search items…"
                        className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
                      />
                    </div>
                  </div>
                  <div className="flex max-h-[min(70vh,520px)] flex-col gap-2 overflow-y-auto p-2 [scrollbar-width:thin] [scrollbar-color:#a1a1aa_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-zinc-300 dark:[&::-webkit-scrollbar-thumb]:bg-zinc-600">
                    {columnItems.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-zinc-300/80 px-2 py-6 text-center text-xs text-zinc-500 dark:border-zinc-600 dark:text-zinc-500">
                        No items yet
                      </p>
                    ) : (
                      columnItems.map((it) => {
                        const durationDays = computePendingDurationDays(it.ongoingAt, it.completedAt);
                        return (
                          <div
                            key={it.id}
                            className="group relative rounded-lg border border-zinc-200 bg-white p-3 shadow-sm dark:border-zinc-600 dark:bg-zinc-800"
                          >
                            <div className="absolute right-2 top-2">
                              <PendingItemMenu
                                onEdit={() => openEditItem(it)}
                                onRemove={() => setRemoveItemConfirm({ id: it.id, title: it.title })}
                              />
                            </div>
                            <p className="whitespace-pre-wrap pr-8 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                              {it.title}
                            </p>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <span
                                className={[
                                  "rounded-full px-2 py-0.5 text-xs font-medium",
                                  it.status === "completed"
                                    ? "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300"
                                    : it.status === "ongoing"
                                      ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                                      : "bg-zinc-200 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-300",
                                ].join(" ")}
                              >
                                {STATUS_LABELS[it.status]}
                              </span>
                              <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
                                Pending since {formatPendingDate(it.createdAt)}
                                {it.ongoingAt ? ` · Started ${formatPendingDate(it.ongoingAt)}` : ""}
                                {it.completedAt ? ` · Completed ${formatPendingDate(it.completedAt)}` : ""}
                                {it.status === "completed" && durationDays !== null
                                  ? ` · Took ${durationDays} ${durationDays === 1 ? "day" : "days"}`
                                  : ""}
                              </p>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <Dialog
        isOpen={removeCategoryConfirm !== null}
        onClose={() => {
          setRemoveCategoryConfirm(null);
          setDeleteCategoryPassword("");
          setDeleteCategoryError(null);
        }}
        title="Delete board"
        size="sm"
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!removeCategoryConfirm) return;
            const catId = removeCategoryConfirm.id;
            if (!token) {
              setRemoveCategoryConfirm(null);
              setEditingBoardCategoryId((cur) => (cur === catId ? null : cur));
              setRemoveItemConfirm(null);
              updateStoreLocal((s) => removePendingCategory(s, catId));
              return;
            }
            if (!deleteCategoryPassword) return;
            setDeleteCategoryError(null);
            setIsDeletingCategory(true);
            void (async () => {
              try {
                await deletePendingCategory(token, catId, deleteCategoryPassword);
                setRemoveCategoryConfirm(null);
                setDeleteCategoryPassword("");
                setEditingBoardCategoryId((cur) => (cur === catId ? null : cur));
                setRemoveItemConfirm(null);
                setStore((prev) => {
                  const next = removePendingCategory(prev, catId);
                  savePendingWorkVisibility(next.visibleCategoryIds);
                  return next;
                });
                setMutationError(null);
              } catch (err) {
                setDeleteCategoryError(err instanceof Error ? err.message : "Could not delete the board.");
              } finally {
                setIsDeletingCategory(false);
              }
            })();
          }}
        >
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            {removeCategoryConfirm && removeCategoryConfirm.itemCount > 0 ? (
              <>
                Delete board{" "}
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {removeCategoryConfirm.name}
                </span>{" "}
                and {removeCategoryConfirm.itemCount}{" "}
                {removeCategoryConfirm.itemCount === 1 ? "item" : "items"}? This cannot be undone.
              </>
            ) : (
              <>
                Delete board{" "}
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {removeCategoryConfirm?.name ?? ""}
                </span>
                ? It has no items. This cannot be undone.
              </>
            )}
          </p>
          {token ? (
            <div>
              <label htmlFor="delete-board-password" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Enter your password to confirm
              </label>
              <input
                id="delete-board-password"
                type="password"
                autoFocus
                value={deleteCategoryPassword}
                onChange={(e) => setDeleteCategoryPassword(e.target.value)}
                placeholder="Password"
                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
              />
              {deleteCategoryError ? (
                <p className="mt-2 text-sm text-red-600 dark:text-red-400">{deleteCategoryError}</p>
              ) : null}
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setRemoveCategoryConfirm(null);
                setDeleteCategoryPassword("");
                setDeleteCategoryError(null);
              }}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={Boolean(token) && (!deleteCategoryPassword || isDeletingCategory)}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-red-600 dark:hover:bg-red-500"
            >
              {isDeletingCategory ? "Deleting…" : "Delete board"}
            </button>
          </div>
        </form>
      </Dialog>

      <Dialog
        isOpen={removeItemConfirm !== null}
        onClose={() => setRemoveItemConfirm(null)}
        title="Remove item"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            Remove{" "}
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">
              {removeItemConfirm?.title ?? ""}
            </span>
            ? This cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRemoveItemConfirm(null)}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (!removeItemConfirm) return;
                const id = removeItemConfirm.id;
                setRemoveItemConfirm(null);
                if (!token) {
                  updateStoreLocal((s) => removePendingItem(s, id));
                  return;
                }
                void (async () => {
                  try {
                    await deletePendingItem(token, id);
                    setStore((prev) => ({
                      ...prev,
                      items: prev.items.filter((i) => i.id !== id),
                    }));
                    setMutationError(null);
                  } catch {
                    setMutationError("Could not remove the item.");
                  }
                })();
              }}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500"
            >
              Remove
            </button>
          </div>
        </div>
      </Dialog>

      <Dialog
        isOpen={categoryDialogOpen}
        onClose={() => setCategoryDialogOpen(false)}
        title="New category"
        size="sm"
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="pending-cat-name" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Name
            </label>
            <input
              id="pending-cat-name"
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="e.g. Home repairs, Groceries"
              className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
              onKeyDown={(e) => {
                if (e.key === "Enter") submitCategory();
              }}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCategoryDialogOpen(false)}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={submitCategory}
              disabled={!newCategoryName.trim()}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500"
            >
              Save
            </button>
          </div>
        </div>
      </Dialog>

      <RightDrawer
        open={itemDrawerOpen}
        onClose={() => setItemDrawerOpen(false)}
        title={itemDrawerEditingId ? "Edit item" : "New item"}
        width="3xl"
      >
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
          {itemDrawerEditingId ? (
            <div>
              <span className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">Category</span>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{selectedItemCategoryName}</p>
            </div>
          ) : (
            <div ref={itemCategoryComboRef}>
              <label htmlFor="pending-item-category-combo" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Category
              </label>
              <div className="relative mt-1">
                <input
                  ref={itemComboInputRef}
                  id="pending-item-category-combo"
                  role="combobox"
                  aria-expanded={itemCategoryComboOpen}
                  aria-controls="pending-item-category-listbox"
                  aria-autocomplete="list"
                  type="text"
                  autoComplete="off"
                  readOnly={!itemCategoryComboOpen}
                  value={itemCategoryComboOpen ? itemCategorySearch : selectedItemCategoryName}
                  placeholder={itemCategoryComboOpen ? "Type to filter…" : "Select a category"}
                  onChange={(e) => {
                    if (itemCategoryComboOpen) setItemCategorySearch(e.target.value);
                  }}
                  onClick={() => {
                    if (!itemCategoryComboOpen) {
                      setItemCategoryComboOpen(true);
                      setItemCategorySearch(selectedItemCategoryName);
                    }
                  }}
                  onFocus={() => {
                    if (!itemCategoryComboOpen) {
                      setItemCategoryComboOpen(true);
                      setItemCategorySearch(selectedItemCategoryName);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape" && itemCategoryComboOpen) {
                      e.stopPropagation();
                      setItemCategoryComboOpen(false);
                      setItemCategorySearch("");
                    }
                  }}
                  className={`w-full rounded-lg border border-zinc-300 bg-white py-2 pl-3 pr-10 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100 ${itemCategoryComboOpen ? "cursor-text" : "cursor-pointer"}`}
                />
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={itemCategoryComboOpen ? "Close category list" : "Open category list"}
                  className="absolute inset-y-0 right-0 flex items-center px-2 text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                  onClick={(e) => {
                    e.preventDefault();
                    if (itemCategoryComboOpen) {
                      setItemCategoryComboOpen(false);
                      setItemCategorySearch("");
                    } else {
                      setItemCategoryComboOpen(true);
                      setItemCategorySearch(selectedItemCategoryName);
                      itemComboInputRef.current?.focus();
                    }
                  }}
                >
                  <svg
                    className={`h-4 w-4 transition-transform ${itemCategoryComboOpen ? "rotate-180" : ""}`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
              </div>
              {itemCategoryComboOpen &&
                itemComboListLayout &&
                typeof document !== "undefined" &&
                createPortal(
                  <div
                    ref={itemCategoryListPortalRef}
                    id="pending-item-category-listbox"
                    role="listbox"
                    aria-label="Choose category"
                    className="fixed z-300 overflow-y-auto rounded-lg border border-zinc-200 bg-white py-1 shadow-xl ring-1 ring-black/5 dark:border-zinc-600 dark:bg-zinc-900 dark:ring-white/10"
                    style={{
                      top: itemComboListLayout.top,
                      left: itemComboListLayout.left,
                      width: itemComboListLayout.width,
                      maxHeight: itemComboListLayout.maxHeight,
                    }}
                  >
                    {filteredCategoriesForItemDialog.length === 0 ? (
                      <p className="px-3 py-3 text-center text-sm text-zinc-500 dark:text-zinc-400">No categories match.</p>
                    ) : (
                      filteredCategoriesForItemDialog.map((c) => {
                        const selected = itemCategoryId === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onClick={() => {
                              setItemCategoryId(c.id);
                              setItemCategoryComboOpen(false);
                              setItemCategorySearch("");
                            }}
                            className={[
                              "flex w-full border-b border-zinc-100 px-3 py-2 text-left text-sm transition-colors last:border-b-0 dark:border-zinc-700",
                              selected
                                ? "bg-blue-100 font-medium text-blue-950 dark:bg-blue-950/50 dark:text-blue-100"
                                : "text-zinc-800 hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-800/80",
                            ].join(" ")}
                          >
                            {c.name}
                          </button>
                        );
                      })
                    )}
                  </div>,
                  document.body
                )}
            </div>
          )}
            <div>
              <label htmlFor="pending-item-pending-since" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Pending since
              </label>
              <DatePicker
                id="pending-item-pending-since"
                selected={itemPendingSinceDraft}
                onChange={(date: Date | null) => {
                  if (date) setItemPendingSinceDraft(date);
                }}
                maxDate={itemOngoingSinceDraft ?? itemCompletedOnDraft ?? undefined}
                dateFormat="dd/MM/yyyy"
                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
                popperClassName="react-datepicker-popper-no-backdrop"
                popperPlacement="bottom-start"
              />
            </div>
          </div>
          <div>
            <label htmlFor="pending-item-title" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
              What needs doing
            </label>
            <textarea
              id="pending-item-title"
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder="e.g. Fix chair leg, Buy river stones"
              rows={6}
              className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
          {itemDrawerEditingId ? (
            <div className="space-y-4">
              <div>
                <label htmlFor="pending-item-stage" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Stage
                </label>
                <select
                  id="pending-item-stage"
                  value={itemStatusDraft}
                  onChange={(e) => {
                    const next = e.target.value as PendingWorkStatus;
                    setItemStatusDraft(next);
                    setItemOngoingSinceDraft((cur) => (next === "pending" ? null : cur ?? new Date()));
                    setItemCompletedOnDraft((cur) => (next === "completed" ? cur ?? new Date() : null));
                  }}
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
                >
                  <option value="pending">{STATUS_LABELS.pending}</option>
                  <option value="ongoing">{STATUS_LABELS.ongoing}</option>
                  <option value="completed">{STATUS_LABELS.completed}</option>
                </select>
              </div>
              {itemStatusDraft === "ongoing" || itemStatusDraft === "completed" ? (
                <div className={itemStatusDraft === "completed" ? "grid gap-4 md:grid-cols-2" : ""}>
                  <div>
                    <label htmlFor="pending-item-ongoing-since" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      Ongoing since
                    </label>
                    <DatePicker
                      id="pending-item-ongoing-since"
                      selected={itemOngoingSinceDraft}
                      onChange={(date: Date | null) => setItemOngoingSinceDraft(date)}
                      minDate={itemPendingSinceDraft}
                      maxDate={itemCompletedOnDraft ?? undefined}
                      dateFormat="dd/MM/yyyy"
                      className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
                      popperClassName="react-datepicker-popper-no-backdrop"
                      popperPlacement="bottom-start"
                    />
                  </div>
                  {itemStatusDraft === "completed" ? (
                    <div>
                      <label htmlFor="pending-item-completed-on" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                        Completed on
                      </label>
                      <DatePicker
                        id="pending-item-completed-on"
                        selected={itemCompletedOnDraft}
                        onChange={(date: Date | null) => setItemCompletedOnDraft(date)}
                        minDate={itemOngoingSinceDraft ?? itemPendingSinceDraft}
                        dateFormat="dd/MM/yyyy"
                        className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
                        popperClassName="react-datepicker-popper-no-backdrop"
                        popperPlacement="bottom-start"
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setItemDrawerOpen(false)}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={submitItem}
              disabled={!itemTitle.trim() || !itemCategoryId}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500"
            >
              Save
            </button>
          </div>
        </div>
      </RightDrawer>
    </div>
  );
});
