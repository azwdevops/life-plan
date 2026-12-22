"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RightDrawer } from "@/components/RightDrawer";
import { DropdownMenu } from "@/components/DropdownMenu";
import { Dialog } from "@/components/Dialog";
import { TiptapRichTextEditor } from "@/components/editor/TiptapRichTextEditor";
import { useAuth } from "@/lib/hooks/use-auth";
import { getCurrentUser } from "@/lib/api/auth";
import {
  deleteIdea,
  deleteIdeaCategory,
  fetchIdeaStore,
  importBookIdeas,
  patchIdea,
  patchIdeaCategory,
  postIdea,
  postIdeaCategory,
  type IdeaApi,
  type IdeaCategoryApi,
} from "@/lib/api/ideas";

// Chapter-style ideas have no meaningful title, so rows show a stripped
// plain-text preview of the (Tiptap HTML) content instead - same approach as
// BookIdeasDrawer.tsx.
function stripHtml(html: string): string {
  if (typeof window === "undefined") return html.replace(/<[^>]*>/g, " ").trim();
  const div = document.createElement("div");
  div.innerHTML = html;
  return (div.textContent || "").trim();
}

function CategoryChips({
  categories,
  categoryIds,
}: {
  categories: IdeaCategoryApi[];
  categoryIds: string[];
}) {
  if (categoryIds.length === 0) return null;
  const byId = new Map(categories.map((c) => [c.id, c.name]));
  return (
    <div className="flex flex-wrap gap-1">
      {categoryIds.map((id) => (
        <span
          key={id}
          className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300"
        >
          {byId.get(id) ?? "Unknown"}
        </span>
      ))}
    </div>
  );
}

// Shared form drawer for both "New idea" and "Edit idea" - stacks on top of
// IdeasDrawer (stackLevel 1), mirroring BookIdeasDrawer.tsx's IdeaFormDrawer.
function IdeaFormDrawer({
  open,
  onClose,
  title,
  initialContent,
  initialCategoryIds,
  categories,
  onCreateCategory,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  initialContent: string;
  initialCategoryIds: string[];
  categories: IdeaCategoryApi[];
  onCreateCategory: (name: string) => Promise<IdeaCategoryApi>;
  onSave: (content: string, categoryIds: string[]) => Promise<void>;
}) {
  const [content, setContent] = useState(initialContent);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set(initialCategoryIds));
  const [newCategoryName, setNewCategoryName] = useState("");
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setContent(initialContent);
      setSelectedIds(new Set(initialCategoryIds));
      setNewCategoryName("");
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const toggleCategory = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const addNewCategory = async () => {
    const name = newCategoryName.trim();
    if (!name) return;
    setCreatingCategory(true);
    setError(null);
    try {
      const created = await onCreateCategory(name);
      setSelectedIds((prev) => new Set(prev).add(created.id));
      setNewCategoryName("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create category");
    } finally {
      setCreatingCategory(false);
    }
  };

  const save = async () => {
    const trimmed = stripHtml(content);
    if (!trimmed) {
      setError("Write something first.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(content, [...selectedIds]);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <RightDrawer open={open} onClose={onClose} title={title} width="4xl" stackLevel={1}>
      <div className="flex flex-col gap-4">
        <TiptapRichTextEditor value={content} onChange={setContent} minHeight="12rem" aria-label="Idea" />

        <div>
          <span className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">Categories</span>
          {categories.length === 0 ? (
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              No categories yet — add one below.
            </p>
          ) : (
            <div className="mt-2 flex flex-col gap-1.5">
              {categories.map((cat) => (
                <label
                  key={cat.id}
                  className="flex items-center gap-2 text-sm text-zinc-800 dark:text-zinc-200"
                >
                  <input
                    type="checkbox"
                    checked={selectedIds.has(cat.id)}
                    onChange={() => toggleCategory(cat.id)}
                    className="h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-500 dark:border-zinc-600"
                  />
                  {cat.name}
                </label>
              ))}
            </div>
          )}
          <div className="mt-2 flex items-center gap-2">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void addNewCategory();
              }}
              placeholder="New category name"
              className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <button
              type="button"
              onClick={() => void addNewCategory()}
              disabled={!newCategoryName.trim() || creatingCategory}
              className="shrink-0 rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              + Add
            </button>
          </div>
        </div>

        {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </RightDrawer>
  );
}

// Read-only view of a single idea's full content, stacked on top of
// IdeasDrawer, mirroring BookIdeasDrawer.tsx's ViewIdeaDrawer.
function ViewIdeaDrawer({
  idea,
  categories,
  onClose,
}: {
  idea: IdeaApi | null;
  categories: IdeaCategoryApi[];
  onClose: () => void;
}) {
  return (
    <RightDrawer open={!!idea} onClose={onClose} title="Idea" width="2xl" stackLevel={1}>
      <div className="flex flex-col gap-3">
        <CategoryChips categories={categories} categoryIds={idea?.category_ids ?? []} />
        <div
          className="prose prose-sm prose-zinc max-w-none dark:prose-invert"
          dangerouslySetInnerHTML={{ __html: idea?.content || '<p class="text-zinc-400">(empty)</p>' }}
        />
      </div>
    </RightDrawer>
  );
}

function IdeaRow({
  idea,
  categories,
  onView,
  onEdit,
  onDeleteClick,
}: {
  idea: IdeaApi;
  categories: IdeaCategoryApi[];
  onView: () => void;
  onEdit: () => void;
  onDeleteClick: () => void;
}) {
  const preview = useMemo(() => stripHtml(idea.content) || "(empty)", [idea.content]);

  return (
    <div className="flex items-center gap-3 rounded-lg border border-zinc-200 bg-white px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate text-sm text-zinc-900 dark:text-zinc-100">{preview}</p>
        <CategoryChips categories={categories} categoryIds={idea.category_ids} />
      </div>
      <DropdownMenu
        menuButtonAriaLabel="Idea actions"
        overlayOnBody
        items={[
          { label: "View", onClick: onView },
          { label: "Edit", onClick: onEdit },
          { label: "Delete", onClick: onDeleteClick, danger: true },
        ]}
      />
    </div>
  );
}

function ManageCategoriesDrawer({
  open,
  onClose,
  categories,
  onCreate,
  onRename,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  categories: IdeaCategoryApi[];
  onCreate: (name: string) => Promise<void>;
  onRename: (id: string, name: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setNewName("");
      setEditingId(null);
      setConfirmDeleteId(null);
      setError(null);
    }
  }, [open]);

  const add = async () => {
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    setError(null);
    try {
      await onCreate(name);
      setNewName("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create category");
    } finally {
      setBusy(false);
    }
  };

  const saveRename = async (id: string) => {
    const name = editDraft.trim();
    if (!name) return;
    setBusy(true);
    setError(null);
    try {
      await onRename(id, name);
      setEditingId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to rename category");
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      await onDelete(id);
      setConfirmDeleteId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete category");
    } finally {
      setBusy(false);
    }
  };

  const deletingCategory = categories.find((c) => c.id === confirmDeleteId) ?? null;

  const headerActions = (
    <div className="flex w-full items-center gap-2">
      <input
        type="text"
        value={newName}
        onChange={(e) => setNewName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") void add();
        }}
        placeholder="New category name"
        className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
      />
      <button
        type="button"
        onClick={() => void add()}
        disabled={!newName.trim() || busy}
        className="shrink-0 rounded-md bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
      >
        Add
      </button>
    </div>
  );

  return (
    <>
      <RightDrawer open={open} onClose={onClose} title="Manage categories" actions={headerActions} stackLevel={1}>
        <div className="space-y-3">
          {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

          {categories.length === 0 ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">No categories yet.</p>
          ) : (
            <>
              <div className="divide-y divide-zinc-200 md:hidden dark:divide-zinc-700">
                {categories.map((cat) => (
                  <div key={cat.id} className="flex items-center gap-2 py-2">
                    {editingId === cat.id ? (
                      <>
                        <input
                          type="text"
                          autoFocus
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void saveRename(cat.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
                        />
                        <button
                          type="button"
                          onClick={() => void saveRename(cat.id)}
                          disabled={busy}
                          className="shrink-0 rounded-md bg-emerald-600 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="shrink-0 rounded-md border border-zinc-300 px-2 py-1 text-xs font-medium text-zinc-700 dark:border-zinc-600 dark:text-zinc-200"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <p className="min-w-0 flex-1 truncate text-sm text-zinc-900 dark:text-zinc-100">
                          {cat.name}
                        </p>
                        <DropdownMenu
                          menuButtonAriaLabel="Category actions"
                          overlayOnBody
                          items={[
                            {
                              label: "Rename",
                              onClick: () => {
                                setEditingId(cat.id);
                                setEditDraft(cat.name);
                              },
                            },
                            { label: "Delete", onClick: () => setConfirmDeleteId(cat.id), danger: true },
                          ]}
                        />
                      </>
                    )}
                  </div>
                ))}
              </div>

              <table className="hidden w-full text-left text-sm md:table">
                <thead>
                  <tr className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                    <th className="py-1.5 font-medium">Name</th>
                    <th className="w-10 py-1.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {categories.map((cat) => (
                    <tr key={cat.id}>
                      <td className="py-1.5 pr-2">
                        {editingId === cat.id ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              autoFocus
                              value={editDraft}
                              onChange={(e) => setEditDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") void saveRename(cat.id);
                                if (e.key === "Escape") setEditingId(null);
                              }}
                              className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                            <button
                              type="button"
                              onClick={() => void saveRename(cat.id)}
                              disabled={busy}
                              className="shrink-0 rounded-md bg-emerald-600 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="shrink-0 rounded-md border border-zinc-300 px-2 py-1 text-xs font-medium text-zinc-700 dark:border-zinc-600 dark:text-zinc-200"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <span className="text-zinc-900 dark:text-zinc-100">{cat.name}</span>
                        )}
                      </td>
                      <td className="py-1.5 text-right">
                        {editingId === cat.id ? null : (
                          <DropdownMenu
                            menuButtonAriaLabel="Category actions"
                            overlayOnBody
                            items={[
                              {
                                label: "Rename",
                                onClick: () => {
                                  setEditingId(cat.id);
                                  setEditDraft(cat.name);
                                },
                              },
                              { label: "Delete", onClick: () => setConfirmDeleteId(cat.id), danger: true },
                            ]}
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      </RightDrawer>

      <Dialog
        isOpen={!!confirmDeleteId}
        onClose={() => setConfirmDeleteId(null)}
        title="Delete category?"
        variant="danger"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            {deletingCategory
              ? `"${deletingCategory.name}" will be deleted. Ideas tagged with it just lose this tag — they are not deleted.`
              : null}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteId(null)}
              className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => confirmDeleteId && void confirmDelete(confirmDeleteId)}
              disabled={busy}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              Delete
            </button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

function ImportBookIdeasDialog({
  open,
  onClose,
  categories,
  onCreateCategory,
  onImport,
}: {
  open: boolean;
  onClose: () => void;
  categories: IdeaCategoryApi[];
  onCreateCategory: (name: string) => Promise<IdeaCategoryApi>;
  onImport: (categoryId: string) => Promise<number>;
}) {
  const [selectedId, setSelectedId] = useState<string>("");
  const [newCategoryName, setNewCategoryName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<number | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedId(categories[0]?.id ?? "");
      setNewCategoryName("");
      setError(null);
      setResult(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      let categoryId = selectedId;
      if (!categoryId) {
        const name = newCategoryName.trim();
        if (!name) {
          setError("Pick or create a category first.");
          setBusy(false);
          return;
        }
        const created = await onCreateCategory(name);
        categoryId = created.id;
      }
      const count = await onImport(categoryId);
      setResult(count);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to import book ideas");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog isOpen={open} onClose={onClose} title="Import book ideas" size="sm">
      <div className="space-y-4">
        {result != null ? (
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            Imported {result} idea{result === 1 ? "" : "s"}. Your existing book ideas are
            untouched.
          </p>
        ) : (
          <>
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              Copy every existing book idea in here, tagged with the category below.
            </p>
            {categories.length > 0 ? (
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
                <option value="">+ Create new category…</option>
              </select>
            ) : null}
            {!selectedId ? (
              <input
                type="text"
                autoFocus={categories.length > 0}
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="New category name, e.g. Book"
                className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
              />
            ) : null}
            {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
          </>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {result != null ? "Close" : "Cancel"}
          </button>
          {result == null ? (
            <button
              type="button"
              onClick={() => void run()}
              disabled={busy}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {busy ? "Importing…" : "Import"}
            </button>
          ) : null}
        </div>
      </div>
    </Dialog>
  );
}

export function IdeasDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const [activeFilterIds, setActiveFilterIds] = useState<Set<string>>(new Set());
  const [addOpen, setAddOpen] = useState(false);
  const [viewingIdea, setViewingIdea] = useState<IdeaApi | null>(null);
  const [editingIdea, setEditingIdea] = useState<IdeaApi | null>(null);
  const [deletingIdea, setDeletingIdea] = useState<IdeaApi | null>(null);
  const [manageCategoriesOpen, setManageCategoriesOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [ideaSearch, setIdeaSearch] = useState("");
  const [debouncedIdeaSearch, setDebouncedIdeaSearch] = useState("");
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

  useEffect(() => {
    if (open) {
      setActiveFilterIds(new Set());
    }
  }, [open]);

  useEffect(() => {
    const handle = setTimeout(() => setDebouncedIdeaSearch(ideaSearch), 250);
    return () => clearTimeout(handle);
  }, [ideaSearch]);

  const updateCategoryMenuLayout = useCallback(() => {
    const el = categoryTriggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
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

  const meQuery = useQuery({
    queryKey: ["auth-me", token],
    queryFn: () => {
      if (!token) throw new Error("Not authenticated");
      return getCurrentUser(token);
    },
    enabled: !!token && open,
  });
  const hasBookIdeasBook = Boolean(meQuery.data?.book_ideas_book_id);

  const storeQuery = useQuery({
    queryKey: ["idea-store", token],
    queryFn: () => fetchIdeaStore(token!),
    enabled: !!token && open,
  });
  const categories = storeQuery.data?.categories ?? [];
  const ideas = storeQuery.data?.ideas ?? [];

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["idea-store", token] });

  const filteredIdeas = useMemo(() => {
    const q = debouncedIdeaSearch.trim().toLowerCase();
    return ideas.filter((idea) => {
      if (activeFilterIds.size > 0 && !idea.category_ids.some((id) => activeFilterIds.has(id))) {
        return false;
      }
      if (q && !stripHtml(idea.content).toLowerCase().includes(q)) return false;
      return true;
    });
  }, [ideas, activeFilterIds, debouncedIdeaSearch]);

  const filteredCategoriesForPicker = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(q));
  }, [categories, categorySearch]);

  const toggleFilter = (id: string) => {
    setActiveFilterIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const createCategory = async (name: string) => {
    const created = await postIdeaCategory(token!, name);
    await invalidate();
    return created;
  };

  const renameCategory = async (id: string, name: string) => {
    await patchIdeaCategory(token!, id, name);
    await invalidate();
  };

  const removeCategory = async (id: string) => {
    await deleteIdeaCategory(token!, id);
    setActiveFilterIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    await invalidate();
  };

  const addIdea = async (content: string, categoryIds: string[]) => {
    await postIdea(token!, content, categoryIds);
    await invalidate();
  };

  const saveEdit = async (content: string, categoryIds: string[]) => {
    if (!editingIdea) return;
    await patchIdea(token!, editingIdea.id, content, categoryIds);
    await invalidate();
  };

  const confirmDelete = async () => {
    if (!deletingIdea) return;
    await deleteIdea(token!, deletingIdea.id);
    setDeletingIdea(null);
    await invalidate();
  };

  const runImport = async (categoryId: string) => {
    const result = await importBookIdeas(token!, categoryId);
    await invalidate();
    return result.imported_count;
  };

  const headerActions = (
    <div className="flex w-full flex-wrap items-center justify-end gap-2">
      <input
        type="text"
        value={ideaSearch}
        onChange={(e) => setIdeaSearch(e.target.value)}
        placeholder="Search ideas…"
        className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
      />
      {categories.length > 0 ? (
        <div ref={categoryPickerRef} className="relative w-full shrink-0 sm:w-48">
          <input
            ref={categoryTriggerRef}
            id="idea-category-combo"
            type="text"
            role="combobox"
            aria-expanded={categoryDropdownOpen}
            aria-haspopup="listbox"
            aria-controls="idea-category-listbox"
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
            className="w-full rounded-md border border-zinc-300 bg-white py-1 pl-2.5 pr-7 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <svg
            className={`pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500 transition-transform dark:text-zinc-400 ${categoryDropdownOpen ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
          {categoryDropdownOpen && categoryMenuLayout && typeof document !== "undefined"
            ? createPortal(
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
                    id="idea-category-listbox"
                    className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
                    role="listbox"
                    aria-label="Categories — click to toggle filter"
                    aria-multiselectable="true"
                  >
                    {filteredCategoriesForPicker.length === 0 ? (
                      <p className="px-3 py-4 text-center text-sm text-zinc-500 dark:text-zinc-400">
                        No categories match.
                      </p>
                    ) : (
                      filteredCategoriesForPicker.map((cat) => {
                        const active = activeFilterIds.has(cat.id);
                        return (
                          <div
                            key={cat.id}
                            className={[
                              "flex w-full items-stretch border-b border-zinc-100 last:border-b-0 dark:border-zinc-700",
                              active ? "bg-blue-100 dark:bg-blue-950/50" : "",
                            ].join(" ")}
                          >
                            <button
                              type="button"
                              role="option"
                              aria-selected={active}
                              onClick={() => toggleFilter(cat.id)}
                              className={[
                                "min-w-0 flex-1 px-3 py-2.5 text-left text-sm transition-colors",
                                active
                                  ? "font-medium text-blue-950 ring-2 ring-inset ring-blue-500/40 dark:text-blue-100 dark:ring-blue-400/50"
                                  : "text-zinc-800 hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-800/80",
                              ].join(" ")}
                            >
                              <span className="block truncate">{cat.name}</span>
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>,
                document.body
              )
            : null}
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => setManageCategoriesOpen(true)}
        className="shrink-0 rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-600 hover:bg-zinc-100 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
      >
        Manage categories
      </button>
      {hasBookIdeasBook ? (
        <button
          type="button"
          onClick={() => setImportOpen(true)}
          className="shrink-0 rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-600 hover:bg-zinc-100 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          Import book ideas
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => setAddOpen(true)}
        className="shrink-0 rounded-md bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
      >
        + Add idea
      </button>
    </div>
  );

  return (
    <>
      <RightDrawer open={open} onClose={onClose} title="Ideas" width="5xl" actions={headerActions}>
        <div className="space-y-2">
          {!token ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">Log in to view ideas.</p>
          ) : storeQuery.isLoading ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading ideas…</p>
          ) : filteredIdeas.length === 0 ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {ideas.length === 0
                ? 'No ideas yet - click "+ Add idea" above to write your first one.'
                : "No ideas match the current filters."}
            </p>
          ) : (
            filteredIdeas.map((idea) => (
              <IdeaRow
                key={idea.id}
                idea={idea}
                categories={categories}
                onView={() => setViewingIdea(idea)}
                onEdit={() => setEditingIdea(idea)}
                onDeleteClick={() => setDeletingIdea(idea)}
              />
            ))
          )}
        </div>
      </RightDrawer>

      <IdeaFormDrawer
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="New idea"
        initialContent=""
        initialCategoryIds={[]}
        categories={categories}
        onCreateCategory={createCategory}
        onSave={addIdea}
      />
      <IdeaFormDrawer
        open={!!editingIdea}
        onClose={() => setEditingIdea(null)}
        title="Edit idea"
        initialContent={editingIdea?.content ?? ""}
        initialCategoryIds={editingIdea?.category_ids ?? []}
        categories={categories}
        onCreateCategory={createCategory}
        onSave={saveEdit}
      />
      <ViewIdeaDrawer idea={viewingIdea} categories={categories} onClose={() => setViewingIdea(null)} />

      <ManageCategoriesDrawer
        open={manageCategoriesOpen}
        onClose={() => setManageCategoriesOpen(false)}
        categories={categories}
        onCreate={async (name) => {
          await createCategory(name);
        }}
        onRename={renameCategory}
        onDelete={removeCategory}
      />

      <ImportBookIdeasDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        categories={categories}
        onCreateCategory={createCategory}
        onImport={runImport}
      />

      <Dialog
        isOpen={!!deletingIdea}
        onClose={() => setDeletingIdea(null)}
        title="Delete idea?"
        variant="danger"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            This idea will be permanently deleted. This can&apos;t be undone.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeletingIdea(null)}
              className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void confirmDelete()}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
            >
              Delete
            </button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
