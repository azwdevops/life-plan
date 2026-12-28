"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RightDrawer } from "@/components/RightDrawer";
import { YoutubeActionsMenu } from "@/components/music-business/YoutubeActionsMenu";
import {
  createPublishingPlatform,
  deletePublishingPlatform,
  renamePublishingPlatform,
  type PublishingPlatform,
} from "@/lib/api/publishing";

const inputClass =
  "min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100";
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
  const [editing, setEditing] = useState<PublishingPlatform | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["publishing-platforms"] });
  const onError = (e: Error) => setError(e.message);

  const add = useMutation({
    mutationFn: () => createPublishingPlatform(token, name.trim()),
    onSuccess: () => {
      setName("");
      setError(null);
      refresh();
    },
    onError,
  });
  const rename = useMutation({
    mutationFn: (platform: PublishingPlatform) => renamePublishingPlatform(token, platform.id, platform.name.trim()),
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
          className="flex items-center gap-2"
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
          <button type="submit" disabled={!name.trim() || add.isPending} className={buttonClass}>
            Add
          </button>
        </form>
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {platforms.map((platform) => (
            <li key={platform.id} className="py-2">
              {editing?.id === platform.id ? (
                <form
                  className="flex items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (editing.name.trim()) rename.mutate(editing);
                  }}
                >
                  <input
                    autoFocus
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    maxLength={80}
                    className={inputClass}
                  />
                  <button type="submit" disabled={!editing.name.trim() || rename.isPending} className={buttonClass}>
                    Save
                  </button>
                  <button type="button" onClick={() => setEditing(null)} className="shrink-0 text-sm text-zinc-500">
                    Cancel
                  </button>
                </form>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-sm text-zinc-800 dark:text-zinc-200">{platform.name}</span>
                  <YoutubeActionsMenu
                    items={[
                      { label: "Rename", onClick: () => setEditing(platform) },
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
