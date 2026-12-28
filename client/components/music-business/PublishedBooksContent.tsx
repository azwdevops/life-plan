"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DateField, toDateString } from "@/components/DateField";
import { Dialog } from "@/components/Dialog";
import { RightDrawer } from "@/components/RightDrawer";
import { PublishingPlatformsDrawer } from "@/components/music-business/PublishingPlatformsDrawer";
import { PublishingVoiceSelect } from "@/components/music-business/PublishingVoiceSelect";
import { PublishingWeekReport } from "@/components/music-business/PublishingWeekReport";
import { YoutubeActionsMenu } from "@/components/music-business/YoutubeActionsMenu";
import { usePageHeaderActions } from "@/contexts/PageHeaderActionsContext";
import { useAuth } from "@/lib/hooks/use-auth";
import {
  createPublishingBook,
  deletePublishingBook,
  getPublishingBooks,
  getPublishingPlatforms,
  updatePublishingBook,
  type PublishingBook,
  type PublishingPlatform,
} from "@/lib/api/publishing";

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100";
const primaryClass = "rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50";

function formatDate(value: string): string {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function Status({ publishedOn }: { publishedOn?: string }) {
  return publishedOn ? (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-emerald-600 dark:text-emerald-400">
      <span aria-label="Published">✓</span>
      <span className="text-xs text-zinc-600 dark:text-zinc-300">{formatDate(publishedOn)}</span>
    </span>
  ) : (
    <span className="text-red-500 dark:text-red-400" aria-label="Not published">
      ✗
    </span>
  );
}

function publishedDates(book: PublishingBook): Record<number, string> {
  return Object.fromEntries(book.publications.map((p) => [p.platform_id, p.published_on]));
}

function AddBookDrawer({ open, onClose, token }: { open: boolean; onClose: () => void; token: string }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [voice, setVoice] = useState("");
  const add = useMutation({
    mutationFn: () => createPublishingBook(token, { title: title.trim(), audio_voice: voice.trim() || null }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["publishing-books"] });
      onClose();
    },
  });
  const { reset } = add;

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setVoice("");
    reset();
  }, [open, reset]);

  return (
    <RightDrawer open={open} onClose={onClose} title="Add book">
      <form
        className="space-y-3 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim() && !add.isPending) add.mutate();
        }}
      >
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Book title"
          maxLength={512}
          className={inputClass}
        />
        <PublishingVoiceSelect key={String(open)} token={token} value={voice} onChange={setVoice} />
        {add.error && <p className="text-sm text-red-600 dark:text-red-400">{add.error.message}</p>}
        <button type="submit" disabled={!title.trim() || add.isPending} className={`w-full md:w-auto ${primaryClass}`}>
          Add book
        </button>
      </form>
    </RightDrawer>
  );
}

function UpdateBookDrawer({
  book,
  onClose,
  token,
  platforms,
}: {
  book: PublishingBook | null;
  onClose: () => void;
  token: string;
  platforms: PublishingPlatform[];
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [voice, setVoice] = useState("");
  const [dates, setDates] = useState<Record<number, string>>({});
  const save = useMutation({
    mutationFn: (id: number) =>
      updatePublishingBook(token, id, {
        title: title.trim(),
        audio_voice: voice.trim() || null,
        publications: Object.entries(dates).map(([platformId, date]) => ({
          platform_id: Number(platformId),
          published_on: date,
        })),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["publishing-books"] });
      onClose();
    },
  });
  const { reset } = save;

  useEffect(() => {
    if (!book) return;
    setTitle(book.title);
    setVoice(book.audio_voice ?? "");
    setDates(publishedDates(book));
    reset();
  }, [book, reset]);

  const saved = book ? publishedDates(book) : {};
  const changes = book
    ? (title.trim() !== book.title ? 1 : 0) +
      (voice.trim() !== (book.audio_voice ?? "") ? 1 : 0) +
      platforms.filter((p) => saved[p.id] !== dates[p.id]).length
    : 0;

  const toggle = (platformId: number, checked: boolean) =>
    setDates((current) => {
      const next = { ...current };
      if (checked) next[platformId] = saved[platformId] ?? toDateString(new Date());
      else delete next[platformId];
      return next;
    });

  return (
    <RightDrawer
      open={book !== null}
      onClose={onClose}
      title="Update book"
      footer={
        <div className="flex justify-end border-t border-zinc-200 p-3 dark:border-zinc-800">
          <button
            type="button"
            disabled={!book || !title.trim() || changes === 0 || save.isPending}
            onClick={() => book && save.mutate(book.id)}
            className={`w-full md:w-auto ${primaryClass}`}
          >
            Save changes ({changes})
          </button>
        </div>
      }
    >
      <div className="space-y-3 p-4">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Book title"
          maxLength={512}
          className={inputClass}
        />
        <PublishingVoiceSelect key={book?.id ?? "none"} token={token} value={voice} onChange={setVoice} />
        {save.error && <p className="text-sm text-red-600 dark:text-red-400">{save.error.message}</p>}
        {platforms.length === 0 && <p className="text-sm text-zinc-500">No platforms yet. Add them under Platforms.</p>}
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {platforms.map((platform) => (
            <li key={platform.id} className="flex min-h-12 items-center justify-between gap-3 py-2">
              <label className="flex min-w-0 items-center gap-2 text-sm text-zinc-800 dark:text-zinc-200">
                <input
                  type="checkbox"
                  checked={dates[platform.id] !== undefined}
                  onChange={(e) => toggle(platform.id, e.target.checked)}
                  className="h-4 w-4 shrink-0"
                />
                <span className="truncate">{platform.name}</span>
              </label>
              {dates[platform.id] !== undefined && (
                <DateField
                  value={dates[platform.id]}
                  onChange={(value) => setDates((current) => ({ ...current, [platform.id]: value }))}
                  ariaLabel={`Date published on ${platform.name}`}
                />
              )}
            </li>
          ))}
        </ul>
      </div>
    </RightDrawer>
  );
}

export function PublishedBooksContent() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = token ?? "";
  const [addOpen, setAddOpen] = useState(false);
  const [platformsOpen, setPlatformsOpen] = useState(false);
  const [editing, setEditing] = useState<PublishingBook | null>(null);
  const [removing, setRemoving] = useState<PublishingBook | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [showReport, setShowReport] = useState(false);

  const headerActions = useMemo(
    () => [
      { label: "Add book", onClick: () => setAddOpen(true), icon: <span aria-hidden>➕</span> },
      { label: "Platforms", onClick: () => setPlatformsOpen(true), icon: <span aria-hidden>🌐</span> },
    ],
    []
  );
  usePageHeaderActions(headerActions);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 500);
    return () => clearTimeout(timer);
  }, [search]);

  const booksQuery = useQuery({
    queryKey: ["publishing-books", token],
    queryFn: () => getPublishingBooks(accessToken),
    enabled: !!token,
  });
  const platformsQuery = useQuery({
    queryKey: ["publishing-platforms", token],
    queryFn: () => getPublishingPlatforms(accessToken),
    enabled: !!token,
  });
  const allBooks = booksQuery.data ?? [];
  const term = debouncedSearch.trim().toLowerCase();
  const books = term ? allBooks.filter((book) => book.title.toLowerCase().includes(term)) : allBooks;
  const platforms = platformsQuery.data ?? [];
  const error = booksQuery.error ?? platformsQuery.error;

  const remove = useMutation({
    mutationFn: (id: number) => deletePublishingBook(accessToken, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["publishing-books"] });
      setRemoving(null);
    },
  });

  const menu = (book: PublishingBook) => (
    <YoutubeActionsMenu
      items={[
        { label: "Update", onClick: () => setEditing(book) },
        { label: "Delete", destructive: true, onClick: () => setRemoving(book) },
      ]}
    />
  );

  return (
    <div className="space-y-3 p-4 md:px-6">
      {!showReport && (
        <div className="flex items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search books"
            aria-label="Search books"
            className={`${inputClass} min-w-0 flex-1`}
          />
          <button type="button" onClick={() => setShowReport(true)} className={`shrink-0 whitespace-nowrap ${primaryClass}`}>
            Weekly report
          </button>
        </div>
      )}

      {error && <p className="text-sm text-red-600 dark:text-red-400">{error.message}</p>}
      {(booksQuery.isLoading || platformsQuery.isLoading) && <p className="text-sm text-zinc-500">Loading…</p>}
      {showReport && booksQuery.isSuccess && platformsQuery.isSuccess && (
        <PublishingWeekReport books={allBooks} platforms={platforms} onBack={() => setShowReport(false)} />
      )}
      {!showReport && booksQuery.isSuccess && books.length === 0 && (
        <p className="text-sm text-zinc-500">{allBooks.length === 0 ? "No books yet." : "No books match your search."}</p>
      )}

      {!showReport && books.length > 0 && (
        <>
          <div className="space-y-3 md:hidden">
            {books.map((book) => {
              const dates = publishedDates(book);
              return (
                <div key={book.id} className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-700 dark:bg-zinc-900">
                  <div className="flex items-center justify-between gap-2">
                    <p className="min-w-0 break-words text-sm font-semibold text-zinc-900 dark:text-zinc-100">{book.title}</p>
                    {menu(book)}
                  </div>
                  {book.audio_voice && (
                    <div className="flex items-center justify-between gap-3 border-b border-zinc-100 py-1.5 text-sm dark:border-zinc-800">
                      <span className="text-zinc-500 dark:text-zinc-400">Audio voice</span>
                      <span className="min-w-0 truncate text-zinc-800 dark:text-zinc-200">{book.audio_voice}</span>
                    </div>
                  )}
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {platforms.map((platform) => (
                      <div key={platform.id} className="flex items-center justify-between gap-3 py-1.5 text-sm">
                        <span className="min-w-0 truncate text-zinc-500 dark:text-zinc-400">{platform.name}</span>
                        <Status publishedOn={dates[platform.id]} />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900 md:block">
            <table className="w-full text-sm">
              <thead className="border-b border-zinc-200 text-left text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                <tr>
                  <th className="px-3 py-2 font-medium">Book</th>
                  {platforms.map((platform) => (
                    <th key={platform.id} className="px-3 py-2 font-medium">
                      {platform.name}
                    </th>
                  ))}
                  <th className="w-12 px-3 py-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {books.map((book) => {
                  const dates = publishedDates(book);
                  return (
                    <tr key={book.id}>
                      <td className="px-3 py-2 text-zinc-900 dark:text-zinc-100">
                        {book.title}
                        {book.audio_voice && (
                          <span className="block text-xs text-zinc-500 dark:text-zinc-400">Voice: {book.audio_voice}</span>
                        )}
                      </td>
                      {platforms.map((platform) => (
                        <td key={platform.id} className="px-3 py-2">
                          <Status publishedOn={dates[platform.id]} />
                        </td>
                      ))}
                      <td className="px-3 py-2 text-right">{menu(book)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <AddBookDrawer open={addOpen} onClose={() => setAddOpen(false)} token={accessToken} />
      <UpdateBookDrawer book={editing} onClose={() => setEditing(null)} token={accessToken} platforms={platforms} />
      <PublishingPlatformsDrawer
        open={platformsOpen}
        onClose={() => setPlatformsOpen(false)}
        token={accessToken}
        platforms={platforms}
      />

      <Dialog isOpen={removing !== null} onClose={() => setRemoving(null)} title="Delete book" variant="danger">
        <p className="text-sm text-zinc-700 dark:text-zinc-300">Delete “{removing?.title}” and its publishing record?</p>
        {remove.error && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{remove.error.message}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={() => setRemoving(null)} className="rounded-lg px-4 py-2 text-sm text-zinc-600 dark:text-zinc-300">
            Cancel
          </button>
          <button
            type="button"
            disabled={remove.isPending}
            onClick={() => removing && remove.mutate(removing.id)}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
          >
            Delete
          </button>
        </div>
      </Dialog>
    </div>
  );
}
