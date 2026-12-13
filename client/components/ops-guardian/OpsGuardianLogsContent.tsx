"use client";

import { useMemo, useState } from "react";
import { RightDrawer } from "@/components/RightDrawer";
import { Dialog } from "@/components/Dialog";
import { SearchableSelect } from "@/components/SearchableSelect";
import { RowActionsMenu } from "@/components/azw-books/RowActionsMenu";
import {
  useCreateOpsGuardianProject,
  useOpsGuardianProjects,
} from "@/lib/hooks/use-ops-guardian-projects";
import {
  useClearOpsGuardianLogFile,
  useReadOpsGuardianLogFile,
  useUpdateOpsGuardianProjectLogs,
} from "@/lib/hooks/use-ops-guardian-logs";
import type { OpsGuardianProjectLogApi } from "@/lib/api/ops-guardian-projects";

function IconCopy({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
      />
    </svg>
  );
}

function IconCheck({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  );
}

interface LogEntryForm {
  id: number | string;
  log_name: string;
  log_location: string;
  enabled: boolean;
}

export function OpsGuardianLogsContent() {
  const { data: projects = [], isLoading: projectsLoading } = useOpsGuardianProjects();
  const readLogFile = useReadOpsGuardianLogFile();
  const clearLogFile = useClearOpsGuardianLogFile();
  const updateLogs = useUpdateOpsGuardianProjectLogs();
  const createProject = useCreateOpsGuardianProject();

  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [selectedLogName, setSelectedLogName] = useState<string>("");
  const [numberOfLines, setNumberOfLines] = useState<number>(30);
  const [logLines, setLogLines] = useState<string[]>([]);
  const [viewerMessage, setViewerMessage] = useState<string | null>(null);
  const [pendingSelectLogName, setPendingSelectLogName] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [configureOpen, setConfigureOpen] = useState(false);
  const [configureLogs, setConfigureLogs] = useState<LogEntryForm[]>([]);
  const [editingEntryId, setEditingEntryId] = useState<number | string | null>(null);
  const [editingEntry, setEditingEntry] = useState<{ log_name: string; log_location: string }>({
    log_name: "",
    log_location: "",
  });
  const [configureError, setConfigureError] = useState<string | null>(null);

  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [clearError, setClearError] = useState<string | null>(null);

  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [createProjectForm, setCreateProjectForm] = useState({ name: "", url: "", is_live: false });
  const [createProjectError, setCreateProjectError] = useState<string | null>(null);

  const selectedProject = useMemo(
    () => projects.find((p) => String(p.id) === selectedProjectId) ?? null,
    [projects, selectedProjectId]
  );
  const availableLogs: OpsGuardianProjectLogApi[] = selectedProject?.logs ?? [];

  const handleProjectChange = (value: string | number) => {
    setSelectedProjectId(String(value));
    setSelectedLogName("");
    setLogLines([]);
    setViewerMessage(null);
  };

  const openCreateProjectDrawer = (name: string) => {
    setCreateProjectForm({ name, url: "", is_live: false });
    setCreateProjectError(null);
    setCreateProjectOpen(true);
  };

  const closeCreateProjectDrawer = () => {
    setCreateProjectOpen(false);
    setCreateProjectForm({ name: "", url: "", is_live: false });
    setCreateProjectError(null);
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateProjectError(null);
    try {
      const created = await createProject.mutateAsync(createProjectForm);
      setSelectedProjectId(String(created.id));
      setSelectedLogName("");
      setLogLines([]);
      setViewerMessage(null);
      closeCreateProjectDrawer();
    } catch (err) {
      setCreateProjectError(err instanceof Error ? err.message : "Could not create project");
    }
  };

  const handleRefresh = async () => {
    if (!selectedProject || !selectedLogName) return;
    setViewerMessage(null);
    try {
      const result = await readLogFile.mutateAsync({
        projectId: selectedProject.id,
        logName: selectedLogName,
        lines: numberOfLines,
      });
      setLogLines(result.lines);
      if (result.lines.length === 0) {
        setViewerMessage("No log lines available.");
      }
    } catch (err) {
      setViewerMessage(err instanceof Error ? err.message : "Failed to read log file");
    }
  };

  const handleCopy = async () => {
    if (logLines.length === 0) return;
    try {
      await navigator.clipboard.writeText(logLines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setViewerMessage("Failed to copy to clipboard");
    }
  };

  const openClearDialog = () => {
    setClearError(null);
    setPassword("");
    setPasswordDialogOpen(true);
  };

  const handleClear = async () => {
    if (!selectedProject || !selectedLogName) return;
    setClearError(null);
    try {
      await clearLogFile.mutateAsync({
        projectId: selectedProject.id,
        logName: selectedLogName,
        password,
      });
      setLogLines([]);
      setViewerMessage("Log file cleared.");
      setPasswordDialogOpen(false);
      setPassword("");
    } catch (err) {
      setClearError(err instanceof Error ? err.message : "Failed to clear log file");
    }
  };

  const openConfigureDrawer = () => {
    setConfigureError(null);
    setEditingEntryId(null);
    if (selectedProject) {
      setConfigureLogs(
        (selectedProject.logs ?? []).map((log) => ({
          id: log.id,
          log_name: log.log_name,
          log_location: log.log_location,
          enabled: log.enabled,
        }))
      );
    } else {
      setConfigureLogs([]);
    }
    setConfigureOpen(true);
  };

  const closeConfigureDrawer = () => {
    setConfigureOpen(false);
    setConfigureLogs([]);
    setEditingEntryId(null);
    setConfigureError(null);
    setPendingSelectLogName(null);
  };

  const addLogEntry = () => {
    const newEntry: LogEntryForm = { id: `new-${Date.now()}`, log_name: "", log_location: "", enabled: true };
    setConfigureLogs((prev) => [...prev, newEntry]);
    setEditingEntryId(newEntry.id);
    setEditingEntry({ log_name: "", log_location: "" });
  };

  const handleCreateLogName = (name: string) => {
    if (!selectedProject) return;
    setConfigureError(null);
    setConfigureLogs(
      (selectedProject.logs ?? []).map((log) => ({
        id: log.id,
        log_name: log.log_name,
        log_location: log.log_location,
        enabled: log.enabled,
      }))
    );
    const newEntry: LogEntryForm = { id: `new-${Date.now()}`, log_name: name, log_location: "", enabled: true };
    setConfigureLogs((prev) => [...prev, newEntry]);
    setEditingEntryId(newEntry.id);
    setEditingEntry({ log_name: name, log_location: "" });
    setPendingSelectLogName(name);
    setConfigureOpen(true);
  };

  const removeLogEntry = (id: number | string) => {
    setConfigureLogs((prev) => prev.filter((entry) => entry.id !== id));
    if (editingEntryId === id) setEditingEntryId(null);
  };

  const startEditingEntry = (entry: LogEntryForm) => {
    setEditingEntryId(entry.id);
    setEditingEntry({ log_name: entry.log_name, log_location: entry.log_location });
  };

  const saveEditingEntry = () => {
    setConfigureLogs((prev) =>
      prev.map((entry) =>
        entry.id === editingEntryId
          ? { ...entry, log_name: editingEntry.log_name, log_location: editingEntry.log_location }
          : entry
      )
    );
    setEditingEntryId(null);
  };

  const handleSaveConfiguration = async () => {
    if (!selectedProject) return;
    setConfigureError(null);
    try {
      await updateLogs.mutateAsync({
        projectId: selectedProject.id,
        logs: configureLogs.map(({ log_name, log_location, enabled }) => ({ log_name, log_location, enabled })),
      });
      if (pendingSelectLogName) {
        setSelectedLogName(pendingSelectLogName);
        setPendingSelectLogName(null);
      }
      closeConfigureDrawer();
    } catch (err) {
      setConfigureError(err instanceof Error ? err.message : "Failed to save log configuration");
    }
  };

  return (
    <div className="container mx-auto px-4 pt-3 pb-6 md:px-6 md:pt-4 md:pb-8">
      <div className="mb-6 flex flex-col gap-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:gap-2">
          <div className="flex-1">
            <label className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400">Platform</label>
            <SearchableSelect
              options={projects
                .slice()
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((p) => ({ value: p.id, label: p.name }))}
              value={selectedProjectId}
              onChange={handleProjectChange}
              placeholder={projectsLoading ? "Loading…" : "Select platform"}
              disabled={projectsLoading}
              onCreateNew={openCreateProjectDrawer}
              createNewLabel={(name) => `Create project "${name}"`}
              className="w-full"
            />
          </div>

          <div className="flex-1">
            <label className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400">Log file</label>
            <SearchableSelect
              options={availableLogs.map((log) => ({ value: log.log_name, label: log.log_name }))}
              value={selectedLogName}
              onChange={(value) => {
                setSelectedLogName(String(value));
                setLogLines([]);
                setViewerMessage(null);
              }}
              placeholder="Select log"
              disabled={!selectedProject}
              onCreateNew={selectedProject ? handleCreateLogName : undefined}
              createNewLabel={(name) => `Create log "${name}"`}
              className="w-full"
            />
          </div>

          <div className="flex items-end gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400">Lines</label>
              <input
                type="number"
                min={1}
                max={1000}
                value={numberOfLines}
                onChange={(e) => setNumberOfLines(parseInt(e.target.value, 10) || 30)}
                className="w-20 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={readLogFile.isPending || !selectedProject || !selectedLogName}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-700 disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              {readLogFile.isPending ? "Refreshing…" : "Refresh"}
            </button>
            <button
              type="button"
              onClick={handleCopy}
              disabled={logLines.length === 0}
              aria-label="Copy log contents"
              title="Copy log contents"
              className="rounded-lg border border-zinc-300 bg-white p-2 text-zinc-700 disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              {copied ? <IconCheck className="h-4 w-4" /> : <IconCopy className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={openClearDialog}
              disabled={!selectedProject || !selectedLogName}
              className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50 dark:bg-red-500"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={openConfigureDrawer}
              disabled={!selectedProject}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-700 disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Configure Logs
            </button>
          </div>
        </div>
      </div>

      <div className="h-96 overflow-y-auto rounded-lg bg-zinc-900 p-4 font-mono text-sm">
        {logLines.length === 0 ? (
          <div className="py-8 text-center text-zinc-500">
            {viewerMessage ?? (!selectedProject || !selectedLogName
              ? "Select a platform and log file, then Refresh."
              : "No log lines loaded yet.")}
          </div>
        ) : (
          <div className="space-y-1">
            {logLines.map((line, index) => (
              <div key={index} className="break-words text-zinc-300">
                {line}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Configure Logs drawer */}
      <RightDrawer open={configureOpen} onClose={closeConfigureDrawer} title="Configure Logs">
        <div className="space-y-4">
          {selectedProject ? (
            <>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Logs for {selectedProject.name}
                </h3>
                <button
                  type="button"
                  onClick={addLogEntry}
                  className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  + Add Log
                </button>
              </div>

              {configureLogs.length === 0 ? (
                <p className="py-4 text-center text-sm text-zinc-500 dark:text-zinc-400">
                  No logs configured. Click &ldquo;Add Log&rdquo; to get started.
                </p>
              ) : (
                <ul className="space-y-3">
                  {configureLogs.map((entry) => (
                    <li
                      key={entry.id}
                      className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-700"
                    >
                      {editingEntryId === entry.id ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            required
                            value={editingEntry.log_name}
                            onChange={(e) => setEditingEntry((prev) => ({ ...prev, log_name: e.target.value }))}
                            placeholder="Log name"
                            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
                          />
                          <input
                            type="text"
                            required
                            value={editingEntry.log_location}
                            onChange={(e) => setEditingEntry((prev) => ({ ...prev, log_location: e.target.value }))}
                            placeholder="Log file path on this server"
                            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingEntryId(null)}
                              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={saveEditingEntry}
                              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white dark:bg-blue-500"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                              {entry.log_name || "Not set"}
                            </p>
                            <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                              {entry.log_location || "Not set"}
                            </p>
                          </div>
                          <RowActionsMenu
                            ariaLabel="More actions for this log"
                            items={[
                              { label: "Edit", onClick: () => startEditingEntry(entry) },
                              { label: "Delete", onClick: () => removeLogEntry(entry.id), danger: true },
                            ]}
                          />
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {configureError ? <p className="text-sm text-red-600 dark:text-red-400">{configureError}</p> : null}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeConfigureDrawer}
                  className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveConfiguration}
                  disabled={updateLogs.isPending}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 dark:bg-blue-500"
                >
                  {updateLogs.isPending ? "Saving…" : "Save Configuration"}
                </button>
              </div>
            </>
          ) : (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">Select a platform first.</p>
          )}
        </div>
      </RightDrawer>

      {/* Create Project drawer, opened from the Platform select's "Create" option */}
      <RightDrawer open={createProjectOpen} onClose={closeCreateProjectDrawer} title="New Project">
        <form onSubmit={handleCreateProject} className="space-y-4">
          <div>
            <label htmlFor="create-project-name" className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Project Name
            </label>
            <input
              id="create-project-name"
              type="text"
              required
              value={createProjectForm.name}
              onChange={(e) => setCreateProjectForm((prev) => ({ ...prev, name: e.target.value }))}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>
          <div>
            <label htmlFor="create-project-url" className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Project URL
            </label>
            <input
              id="create-project-url"
              type="url"
              required
              value={createProjectForm.url}
              onChange={(e) => setCreateProjectForm((prev) => ({ ...prev, url: e.target.value }))}
              placeholder="https://example.com"
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={createProjectForm.is_live}
              onChange={(e) => setCreateProjectForm((prev) => ({ ...prev, is_live: e.target.checked }))}
              className="h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-500 dark:border-zinc-600"
            />
            Project is live/deployed
          </label>
          {createProjectError ? <p className="text-sm text-red-600 dark:text-red-400">{createProjectError}</p> : null}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeCreateProjectDrawer}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createProject.isPending}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 dark:bg-blue-500"
            >
              {createProject.isPending ? "Saving…" : "Add Project"}
            </button>
          </div>
        </form>
      </RightDrawer>

      {/* Password confirmation for Clear Logs */}
      <Dialog
        isOpen={passwordDialogOpen}
        onClose={() => {
          setPasswordDialogOpen(false);
          setPassword("");
          setClearError(null);
        }}
        title="Password Required"
        size="sm"
        variant="danger"
      >
        <div className="space-y-4">
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            Clearing this log file requires sudo privileges on the server. Enter the deploy account&apos;s password
            to continue.
          </p>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleClear();
            }}
            placeholder="Password"
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
          />
          {clearError ? <p className="text-sm text-red-600 dark:text-red-400">{clearError}</p> : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setPasswordDialogOpen(false);
                setPassword("");
                setClearError(null);
              }}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={!password || clearLogFile.isPending}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 dark:bg-red-500"
            >
              {clearLogFile.isPending ? "Clearing…" : "Clear Logs"}
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
