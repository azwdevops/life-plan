"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RightDrawer } from "@/components/RightDrawer";
import { YoutubeActionsMenu } from "@/components/music-business/YoutubeActionsMenu";
import {
  createPublishingPlatform,
  deletePublishingPlatform,
  updatePublishingPlatform,
  type PublishingPlatform,
} from "@/lib/api/publishing";

const fieldClass =
  "rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100";
const inputClass = `min-w-0 md:flex-1 ${fieldClass}`;
const limitClass = `min-w-0 flex-1 md:w-32 md:flex-none ${fieldClass}`;
const buttonClass = "shrink-0 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50";

export function PublishingPlatformsDrawer({
  open,
  onClose,
  token,
  platforms,
}: {
  open: boolean;
  onClose: () => void;
  token: string;
  platforms: PublishingPlatform[];
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [limit, setLimit] = useState("");
  const [editing, setEditing] = useState<{ id: number; name: string; limit: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["publishing-platforms"] });
  const onError = (e: Error) => setError(e.message);

  const add = useMutation({
    mutationFn: () => createPublishingPlatform(token, { name: name.trim(), weekly_limit: Number(limit) || null }),
    onSuccess: () => {
      setName("");
      setLimit("");
      setError(null);
      refresh();
    },
    onError,
  });
  const update = useMutation({
    mutationFn: (draft: { id: number; name: string; limit: string }) =>
      updatePublishingPlatform(token, draft.id, { name: draft.name.trim(), weekly_limit: Number(draft.limit) || null }),
    onSuccess: () => {
      setEditing(null);
      setError(null);
      refresh();
    },
    onError,
  });
  const remove = useMutation({
    mutationFn: (id: number) => deletePublishingPlatform(token, id),
    onSuccess: () => {
      setError(null);
      refresh();
    },
    onError,
  });

  return (
    <RightDrawer open={open} onClose={onClose} title="Platforms">
      <div className="space-y-3 p-4">
        <form
          className="flex flex-col gap-2 md:flex-row md:items-center"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) add.mutate();
          }}
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Platform name"
            maxLength={80}
            className={inputClass}
          />
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={1000}
              step={1}
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              placeholder="Weekly limit"
              aria-label="Weekly limit"
              className={limitClass}
            />
            <button type="submit" disabled={!name.trim() || add.isPending} className={buttonClass}>
              Add
            </button>
          </div>
        </form>
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {platforms.map((platform) => (
            <li key={platform.id} className="py-2">
              {editing?.id === platform.id ? (
                <form
                  className="flex flex-col gap-2 md:flex-row md:items-center"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (editing.name.trim()) update.mutate(editing);
                  }}
                >
                  <input
                    autoFocus
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    aria-label="Platform name"
                    maxLength={80}
                    className={inputClass}
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      step={1}
                      value={editing.limit}
                      onChange={(e) => setEditing({ ...editing, limit: e.target.value })}
                      placeholder="Weekly limit"
                      aria-label="Weekly limit"
                      className={limitClass}
                    />
                    <button type="submit" disabled={!editing.name.trim() || update.isPending} className={buttonClass}>
                      Save
                    </button>
                    <button type="button" onClick={() => setEditing(null)} className="shrink-0 text-sm text-zinc-500">
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm text-zinc-800 dark:text-zinc-200">{platform.name}</span>
                  <span className="shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
                    {platform.weekly_limit ? `${platform.weekly_limit} per week` : "No limit"}
                  </span>
                  <YoutubeActionsMenu
                    items={[
                      {
                        label: "Edit",
                        onClick: () =>
                          setEditing({
                            id: platform.id,
                            name: platform.name,
                            limit: platform.weekly_limit?.toString() ?? "",
                          }),
                      },
                      { label: "Remove", destructive: true, onClick: () => remove.mutate(platform.id) },
                    ]}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </RightDrawer>
  );
}
