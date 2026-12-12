"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RightDrawer } from "@/components/RightDrawer";
import { Dialog } from "@/components/Dialog";
import { RowActionsMenu } from "@/components/azw-books/RowActionsMenu";
import { usePageHeaderActions } from "@/contexts/PageHeaderActionsContext";
import { useAuth } from "@/lib/hooks/use-auth";
import { checkOpsGuardianProjectUrl, type OpsGuardianProjectApi } from "@/lib/api/ops-guardian-projects";
import {
  useOpsGuardianProjects,
  useCreateOpsGuardianProject,
  useUpdateOpsGuardianProject,
  useDeleteOpsGuardianProject,
} from "@/lib/hooks/use-ops-guardian-projects";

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

function IconExternalLink({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3"
      />
    </svg>
  );
}

function StatusBadge({ status }: { status: "Online" | "Offline" | "Checking" | null }) {
  if (status === "Checking") {
    return <span className="text-xs text-zinc-500 dark:text-zinc-400">Checking…</span>;
  }
  if (status === "Online") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700 dark:bg-green-900/40 dark:text-green-300">
        <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
        Online
      </span>
    );
  }
  if (status === "Offline") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700 dark:bg-red-900/40 dark:text-red-300">
        <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
        Offline
      </span>
    );
  }
  return (
    <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
      Not Live
    </span>
  );
}

interface FormState {
  name: string;
  url: string;
  is_live: boolean;
}

interface ProjectStatusState {
  status: "Online" | "Offline" | "Checking";
  responseTimeMs: number | null;
  lastCheckedAt: Date | null;
}

const EMPTY_FORM: FormState = { name: "", url: "", is_live: false };

export function OpsGuardianProjectsListContent() {
  const { token } = useAuth();
  const { data: projects = [], isLoading } = useOpsGuardianProjects();
  const createMutation = useCreateOpsGuardianProject();
  const updateMutation = useUpdateOpsGuardianProject();
  const deleteMutation = useDeleteOpsGuardianProject();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<OpsGuardianProjectApi | null>(null);
  const [formData, setFormData] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<OpsGuardianProjectApi | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [projectStatus, setProjectStatus] = useState<Record<number, ProjectStatusState>>({});

  const checkProjectStatus = useCallback(
    async (project: OpsGuardianProjectApi) => {
      if (!token) return;
      setProjectStatus((prev) => ({
        ...prev,
        [project.id]: { status: "Checking", responseTimeMs: null, lastCheckedAt: null },
      }));
      const result = await checkOpsGuardianProjectUrl(token, project.url);
      setProjectStatus((prev) => ({
        ...prev,
        [project.id]: {
          status: result.status,
          responseTimeMs: result.response_time_ms,
          lastCheckedAt: new Date(),
        },
      }));
    },
    [token]
  );

  const refreshAllStatuses = useCallback(() => {
    projects.filter((p) => p.is_live).forEach((project) => void checkProjectStatus(project));
  }, [projects, checkProjectStatus]);

  useEffect(() => {
    refreshAllStatuses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects, token]);

  const openAddDrawer = () => {
    setEditingProject(null);
    setFormData(EMPTY_FORM);
    setFormError(null);
    setDrawerOpen(true);
  };

  const openEditDrawer = (project: OpsGuardianProjectApi) => {
    setEditingProject(project);
    setFormData({ name: project.name, url: project.url, is_live: project.is_live });
    setFormError(null);
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    setEditingProject(null);
    setFormData(EMPTY_FORM);
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      if (editingProject) {
        await updateMutation.mutateAsync({ projectId: editingProject.id, data: formData });
      } else {
        await createMutation.mutateAsync(formData);
      }
      closeDrawer();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save project");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
      setDeleteTarget(null);
      setDeleteError(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Could not delete project");
    }
  };

  const saving = createMutation.isPending || updateMutation.isPending;
  const anyChecking = Object.values(projectStatus).some((s) => s.status === "Checking");

  const headerActions = useMemo(
    () => [
      {
        label: "Refresh Status",
        onClick: refreshAllStatuses,
        disabled: anyChecking,
        icon: <IconRefresh className="h-4 w-4" />,
      },
      {
        label: "Add Project",
        onClick: openAddDrawer,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [anyChecking, refreshAllStatuses]
  );
  usePageHeaderActions(headerActions);

  return (
    <div className="container mx-auto px-4 pt-3 pb-6 md:px-6 md:pt-4 md:pb-8">
      {isLoading ? (
        <p className="py-8 text-center text-sm text-zinc-600 dark:text-zinc-400">Loading projects…</p>
      ) : projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white py-10 text-center dark:border-zinc-700 dark:bg-zinc-900">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            No projects yet — use &ldquo;Add Project&rdquo; to create your first one.
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => {
            const status = project.is_live ? projectStatus[project.id] ?? null : null;
            return (
              <li
                key={project.id}
                className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-base font-semibold text-zinc-900 dark:text-zinc-100">
                      {project.name}
                    </h2>
                    <a
                      href={project.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 flex items-center gap-1 truncate text-sm text-blue-600 hover:text-blue-800 dark:text-blue-400"
                    >
                      <IconExternalLink className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{project.url}</span>
                    </a>
                  </div>
                  <RowActionsMenu
                    ariaLabel="More actions for this project"
                    items={[
                      { label: "Edit", onClick: () => openEditDrawer(project) },
                      {
                        label: "Delete",
                        onClick: () => {
                          setDeleteTarget(project);
                          setDeleteError(null);
                        },
                        danger: true,
                      },
                    ]}
                  />
                </div>

                <div className="mt-3 flex items-center justify-between">
                  <StatusBadge status={status?.status ?? (project.is_live ? "Checking" : null)} />
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    {new Date(project.created_at).toLocaleDateString()}
                  </span>
                </div>

                {project.is_live && (
                  <div className="mt-2 space-y-1 divide-y divide-zinc-100 dark:divide-zinc-800">
                    <div className="flex items-center justify-between py-1 text-xs">
                      <span className="text-zinc-500 dark:text-zinc-400">Response Time</span>
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        {status?.responseTimeMs != null ? `${status.responseTimeMs}ms` : "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1 text-xs">
                      <span className="text-zinc-500 dark:text-zinc-400">Last Check</span>
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        {status?.lastCheckedAt ? status.lastCheckedAt.toLocaleTimeString() : "—"}
                      </span>
                    </div>
                  </div>
                )}

                {project.is_live && (
                  <button
                    type="button"
                    onClick={() => void checkProjectStatus(project)}
                    disabled={status?.status === "Checking"}
                    className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    <IconRefresh className={`h-3.5 w-3.5 ${status?.status === "Checking" ? "animate-spin" : ""}`} />
                    Check Status
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <RightDrawer
        open={drawerOpen}
        onClose={closeDrawer}
        title={editingProject ? "Edit Project" : "New Project"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="ops-project-name" className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Project Name
            </label>
            <input
              id="ops-project-name"
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="Enter project name"
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>
          <div>
            <label htmlFor="ops-project-url" className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Project URL
            </label>
            <input
              id="ops-project-url"
              type="url"
              required
              value={formData.url}
              onChange={(e) => setFormData((prev) => ({ ...prev, url: e.target.value }))}
              placeholder="https://example.com"
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={formData.is_live}
              onChange={(e) => setFormData((prev) => ({ ...prev, is_live: e.target.checked }))}
              className="h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-500 dark:border-zinc-600"
            />
            Project is live/deployed
          </label>
          {formError ? <p className="text-sm text-red-600 dark:text-red-400">{formError}</p> : null}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeDrawer}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500"
            >
              {saving ? "Saving…" : editingProject ? "Save" : "Add Project"}
            </button>
          </div>
        </form>
      </RightDrawer>

      <Dialog
        isOpen={deleteTarget !== null}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        title="Delete Project"
        size="sm"
        variant="danger"
      >
        <div className="space-y-4">
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            Are you sure you want to delete{" "}
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">{deleteTarget?.name}</span>? This
            action cannot be undone.
          </p>
          {deleteError ? <p className="text-sm text-red-600 dark:text-red-400">{deleteError}</p> : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setDeleteTarget(null);
                setDeleteError(null);
              }}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={deleteMutation.isPending}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50 dark:bg-red-500"
            >
              {deleteMutation.isPending ? "Deleting…" : "Delete"}
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
