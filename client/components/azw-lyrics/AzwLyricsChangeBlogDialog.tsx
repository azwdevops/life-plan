"use client";

import { useState } from "react";
import { useAzwLyricsBlog } from "./AzwLyricsBlogContext";
import { useCreateAzwLyricsBlog, useDeleteAzwLyricsBlog, useUpdateAzwLyricsBlog } from "@/lib/hooks/use-azw-lyrics";
import type { AzwLyricsBlogApi } from "@/lib/api/azw-lyrics";

function slugify(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, "-");
}

export function AzwLyricsChangeBlogDialog({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { blogs, isLoading, setActiveBlogSlug } = useAzwLyricsBlog();
  const createBlog = useCreateAzwLyricsBlog();
  const updateBlog = useUpdateAzwLyricsBlog();
  const deleteBlog = useDeleteAzwLyricsBlog();

  const [showAddBlog, setShowAddBlog] = useState(false);
  const [editingBlog, setEditingBlog] = useState<AzwLyricsBlogApi | null>(null);
  const [blogName, setBlogName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [deletingBlog, setDeletingBlog] = useState<AzwLyricsBlogApi | null>(null);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const blogSlug = slugify(blogName);
  const showBlogForm = showAddBlog || Boolean(editingBlog);

  const resetForm = () => {
    setShowAddBlog(false);
    setEditingBlog(null);
    setBlogName("");
    setError(null);
  };

  const openDeleteConfirm = (blog: AzwLyricsBlogApi) => {
    resetForm();
    setDeletingBlog(blog);
    setDeletePassword("");
    setDeleteError(null);
  };

  const cancelDelete = () => {
    setDeletingBlog(null);
    setDeletePassword("");
    setDeleteError(null);
  };

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deletingBlog || !deletePassword) return;
    setDeleteError(null);
    try {
      await deleteBlog.mutateAsync({ blogId: deletingBlog.id, password: deletePassword });
      cancelDelete();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed to delete blog");
    }
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const openAddForm = () => {
    cancelDelete();
    setEditingBlog(null);
    setShowAddBlog(true);
    setBlogName("");
  };

  const openEditForm = (blog: AzwLyricsBlogApi) => {
    cancelDelete();
    setShowAddBlog(false);
    setEditingBlog(blog);
    setBlogName(blog.name);
  };

  const handleActivate = (slug: string) => {
    setActiveBlogSlug(slug);
    handleClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blogName.trim() || !blogSlug) return;
    setError(null);
    try {
      if (editingBlog) {
        await updateBlog.mutateAsync({ blogId: editingBlog.id, data: { name: blogName.trim(), slug: blogSlug } });
      } else {
        await createBlog.mutateAsync({ name: blogName.trim(), slug: blogSlug });
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save blog");
    }
  };

  if (!isOpen) return null;

  const isSaving = createBlog.isPending || updateBlog.isPending;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl bg-white shadow-xl dark:bg-gray-800">
        <div className="border-b border-gray-200 px-4 py-3 dark:border-gray-700">
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">Select Lyrics blog</h2>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {showBlogForm && (
            <form onSubmit={handleSubmit} className="mb-4 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
              <p className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-200">
                {editingBlog ? "Edit blog" : "New blog"}
              </p>
              <input
                type="text"
                value={blogName}
                onChange={(e) => setBlogName(e.target.value)}
                placeholder="Blog name"
                autoFocus
                className="mb-2 w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
              />
              <input
                type="text"
                value={blogSlug}
                disabled
                className="mb-1 w-full rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-400"
              />
              <p className="mb-3 text-xs text-gray-400">Slug is generated from the blog name</p>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={!blogName.trim() || !blogSlug || isSaving}
                  className="rounded-md bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {isSaving ? "Saving…" : editingBlog ? "Save changes" : "Create blog"}
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  disabled={isSaving}
                  className="rounded-md border border-gray-300 px-4 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {error && <p className="mb-3 text-sm text-red-600 dark:text-red-400">{error}</p>}

          {deletingBlog && (
            <form
              onSubmit={handleDelete}
              className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 dark:border-red-900/50 dark:bg-red-900/10"
            >
              <p className="mb-2 text-sm font-medium text-red-800 dark:text-red-300">
                Delete &ldquo;{deletingBlog.name}&rdquo;? This permanently removes all of its labels, lyrics,
                playlists, and videos. Enter your password to confirm.
              </p>
              <input
                type="password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Password"
                autoFocus
                className="mb-3 w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
              />
              {deleteError && <p className="mb-3 text-sm text-red-600 dark:text-red-400">{deleteError}</p>}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={!deletePassword || deleteBlog.isPending}
                  className="rounded-md bg-red-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {deleteBlog.isPending ? "Deleting…" : "Delete blog"}
                </button>
                <button
                  type="button"
                  onClick={cancelDelete}
                  disabled={deleteBlog.isPending}
                  className="rounded-md border border-gray-300 px-4 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
            {isLoading ? (
              <p className="p-4 text-center text-sm text-gray-500 dark:text-gray-400">Loading…</p>
            ) : blogs.length === 0 ? (
              <p className="p-4 text-center text-sm text-gray-500 dark:text-gray-400">No blogs found</p>
            ) : (
              <ul className="divide-y divide-gray-200 dark:divide-gray-700">
                {blogs.map((blog) => (
                  <li key={blog.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <span className="truncate text-sm text-gray-800 dark:text-gray-100">{blog.name}</span>
                    <div className="flex flex-shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={() => openEditForm(blog)}
                        disabled={showBlogForm}
                        className="rounded-md border border-gray-300 px-3 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => openDeleteConfirm(blog)}
                        disabled={showBlogForm}
                        className="rounded-md border border-red-300 px-3 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-900/20"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => handleActivate(blog.slug)}
                        className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                      >
                        Activate
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-gray-200 px-4 py-3 dark:border-gray-700">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-md bg-red-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-red-700"
          >
            Close
          </button>
          <button
            type="button"
            onClick={openAddForm}
            disabled={showBlogForm}
            className="rounded-md border border-gray-300 px-4 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
          >
            + Add new blog
          </button>
        </div>
      </div>
    </div>
  );
}
