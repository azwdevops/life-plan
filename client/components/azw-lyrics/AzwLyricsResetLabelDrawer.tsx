"use client";

import { useState } from "react";
import { RightDrawer } from "@/components/RightDrawer";
import { useResetAzwLyricsLabel } from "@/lib/hooks/use-azw-lyrics";

interface Props {
  open: boolean;
  onClose: () => void;
  labelId: number;
  labelName: string;
}

export function AzwLyricsResetLabelDrawer({ open, onClose, labelId, labelName }: Props) {
  const resetLabel = useResetAzwLyricsLabel();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  const handleClose = () => {
    setPassword("");
    setError(null);
    setResult(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setError(null);
    try {
      const res = await resetLabel.mutateAsync({ labelId, password });
      setResult(res.message);
      setPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reset label");
    }
  };

  return (
    <RightDrawer open={open} onClose={handleClose} title="Reset label" width="sm">
      <div className="p-4">
        <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-300">
          This removes the label &ldquo;{labelName}&rdquo; from every song that currently has it. The label itself is
          kept, it just won&apos;t be attached to any songs anymore. This cannot be undone. Enter your password to
          confirm.
        </p>

        {result ? (
          <p className="mb-4 text-sm text-green-700 dark:text-green-400">{result}</p>
        ) : (
          <form onSubmit={handleSubmit}>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              autoFocus
              className="mb-3 w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
            />
            {error && <p className="mb-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={!password || resetLabel.isPending}
                className="rounded-md bg-red-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {resetLabel.isPending ? "Resetting…" : "Reset label"}
              </button>
              <button
                type="button"
                onClick={handleClose}
                disabled={resetLabel.isPending}
                className="rounded-md border border-gray-300 px-4 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </RightDrawer>
  );
}
