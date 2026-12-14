"use client";

import { useState } from "react";
import { useAzwLyricsBlog } from "./AzwLyricsBlogContext";
import { AzwLyricsImportSection } from "./AzwLyricsImportDialog";
import { useCreateAzwLyricsLabel, useDeleteAzwLyricsLabel, useUpdateAzwLyricsLabel } from "@/lib/hooks/use-azw-lyrics";
import type { AzwLyricsLabelApi } from "@/lib/api/azw-lyrics";

export function AzwLyricsHomeContent() {
  const { activeBlog, labels, isLoading, blogs } = useAzwLyricsBlog();

  if (isLoading) {
    return <div className="p-4 text-sm text-gray-500 dark:text-gray-400 md:p-6">Loading…</div>;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-400 to-purple-600 pb-8 pt-6 transition-colors duration-300 dark:from-indigo-900 dark:to-purple-900">
      <div className="mx-auto max-w-4xl px-4">
        {blogs.length === 0 ? (
          <div className="rounded-xl bg-white p-6 text-center shadow-lg dark:bg-gray-800">
            <p className="text-sm text-gray-600 dark:text-gray-300">
              No blogs yet. Open the menu in the top right and choose &ldquo;Change Blog&rdquo; to create one.
            </p>
          </div>
        ) : activeBlog ? (
          <AzwLyricsLabelsPanel blogId={activeBlog.id} labels={labels} />
        ) : (
          <div className="rounded-xl bg-white p-6 text-center shadow-lg dark:bg-gray-800">
            <p className="text-sm text-gray-600 dark:text-gray-300">
              No blog selected. Open the menu in the top right and choose &ldquo;Change Blog&rdquo;.
            </p>
          </div>
        )}

        <AzwLyricsImportSection />
      </div>
    </div>
  );
}

function AzwLyricsLabelsPanel({ blogId, labels }: { blogId: number; labels: AzwLyricsLabelApi[] }) {
  const createLabel = useCreateAzwLyricsLabel();
  const updateLabel = useUpdateAzwLyricsLabel();
  const deleteLabel = useDeleteAzwLyricsLabel();

  const [newLabelName, setNewLabelName] = useState("");
  const [editingLabel, setEditingLabel] = useState<AzwLyricsLabelApi | null>(null);
  const [editingName, setEditingName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleCreateLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const name = newLabelName.trim();
    if (!name) return;
    try {
      await createLabel.mutateAsync({ name, blog_id: blogId });
      setNewLabelName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create label");
    }
  };

  const startEditing = (label: AzwLyricsLabelApi) => {
    setEditingLabel(label);
    setEditingName(label.name);
  };

  const handleUpdateLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLabel) return;
    setError(null);
    try {
      await updateLabel.mutateAsync({ labelId: editingLabel.id, data: { name: editingName.trim() } });
      setEditingLabel(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update label");
    }
  };

  const handleDeleteLabel = async (label: AzwLyricsLabelApi) => {
    setError(null);
    try {
      await deleteLabel.mutateAsync(label.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete label");
    }
  };

  return (
    <div className="rounded-xl bg-white p-4 shadow-lg dark:bg-gray-800 md:p-6">
      <h2 className="mb-3 text-sm font-medium text-gray-700 dark:text-gray-200">Labels</h2>

      {labels.length === 0 && (
        <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">No labels yet for this blog.</p>
      )}

      <ul className="mb-4 divide-y divide-gray-200 dark:divide-gray-700">
        {labels.map((label) => (
          <li key={label.id} className="flex items-center justify-between gap-2 py-2">
            {editingLabel?.id === label.id ? (
              <form onSubmit={handleUpdateLabel} className="flex flex-1 items-center gap-2">
                <input
                  type="text"
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  autoFocus
                  className="flex-1 rounded-md border border-gray-300 px-2 py-1 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
                />
                <button
                  type="submit"
                  disabled={updateLabel.isPending}
                  className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingLabel(null)}
                  className="rounded-md px-3 py-1 text-xs font-medium text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <>
                <span className="flex-1 truncate text-sm text-gray-800 dark:text-gray-100">{label.name}</span>
                <button
                  type="button"
                  onClick={() => startEditing(label)}
                  className="rounded-md px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-900/30"
                >
                  Rename
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteLabel(label)}
                  disabled={deleteLabel.isPending}
                  className="rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-900/30"
                >
                  Delete
                </button>
              </>
            )}
          </li>
        ))}
      </ul>

      <form onSubmit={handleCreateLabel} className="flex gap-2">
        <input
          type="text"
          value={newLabelName}
          onChange={(e) => setNewLabelName(e.target.value)}
          placeholder="New label name…"
          className="flex-1 rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
        />
        <button
          type="submit"
          disabled={createLabel.isPending || !newLabelName.trim()}
          className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          Add
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
