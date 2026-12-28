"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SearchableSelect } from "@/components/SearchableSelect";
import {
  createPublishingVoice,
  getPublishingBooks,
  getPublishingVoices,
  type PublishingVoice,
} from "@/lib/api/publishing";

export function PublishingVoiceSelect({
  token,
  value,
  onChange,
}: {
  token: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<string | null>(null);

  const voicesQuery = useQuery({
    queryKey: ["publishing-voices", token],
    queryFn: () => getPublishingVoices(token),
    enabled: !!token,
  });
  const booksQuery = useQuery({
    queryKey: ["publishing-books", token],
    queryFn: () => getPublishingBooks(token),
    enabled: !!token,
  });

  const names = new Set([
    ...(voicesQuery.data ?? []).map((v) => v.name),
    ...(booksQuery.data ?? []).flatMap((b) => (b.audio_voice ? [b.audio_voice] : [])),
    ...(value ? [value] : []),
  ]);
  const options = [...names].sort((a, b) => a.localeCompare(b)).map((name) => ({ value: name, label: name }));

  const add = useMutation({
    mutationFn: (name: string) => createPublishingVoice(token, name),
    onSuccess: (voice) => {
      queryClient.setQueryData<PublishingVoice[]>(["publishing-voices", token], (current) => [
        ...(current ?? []),
        voice,
      ]);
      onChange(voice.name);
      setDraft(null);
    },
  });

  const submit = () => {
    const name = draft?.trim();
    if (name && !add.isPending) add.mutate(name);
  };

  return (
    <div className="space-y-2">
      <SearchableSelect
        options={options}
        value={value}
        onChange={(next) => {
          onChange(String(next));
          setDraft(null);
        }}
        placeholder="Audio voice (optional)"
        allowClear
        createNewFirst
        onCreateNew={(term) => {
          add.reset();
          setDraft(term.trim());
        }}
        createNewLabel={(term) => (term.trim() ? `+ Add new voice "${term.trim()}"` : "+ Add new voice")}
      />
      {draft !== null && (
        <div className="flex items-center gap-2">
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              submit();
            }}
            placeholder="New voice name"
            aria-label="New voice name"
            maxLength={120}
            className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
          />
          <button
            type="button"
            disabled={!draft.trim() || add.isPending}
            onClick={submit}
            className="shrink-0 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            Save voice
          </button>
          <button type="button" onClick={() => setDraft(null)} className="shrink-0 text-sm text-zinc-500">
            Cancel
          </button>
        </div>
      )}
      {(add.error ?? voicesQuery.error) && (
        <p className="text-sm text-red-600 dark:text-red-400">{(add.error ?? voicesQuery.error)?.message}</p>
      )}
    </div>
  );
}
