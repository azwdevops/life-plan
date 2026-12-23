"use client";

import { useCallback, useMemo, useState, type FormEvent } from "react";
import { RightDrawer } from "@/components/RightDrawer";
import { Dialog } from "@/components/Dialog";
import { RowActionsMenu } from "@/components/azw-books/RowActionsMenu";
import { SearchableSelect } from "@/components/SearchableSelect";
import { TiptapRichTextEditor } from "@/components/editor/TiptapRichTextEditor";
import { useOpsGuardianProjects } from "@/lib/hooks/use-ops-guardian-projects";
import {
  useAddIssueComment,
  useAdminUsersList,
  useCreateIssue,
  useCreateIssueCategory,
  useDeleteIssue,
  useDeleteIssueCategory,
  useIssueComments,
  useIssueCategories,
  useIssues,
  useReorderIssues,
  useUpdateIssue,
  useUpdateIssueCategory,
} from "@/lib/hooks/use-ops-guardian-issues";
import type { IssuePriority, OpsGuardianIssueApi, OpsGuardianIssueCategoryApi } from "@/lib/api/ops-guardian-issues";

const PRIORITY_OPTIONS: Array<{ value: IssuePriority; label: string }> = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

function priorityBadgeClass(priority: IssuePriority): string {
  switch (priority) {
    case "high":
      return "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300";
    case "medium":
      return "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300";
    default:
      return "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300";
  }
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

interface IssueFormState {
  title: string;
  description: string;
  priority: IssuePriority;
  project_id: number | "";
  category_id: number | "";
  assignee_user_id: number | "";
}

const EMPTY_ISSUE_FORM: IssueFormState = {
  title: "",
  description: "",
  priority: "medium",
  project_id: "",
  category_id: "",
  assignee_user_id: "",
};

interface CategoryFormState {
  name: string;
  column_number: number;
}

const EMPTY_CATEGORY_FORM: CategoryFormState = { name: "", column_number: 1 };

export function OpsGuardianIssuesContent() {
  const { data: projects = [] } = useOpsGuardianProjects();
  const { data: categories = [] } = useIssueCategories();
  const { data: issues = [], isLoading: issuesLoading } = useIssues();
  const { data: adminUsers = [] } = useAdminUsersList();

  const createIssueMutation = useCreateIssue();
  const updateIssueMutation = useUpdateIssue();
  const deleteIssueMutation = useDeleteIssue();
  const reorderIssuesMutation = useReorderIssues();

  const createCategoryMutation = useCreateIssueCategory();
  const updateCategoryMutation = useUpdateIssueCategory();
  const deleteCategoryMutation = useDeleteIssueCategory();

  const [filterProjectId, setFilterProjectId] = useState<number | "">("");
  const [filterCategoryKey, setFilterCategoryKey] = useState<string>("");

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.column_number - b.column_number),
    [categories]
  );

  // --- Issue drawer ---
  const [issueDrawerOpen, setIssueDrawerOpen] = useState(false);
  const [editingIssue, setEditingIssue] = useState<OpsGuardianIssueApi | null>(null);
  const [issueForm, setIssueForm] = useState<IssueFormState>(EMPTY_ISSUE_FORM);
  const [issueFormError, setIssueFormError] = useState<string | null>(null);

  const openCreateIssueDrawer = useCallback(() => {
    setEditingIssue(null);
    setIssueForm({ ...EMPTY_ISSUE_FORM, category_id: sortedCategories[0]?.id ?? "" });
    setIssueFormError(null);
    setIssueDrawerOpen(true);
  }, [sortedCategories]);

  const openEditIssueDrawer = (issue: OpsGuardianIssueApi) => {
    setEditingIssue(issue);
    setIssueForm({
      title: issue.title,
      description: issue.description ?? "",
      priority: issue.priority,
      project_id: issue.project.id,
      category_id: issue.category?.id ?? "",
      assignee_user_id: issue.assignee?.id ?? "",
    });
    setIssueFormError(null);
    setIssueDrawerOpen(true);
  };

  const closeIssueDrawer = () => {
    setIssueDrawerOpen(false);
    setEditingIssue(null);
    setIssueFormError(null);
  };

  const handleIssueSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!issueForm.title.trim() || !issueForm.project_id) {
      setIssueFormError("Title and platform are required");
      return;
    }
    const data = {
      title: issueForm.title.trim(),
      description: issueForm.description.trim() || null,
      priority: issueForm.priority,
      project_id: Number(issueForm.project_id),
      category_id: issueForm.category_id === "" ? null : Number(issueForm.category_id),
      assignee_user_id: issueForm.assignee_user_id === "" ? null : Number(issueForm.assignee_user_id),
    };
    if (editingIssue) {
      updateIssueMutation.mutate(
        { issueId: editingIssue.id, data },
        {
          onSuccess: closeIssueDrawer,
          onError: (err) => setIssueFormError(errorMessage(err, "Failed to save issue")),
        }
      );
    } else {
      createIssueMutation.mutate(data, {
        onSuccess: closeIssueDrawer,
        onError: (err) => setIssueFormError(errorMessage(err, "Failed to save issue")),
      });
    }
  };

  // --- Category drawer ---
  const [categoryDrawerOpen, setCategoryDrawerOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<OpsGuardianIssueCategoryApi | null>(null);
  const [categoryForm, setCategoryForm] = useState<CategoryFormState>(EMPTY_CATEGORY_FORM);
  const [categoryFormError, setCategoryFormError] = useState<string | null>(null);

  const openCreateCategoryDrawer = () => {
    setEditingCategory(null);
    const nextColumnNumber =
      sortedCategories.length > 0 ? Math.max(...sortedCategories.map((c) => c.column_number)) + 1 : 1;
    setCategoryForm({ name: "", column_number: nextColumnNumber });
    setCategoryFormError(null);
    setCategoryDrawerOpen(true);
  };

  const openEditCategoryDrawer = (category: OpsGuardianIssueCategoryApi) => {
    setEditingCategory(category);
    setCategoryForm({ name: category.name, column_number: category.column_number });
    setCategoryFormError(null);
    setCategoryDrawerOpen(true);
  };

  const closeCategoryDrawer = () => {
    setCategoryDrawerOpen(false);
    setEditingCategory(null);
    setCategoryFormError(null);
  };

  const handleCategorySubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!categoryForm.name.trim()) {
      setCategoryFormError("Category name is required");
      return;
    }
    const data = { name: categoryForm.name.trim(), column_number: categoryForm.column_number };
    if (editingCategory) {
      updateCategoryMutation.mutate(
        { categoryId: editingCategory.id, data },
        {
          onSuccess: closeCategoryDrawer,
          onError: (err) => setCategoryFormError(errorMessage(err, "Failed to save category")),
        }
      );
    } else {
      createCategoryMutation.mutate(data, {
        onSuccess: closeCategoryDrawer,
        onError: (err) => setCategoryFormError(errorMessage(err, "Failed to save category")),
      });
    }
  };

  // --- Delete confirmations ---
  const [deleteIssueTarget, setDeleteIssueTarget] = useState<OpsGuardianIssueApi | null>(null);
  const [deleteIssueError, setDeleteIssueError] = useState<string | null>(null);
  const [deleteCategoryTarget, setDeleteCategoryTarget] = useState<OpsGuardianIssueCategoryApi | null>(null);
  const [deleteCategoryError, setDeleteCategoryError] = useState<string | null>(null);

  const handleConfirmDeleteIssue = () => {
    if (!deleteIssueTarget) return;
    deleteIssueMutation.mutate(deleteIssueTarget.id, {
      onSuccess: () => {
        setDeleteIssueTarget(null);
        setDeleteIssueError(null);
      },
      onError: (err) => setDeleteIssueError(errorMessage(err, "Failed to delete issue")),
    });
  };

  const handleConfirmDeleteCategory = () => {
    if (!deleteCategoryTarget) return;
    deleteCategoryMutation.mutate(deleteCategoryTarget.id, {
      onSuccess: () => {
        setDeleteCategoryTarget(null);
        setDeleteCategoryError(null);
      },
      onError: (err) => setDeleteCategoryError(errorMessage(err, "Failed to delete category")),
    });
  };

  // --- Comments drawer ---
  const [commentsIssue, setCommentsIssue] = useState<OpsGuardianIssueApi | null>(null);
  const { data: comments = [], isLoading: commentsLoading } = useIssueComments(commentsIssue?.id ?? null);
  const addCommentMutation = useAddIssueComment();
  const [newCommentText, setNewCommentText] = useState("");

  const handleAddComment = (e: FormEvent) => {
    e.preventDefault();
    if (!commentsIssue || !newCommentText.trim()) return;
    addCommentMutation.mutate(
      { issueId: commentsIssue.id, text: newCommentText.trim() },
      { onSuccess: () => setNewCommentText("") }
    );
  };

  // --- Drag and drop ---
  const [draggedIssueId, setDraggedIssueId] = useState<number | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);

  // --- Filtering + grouping ---
  const filteredIssues = useMemo(() => {
    return issues.filter((issue) => {
      if (filterProjectId !== "" && issue.project.id !== filterProjectId) return false;
      if (filterCategoryKey !== "") {
        const key = issue.category ? String(issue.category.id) : "uncategorized";
        if (key !== filterCategoryKey) return false;
      }
      return true;
    });
  }, [issues, filterProjectId, filterCategoryKey]);

  const columns = useMemo(() => {
    const cols: Array<{ key: string; categoryId: number | null; title: string; category: OpsGuardianIssueCategoryApi | null }> =
      sortedCategories.map((category) => ({
        key: String(category.id),
        categoryId: category.id,
        title: `${category.column_number}. ${category.name}`,
        category,
      }));
    const hasUncategorized = filteredIssues.some((issue) => !issue.category);
    if (hasUncategorized) {
      cols.push({ key: "uncategorized", categoryId: null, title: "Uncategorized", category: null });
    }
    return cols;
  }, [sortedCategories, filteredIssues]);

  const issuesByColumn = useMemo(() => {
    const map = new Map<string, OpsGuardianIssueApi[]>();
    for (const issue of filteredIssues) {
      const key = issue.category ? String(issue.category.id) : "uncategorized";
      const list = map.get(key) ?? [];
      list.push(issue);
      map.set(key, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.position - b.position);
    }
    return map;
  }, [filteredIssues]);

  const columnIssueIds = useCallback(
    (categoryId: number | null) => {
      const key = categoryId == null ? "uncategorized" : String(categoryId);
      return (issuesByColumn.get(key) ?? []).map((issue) => issue.id);
    },
    [issuesByColumn]
  );

  const handleDropOnColumn = (categoryId: number | null) => {
    setDragOverKey(null);
    if (draggedIssueId == null) return;
    const newOrder = [...columnIssueIds(categoryId).filter((id) => id !== draggedIssueId), draggedIssueId];
    reorderIssuesMutation.mutate({ categoryId, issueIds: newOrder });
    setDraggedIssueId(null);
  };

  const handleDropOnIssue = (categoryId: number | null, targetIssueId: number) => {
    setDragOverKey(null);
    if (draggedIssueId == null || draggedIssueId === targetIssueId) {
      setDraggedIssueId(null);
      return;
    }
    const remaining = columnIssueIds(categoryId).filter((id) => id !== draggedIssueId);
    const insertAt = remaining.indexOf(targetIssueId);
    const newOrder =
      insertAt === -1
        ? [...remaining, draggedIssueId]
        : [...remaining.slice(0, insertAt), draggedIssueId, ...remaining.slice(insertAt)];
    reorderIssuesMutation.mutate({ categoryId, issueIds: newOrder });
    setDraggedIssueId(null);
  };

  const projectOptions = useMemo(() => projects.map((p) => ({ value: p.id, label: p.name })), [projects]);
  const categoryOptions = useMemo(
    () => sortedCategories.map((c) => ({ value: c.id, label: `${c.column_number}. ${c.name}` })),
    [sortedCategories]
  );
  const assigneeOptions = useMemo(() => adminUsers.map((u) => ({ value: u.id, label: u.first_name })), [adminUsers]);
  const categoryFilterOptions = useMemo(
    () => sortedCategories.map((c) => ({ value: String(c.id), label: `${c.column_number}. ${c.name}` })),
    [sortedCategories]
  );

  return (
    <div className="container mx-auto px-4 pt-3 pb-6 md:px-6 md:pt-4 md:pb-8">
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:gap-2">
          <div className="w-full md:w-56">
            <label className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400">Platform</label>
            <SearchableSelect
              options={[{ value: "", label: "All platforms" }, ...projectOptions]}
              value={filterProjectId}
              onChange={(v) => setFilterProjectId(v === "" || v === 0 ? "" : Number(v))}
              placeholder="All platforms"
            />
          </div>
          <div className="w-full md:w-56">
            <label className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400">Category</label>
            <SearchableSelect
              options={[{ value: "", label: "All categories" }, ...categoryFilterOptions]}
              value={filterCategoryKey}
              onChange={(v) => setFilterCategoryKey(String(v))}
              placeholder="All categories"
            />
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={openCreateCategoryDrawer}
            className="shrink-0 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            Add Category
          </button>
          <button
            type="button"
            onClick={openCreateIssueDrawer}
            className="shrink-0 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 dark:bg-blue-500"
          >
            New Issue
          </button>
        </div>
      </div>

      {issuesLoading ? (
        <p className="py-8 text-center text-sm text-zinc-600 dark:text-zinc-400">Loading issues…</p>
      ) : columns.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white py-10 text-center dark:border-zinc-700 dark:bg-zinc-900">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            No categories yet — use &ldquo;Add Category&rdquo; to create your first board column.
          </p>
        </div>
      ) : (
        <div className="-mx-4 overflow-x-auto px-4 pb-2 md:-mx-6 md:px-6">
          <div className="flex min-w-max gap-3">
            {columns.map((column) => {
              const columnIssues = issuesByColumn.get(column.key) ?? [];
              const isDragOver = dragOverKey === column.key;
              return (
                <div
                  key={column.key}
                  onDragOver={(e) => e.preventDefault()}
                  onDragEnter={() => setDragOverKey(column.key)}
                  onDragLeave={() => setDragOverKey((prev) => (prev === column.key ? null : prev))}
                  onDrop={() => handleDropOnColumn(column.categoryId)}
                  className={`flex w-64 shrink-0 flex-col rounded-lg border p-2 sm:w-72 ${
                    isDragOver
                      ? "border-blue-400 bg-blue-50 dark:border-blue-500 dark:bg-blue-950/30"
                      : "border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900"
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h4 className="truncate text-sm font-semibold text-zinc-800 dark:text-zinc-200">{column.title}</h4>
                    <div className="flex items-center gap-1">
                      <span className="shrink-0 rounded-full bg-zinc-200 px-2 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-700 dark:text-zinc-300">
                        {columnIssues.length}
                      </span>
                      {column.category && (
                        <RowActionsMenu
                          ariaLabel="More actions for this category"
                          items={[
                            { label: "Edit Category", onClick: () => openEditCategoryDrawer(column.category as OpsGuardianIssueCategoryApi) },
                            {
                              label: "Delete Category",
                              onClick: () => setDeleteCategoryTarget(column.category),
                              danger: true,
                            },
                          ]}
                        />
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    {columnIssues.map((issue) => (
                      <div
                        key={issue.id}
                        draggable
                        onDragStart={() => setDraggedIssueId(issue.id)}
                        onDragEnd={() => setDraggedIssueId(null)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                        onDrop={(e) => {
                          e.stopPropagation();
                          handleDropOnIssue(column.categoryId, issue.id);
                        }}
                        className={`rounded-lg border bg-white p-3 shadow-sm dark:bg-zinc-800 ${
                          draggedIssueId != null && draggedIssueId !== issue.id
                            ? "border-dashed border-blue-300 dark:border-blue-600"
                            : "border-zinc-200 dark:border-zinc-700"
                        }`}
                      >
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span className="truncate text-xs text-zinc-500 dark:text-zinc-400">{issue.project.name}</span>
                          <RowActionsMenu
                            ariaLabel="More actions for this issue"
                            items={[
                              { label: "Edit", onClick: () => openEditIssueDrawer(issue) },
                              { label: "Delete", onClick: () => setDeleteIssueTarget(issue), danger: true },
                            ]}
                          />
                        </div>
                        <span
                          className={`mb-1.5 inline-block rounded px-1.5 py-0.5 text-xs font-medium ${priorityBadgeClass(issue.priority)}`}
                        >
                          {issue.priority.charAt(0).toUpperCase() + issue.priority.slice(1)}
                        </span>
                        <p className="mb-1.5 line-clamp-2 text-sm font-medium text-zinc-800 dark:text-zinc-100">{issue.title}</p>
                        {issue.description && (
                          <p className="mb-2 line-clamp-2 text-xs text-zinc-500 dark:text-zinc-400">{issue.description}</p>
                        )}
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => setCommentsIssue(issue)}
                            className="flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-200"
                          >
                            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                              />
                            </svg>
                            {issue.comment_count}
                          </button>
                          {issue.assignee && (
                            <span className="truncate rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200">
                              {issue.assignee.first_name}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Issue drawer */}
      <RightDrawer
        open={issueDrawerOpen}
        onClose={closeIssueDrawer}
        title={editingIssue ? "Edit Issue" : "New Issue"}
        width="5xl"
        actions={
          <input
            type="text"
            required
            value={issueForm.title}
            onChange={(e) => setIssueForm((prev) => ({ ...prev, title: e.target.value }))}
            placeholder="Enter issue title"
            className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
          />
        }
      >
        <form onSubmit={handleIssueSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Platform</label>
              <SearchableSelect
                options={projectOptions}
                value={issueForm.project_id}
                onChange={(v) => setIssueForm((prev) => ({ ...prev, project_id: v === "" || v === 0 ? "" : Number(v) }))}
                placeholder="Search and select platform"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Category</label>
              <SearchableSelect
                options={categoryOptions}
                value={issueForm.category_id}
                onChange={(v) => setIssueForm((prev) => ({ ...prev, category_id: v === "" || v === 0 ? "" : Number(v) }))}
                placeholder="Select category"
                allowClear
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Priority</label>
              <select
                value={issueForm.priority}
                onChange={(e) => setIssueForm((prev) => ({ ...prev, priority: e.target.value as IssuePriority }))}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
              >
                {PRIORITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Description</label>
            <TiptapRichTextEditor
              value={issueForm.description}
              onChange={(html) => setIssueForm((prev) => ({ ...prev, description: html }))}
              placeholder="Enter issue description (optional)"
              minHeight="10rem"
              aria-label="Issue description"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Assignee</label>
            <SearchableSelect
              options={assigneeOptions}
              value={issueForm.assignee_user_id}
              onChange={(v) => setIssueForm((prev) => ({ ...prev, assignee_user_id: v === "" || v === 0 ? "" : Number(v) }))}
              placeholder="Search and select assignee"
              allowClear
            />
          </div>
          {issueFormError ? <p className="text-sm text-red-600 dark:text-red-400">{issueFormError}</p> : null}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeIssueDrawer}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createIssueMutation.isPending || updateIssueMutation.isPending}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500"
            >
              {createIssueMutation.isPending || updateIssueMutation.isPending
                ? "Saving…"
                : editingIssue
                  ? "Save"
                  : "Create Issue"}
            </button>
          </div>
        </form>
      </RightDrawer>

      {/* Category drawer */}
      <RightDrawer
        open={categoryDrawerOpen}
        onClose={closeCategoryDrawer}
        title={editingCategory ? "Edit Category" : "Add Category"}
      >
        <form onSubmit={handleCategorySubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Category Name</label>
            <input
              type="text"
              required
              value={categoryForm.name}
              onChange={(e) => setCategoryForm((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="Enter category name"
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Column Number</label>
            <input
              type="number"
              min={1}
              required
              value={categoryForm.column_number}
              onChange={(e) => setCategoryForm((prev) => ({ ...prev, column_number: parseInt(e.target.value, 10) || 1 }))}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
            />
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Column numbers must be unique and determine the order of categories on the board.
            </p>
          </div>
          {categoryFormError ? <p className="text-sm text-red-600 dark:text-red-400">{categoryFormError}</p> : null}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeCategoryDrawer}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createCategoryMutation.isPending || updateCategoryMutation.isPending}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500"
            >
              {createCategoryMutation.isPending || updateCategoryMutation.isPending
                ? "Saving…"
                : editingCategory
                  ? "Save"
                  : "Add Category"}
            </button>
          </div>
        </form>
      </RightDrawer>

      {/* Comments drawer */}
      <RightDrawer open={commentsIssue !== null} onClose={() => setCommentsIssue(null)} title="Comments">
        <div className="flex h-full flex-col">
          <div className="flex-1 space-y-3 overflow-y-auto">
            {commentsLoading ? (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading comments…</p>
            ) : comments.length === 0 ? (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">No comments yet.</p>
            ) : (
              comments.map((c) => (
                <div key={c.id} className="border-b border-zinc-100 pb-2 dark:border-zinc-800">
                  <div className="mb-1 text-xs text-zinc-500 dark:text-zinc-400">
                    {c.author?.first_name ?? "Unknown"} <span className="text-zinc-400 dark:text-zinc-500">· {new Date(c.created_at).toLocaleString()}</span>
                  </div>
                  <p className="whitespace-pre-line text-sm text-zinc-800 dark:text-zinc-200">{c.text}</p>
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleAddComment} className="mt-4 space-y-2 border-t border-zinc-200 pt-4 dark:border-zinc-700">
            <textarea
              rows={3}
              value={newCommentText}
              onChange={(e) => setNewCommentText(e.target.value)}
              placeholder="Add a comment…"
              required
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={addCommentMutation.isPending || !newCommentText.trim()}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500"
              >
                {addCommentMutation.isPending ? "Posting…" : "Post Comment"}
              </button>
            </div>
          </form>
        </div>
      </RightDrawer>

      {/* Delete issue confirmation */}
      <Dialog
        isOpen={deleteIssueTarget !== null}
        onClose={() => {
          setDeleteIssueTarget(null);
          setDeleteIssueError(null);
        }}
        title="Delete Issue"
        size="sm"
        variant="danger"
      >
        <div className="space-y-4">
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            Are you sure you want to delete{" "}
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">{deleteIssueTarget?.title}</span>? This
            action cannot be undone.
          </p>
          {deleteIssueError ? <p className="text-sm text-red-600 dark:text-red-400">{deleteIssueError}</p> : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setDeleteIssueTarget(null);
                setDeleteIssueError(null);
              }}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDeleteIssue}
              disabled={deleteIssueMutation.isPending}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50 dark:bg-red-500"
            >
              {deleteIssueMutation.isPending ? "Deleting…" : "Delete"}
            </button>
          </div>
        </div>
      </Dialog>

      {/* Delete category confirmation */}
      <Dialog
        isOpen={deleteCategoryTarget !== null}
        onClose={() => {
          setDeleteCategoryTarget(null);
          setDeleteCategoryError(null);
        }}
        title="Delete Category"
        size="sm"
        variant="danger"
      >
        <div className="space-y-4">
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            Are you sure you want to delete{" "}
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">{deleteCategoryTarget?.name}</span>?
            This action cannot be undone.
          </p>
          {deleteCategoryError ? <p className="text-sm text-red-600 dark:text-red-400">{deleteCategoryError}</p> : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setDeleteCategoryTarget(null);
                setDeleteCategoryError(null);
              }}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDeleteCategory}
              disabled={deleteCategoryMutation.isPending}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50 dark:bg-red-500"
            >
              {deleteCategoryMutation.isPending ? "Deleting…" : "Delete"}
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
