"use client";

import { useEffect, useId, useState } from "react";
import { RightDrawer } from "@/components/RightDrawer";
import { TiptapRichTextEditor } from "@/components/editor/TiptapRichTextEditor";
import { useCreateAzwLyricsLabel, useCreateAzwLyrics, useUpdateAzwLyrics } from "@/lib/hooks/use-azw-lyrics";
import type { AzwLyricsLabelApi, AzwLyricsLyricsApi } from "@/lib/api/azw-lyrics";
import { getAzwLyricsBeatNumber } from "./azwLyricsBeatNumbers";
import { AzwLyricsLabelPicker } from "./AzwLyricsLabelPicker";
import { AzwLyricsRemoveWhitespaceDrawer } from "./AzwLyricsRemoveWhitespaceDrawer";

interface AzwLyricsLyricsFormProps {
  open: boolean;
  onClose: () => void;
  blogId: number;
  labels: AzwLyricsLabelApi[];
  /** When set, the form edits this lyric instead of creating a new one. */
  lyrics?: AzwLyricsLyricsApi | null;
}

const fieldLabelClass = "mb-2 block text-sm font-semibold text-indigo-700 dark:text-gray-300";

export function AzwLyricsLyricsForm({ open, onClose, blogId, labels, lyrics }: AzwLyricsLyricsFormProps) {
  const formId = useId();
  const isEdit = Boolean(lyrics);
  const createLyrics = useCreateAzwLyrics();
  const updateLyrics = useUpdateAzwLyrics();
  const createLabel = useCreateAzwLyricsLabel();

  const [title, setTitle] = useState("");
  const [hasChorus, setHasChorus] = useState<"" | "yes" | "no">("");
  const [verses, setVerses] = useState("");
  const [chorus, setChorus] = useState("");
  const [sunoLyrics, setSunoLyrics] = useState("");
  const [sunoStyles, setSunoStyles] = useState("");
  const [isPublished, setIsPublished] = useState(false);
  const [selectedLabelIds, setSelectedLabelIds] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isWhitespaceOpen, setIsWhitespaceOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(lyrics?.title ?? "");
    setHasChorus(lyrics ? (lyrics.has_chorus ? "yes" : "no") : "");
    setVerses(lyrics?.verses ?? "");
    setChorus(lyrics?.chorus ?? "");
    setSunoLyrics(lyrics?.suno_lyrics ?? "");
    setSunoStyles(lyrics?.suno_styles ?? "");
    setIsPublished(lyrics?.is_published ?? false);
    setSelectedLabelIds(lyrics?.labels.map((label) => label.id) ?? []);
    setError(null);
  }, [open, lyrics]);

  const handleCreateLabel = async (name: string) => {
    try {
      return await createLabel.mutateAsync({ name, blog_id: blogId });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create label");
    }
  };

  const handleClose = () => {
    setError(null);
    setIsWhitespaceOpen(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim() || !verses.trim() || selectedLabelIds.length === 0) {
      setError("Title, verses, and at least one label are required");
      return;
    }

    const selectedLabelNames = labels.filter((label) => selectedLabelIds.includes(label.id)).map((l) => l.name);
    const data = {
      title: title.trim(),
      verses,
      chorus: hasChorus === "yes" ? chorus : "",
      has_chorus: hasChorus === "yes",
      blog_id: blogId,
      label_ids: selectedLabelIds,
      beat_number: getAzwLyricsBeatNumber(selectedLabelNames) || null,
      is_published: isPublished,
      suno_lyrics: sunoLyrics || null,
      suno_styles: sunoStyles || null,
    };

    try {
      if (isEdit && lyrics) {
        await updateLyrics.mutateAsync({ lyricsId: lyrics.id, data });
      } else {
        await createLyrics.mutateAsync(data);
      }
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save lyrics");
    }
  };

  const isSaving = createLyrics.isPending || updateLyrics.isPending;

  return (
    <RightDrawer
      open={open}
      onClose={handleClose}
      title={isEdit ? "Edit lyrics" : "Add lyrics"}
      width="5xl"
      actions={
        <>
          <input
            type="text"
            form={formId}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Song title"
            aria-label="Song title"
            required
            className="h-8 min-w-0 flex-1 rounded-md border border-gray-300 px-2.5 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
          />
          <select
            form={formId}
            value={hasChorus}
            onChange={(e) => setHasChorus(e.target.value as "" | "yes" | "no")}
            aria-label="Has chorus"
            required
            className="h-8 w-32 flex-shrink-0 rounded-md border border-gray-300 px-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 sm:w-40"
          >
            <option value="">Chorus?</option>
            <option value="yes">Chorus: Yes</option>
            <option value="no">Chorus: No</option>
          </select>
          <button
            type="submit"
            form={formId}
            disabled={isSaving}
            className="flex-shrink-0 rounded-md bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {isSaving ? "Saving…" : isEdit ? "Save changes" : "Add lyrics"}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="flex flex-col gap-4 p-4">
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <label className={fieldLabelClass}>Labels</label>
            <button
              type="button"
              onClick={() => setIsWhitespaceOpen(true)}
              className="rounded-md border border-indigo-300 px-2.5 py-1 text-xs font-semibold text-indigo-600 transition-colors hover:bg-indigo-50 dark:border-indigo-500 dark:text-indigo-300 dark:hover:bg-indigo-900/30"
            >
              Remove whitespace
            </button>
          </div>
          <AzwLyricsLabelPicker
            labels={labels}
            selectedIds={selectedLabelIds}
            onChange={setSelectedLabelIds}
            onCreateLabel={handleCreateLabel}
          />
        </div>

        <div>
          <label className={fieldLabelClass}>Verses</label>
          <TiptapRichTextEditor value={verses} onChange={setVerses} minHeight="12rem" />
        </div>

        {hasChorus === "yes" && (
          <div>
            <label className={fieldLabelClass}>Chorus</label>
            <TiptapRichTextEditor value={chorus} onChange={setChorus} minHeight="8rem" />
          </div>
        )}

        <div>
          <label className={fieldLabelClass}>Suno lyrics (optional)</label>
          <TiptapRichTextEditor value={sunoLyrics} onChange={setSunoLyrics} minHeight="8rem" />
        </div>

        <div>
          <label className={fieldLabelClass}>Suno styles (optional)</label>
          <TiptapRichTextEditor value={sunoStyles} onChange={setSunoStyles} minHeight="6rem" />
        </div>

        <label className="flex items-center gap-3 text-sm font-semibold text-indigo-700 dark:text-gray-300">
          <input
            type="checkbox"
            checked={isPublished}
            onChange={(e) => setIsPublished(e.target.checked)}
            className="sr-only peer"
          />
          <span className="relative h-6 w-11 rounded-full bg-gray-300 transition-colors duration-200 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform after:duration-200 peer-checked:bg-indigo-600 peer-checked:after:translate-x-5 dark:bg-gray-600" />
          Published
        </label>
      </form>

      <AzwLyricsRemoveWhitespaceDrawer
        open={isWhitespaceOpen}
        onClose={() => setIsWhitespaceOpen(false)}
        onUseLyrics={setVerses}
      />
    </RightDrawer>
  );
}
