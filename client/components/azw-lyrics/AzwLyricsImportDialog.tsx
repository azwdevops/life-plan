"use client";

import { useState } from "react";
import { useImportAzwLyricsData } from "@/lib/hooks/use-azw-lyrics";
import type { AzwLyricsImportResult } from "@/lib/api/azw-lyrics";

export function AzwLyricsImportSection() {
  const importData = useImportAzwLyricsData();
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedPayload, setParsedPayload] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AzwLyricsImportResult | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setResult(null);
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    try {
      const text = await file.text();
      setParsedPayload(JSON.parse(text));
    } catch {
      setParsedPayload(null);
      setError("That file isn't valid JSON.");
    }
  };

  const handleImport = async () => {
    if (!parsedPayload) return;
    setError(null);
    try {
      const summary = await importData.mutateAsync(parsedPayload);
      setResult(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to import data");
    }
  };

  return (
    <div className="mt-6 rounded-xl bg-white p-4 shadow-lg dark:bg-gray-800 md:p-6">
      <h2 className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-200">Import from AZW Lyrics export</h2>
      <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">
        One-off: pick the JSON file exported from the standalone AZW Lyrics app (same account email required).
      </p>

      <input
        type="file"
        accept="application/json"
        onChange={handleFileChange}
        className="mb-3 block w-full text-sm text-gray-700 dark:text-gray-200"
      />

      {fileName && !error && !result && (
        <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">Selected: {fileName}</p>
      )}

      {error && <p className="mb-3 text-sm text-red-600 dark:text-red-400">{error}</p>}

      {result && (
        <div className="mb-3 rounded-md bg-green-50 p-3 text-sm text-green-800 dark:bg-green-900/30 dark:text-green-300">
          Imported {result.blogs} blog(s), {result.labels} label(s), {result.lyrics} lyric(s), {result.videos}{" "}
          video(s), {result.playlists} playlist(s), {result.video_timestamps} timestamp(s).
        </div>
      )}

      <button
        type="button"
        onClick={handleImport}
        disabled={!parsedPayload || importData.isPending || Boolean(result)}
        className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
      >
        {importData.isPending ? "Importing…" : "Import"}
      </button>
    </div>
  );
}
