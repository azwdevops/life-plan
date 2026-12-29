"use client";

import { useEffect, useState } from "react";
import { Dialog } from "@/components/Dialog";
import { QuickTrackerRowMenu } from "@/components/QuickTrackerRowMenu";
import { RightDrawer } from "@/components/RightDrawer";
import { useAuth } from "@/lib/hooks/use-auth";
import {
  deleteYoutubeChannelTip,
  saveYoutubeChannelTip,
  type YoutubeChannelTip,
  type YoutubeChannelTipList,
} from "@/lib/api/youtube";

export const ALL_CHANNELS = "all";

export function YoutubeTipsTab({
  data,
  isLoading,
  loadError,
  onChanged,
  search,
  channelFilter,
  addOpen,
  onAddClose,
}: {
  data: YoutubeChannelTipList | undefined;
  isLoading: boolean;
  loadError: Error | null;
  onChanged: () => void;
  search: string;
  channelFilter: string | number;
  addOpen: boolean;
  onAddClose: () => void;
}) {
  const { token } = useAuth();
  const [editing, setEditing] = useState<YoutubeChannelTip | null>(null);
  const [deleting, setDeleting] = useState<YoutubeChannelTip | null>(null);
  const [text, setText] = useState("");
  const [appliesToAll, setAppliesToAll] = useState(false);
  const [channelIds, setChannelIds] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const channels = data?.channels ?? [];
  const tips = data?.tips ?? [];
  const formOpen = addOpen || editing !== null;

  useEffect(() => {
    if (!addOpen) return;
    setText("");
    setError(null);
    setAppliesToAll(channelFilter === ALL_CHANNELS);
    setChannelIds(channelFilter === ALL_CHANNELS ? [] : [Number(channelFilter)]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addOpen]);

  const startEdit = (tip: YoutubeChannelTip) => {
    setText(tip.text);
    setAppliesToAll(tip.applies_to_all);
    setChannelIds(tip.channel_ids);
    setError(null);
    setEditing(tip);
  };

  const closeForm = () => {
    setEditing(null);
    onAddClose();
  };

  const canSave = text.trim() !== "" && (appliesToAll || channelIds.length > 0) && !saving;

  const handleSave = async () => {
    if (!token || !canSave) return;
    setSaving(true);
    setError(null);
    try {
      await saveYoutubeChannelTip(token, editing?.id ?? null, {
        text: text.trim(),
        applies_to_all: appliesToAll,
        channel_ids: appliesToAll ? [] : channelIds,
      });
      closeForm();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save tip");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!token || !deleting) return;
    const tip = deleting;
    setDeleting(null);
    setError(null);
    try {
      await deleteYoutubeChannelTip(token, tip.id);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete tip");
    }
  };

  const toggleChannel = (id: number) =>
    setChannelIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const channelNames = new Map(channels.map((c) => [c.id, c.name]));
  const term = search.trim().toLowerCase();
  const visibleTips = tips.filter(
    (tip) =>
      (channelFilter === ALL_CHANNELS ||
        tip.applies_to_all ||
        tip.channel_ids.includes(Number(channelFilter))) &&
      tip.text.toLowerCase().includes(term)
  );

  return (
    <div className="flex flex-col gap-3">
      {!formOpen && (error || loadError) ? (
        <p className="text-sm text-red-600 dark:text-red-400">{error ?? loadError?.message}</p>
      ) : null}
      {isLoading ? (
        <p className="p-2 text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>
      ) : visibleTips.length === 0 ? (
        <p className="p-2 text-sm text-zinc-500 dark:text-zinc-400">
          {tips.length === 0 ? "No tips yet." : "No tips match your filter."}
        </p>
      ) : (
        <ul
          role="list"
          className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800"
        >
          {visibleTips.map((tip) => (
            <li
              key={tip.id}
              className="flex min-w-0 items-start gap-2 border-t border-zinc-200 px-3 py-2 first:border-t-0 dark:border-zinc-800"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <p className="whitespace-pre-wrap break-words text-sm text-zinc-900 dark:text-zinc-100">
                  {tip.text}
                </p>
                <div className="flex flex-wrap gap-1">
                  {(tip.applies_to_all
                    ? ["All channels"]
                    : tip.channel_ids.map((id) => channelNames.get(id) ?? "")
                  ).map((name) => (
                    <span
                      key={name}
                      className="rounded-md bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-200"
                    >
                      {name}
                    </span>
                  ))}
                </div>
              </div>
              <QuickTrackerRowMenu onEdit={() => startEdit(tip)} onDeleteClick={() => setDeleting(tip)} />
            </li>
          ))}
        </ul>
      )}

      <RightDrawer
        open={formOpen}
        onClose={closeForm}
        title={editing ? "Edit tip" : "New tip"}
        stackLevel={1}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={closeForm}
              className="flex-1 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200 md:flex-none"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={!canSave}
              className="flex-1 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 md:flex-none"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
          <label className="flex flex-col gap-1 text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Tip
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={5}
              maxLength={2000}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-normal text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </label>
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-sm font-medium text-zinc-700 dark:text-zinc-300">Channels</legend>
            <label className="flex items-center gap-2 py-1.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <input
                type="checkbox"
                checked={appliesToAll}
                onChange={(e) => setAppliesToAll(e.target.checked)}
                className="h-4 w-4"
              />
              All channels
            </label>
            {channels.map((c) => (
              <label
                key={c.id}
                className="flex items-center gap-2 py-1.5 text-sm text-zinc-900 dark:text-zinc-100"
              >
                <input
                  type="checkbox"
                  checked={appliesToAll || channelIds.includes(c.id)}
                  disabled={appliesToAll}
                  onChange={() => toggleChannel(c.id)}
                  className="h-4 w-4"
                />
                {c.name}
              </label>
            ))}
          </fieldset>
        </div>
      </RightDrawer>

      <Dialog isOpen={deleting !== null} onClose={() => setDeleting(null)} title="Delete tip" size="sm">
        <div className="space-y-4">
          <p className="text-sm text-zinc-700 dark:text-zinc-300">Delete this tip? This cannot be undone.</p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleting(null)}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleDelete()}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
            >
              Delete
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
