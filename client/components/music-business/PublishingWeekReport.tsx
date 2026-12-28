"use client";

import { useState } from "react";
import { toDateString } from "@/components/DateField";
import { SearchableSelect } from "@/components/SearchableSelect";
import type { PublishingBook, PublishingPlatform } from "@/lib/api/publishing";

const DAY_MS = 86_400_000;

function isoWeekOf(date: Date): { year: number; week: number } {
  const thursday = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 3 - ((date.getDay() + 6) % 7));
  const year = thursday.getFullYear();
  const dayOfYear = Math.round((thursday.getTime() - new Date(year, 0, 1).getTime()) / DAY_MS);
  return { year, week: Math.floor(dayOfYear / 7) + 1 };
}

function weeksInYear(year: number): number {
  return isoWeekOf(new Date(year, 11, 28)).week;
}

function weekRange(year: number, week: number): [Date, Date] {
  const jan4 = new Date(year, 0, 4);
  const firstMonday = 4 - ((jan4.getDay() + 6) % 7);
  const offset = firstMonday + (week - 1) * 7;
  return [new Date(year, 0, offset), new Date(year, 0, offset + 6)];
}

function shortDate(date: Date): string {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function LimitBadge({ count, limit }: { count: number; limit: number | null }) {
  if (!limit) {
    return <span className="text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{count}</span>;
  }
  const tone =
    count >= limit
      ? "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300"
      : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300";
  const status = count > limit ? "Over limit" : count === limit ? "Limit reached" : `${limit - count} left`;
  return (
    <span className={`shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold tabular-nums ${tone}`}>
      {count} / {limit} · {status}
    </span>
  );
}

export function PublishingWeekReport({
  books,
  platforms,
  onBack,
}: {
  books: PublishingBook[];
  platforms: PublishingPlatform[];
  onBack: () => void;
}) {
  const current = isoWeekOf(new Date());
  const [year, setYear] = useState(current.year);
  const [week, setWeek] = useState(current.week);

  const publishedYears = books.flatMap((book) =>
    book.publications.map((p) => isoWeekOf(new Date(`${p.published_on}T00:00:00`)).year),
  );
  const firstYear = Math.min(current.year, ...publishedYears);
  const lastYear = Math.max(current.year, ...publishedYears);
  const yearOptions = Array.from({ length: lastYear - firstYear + 1 }, (_, i) => ({
    value: lastYear - i,
    label: String(lastYear - i),
  }));
  const weekOptions = Array.from({ length: weeksInYear(year) }, (_, i) => {
    const [from, to] = weekRange(year, i + 1);
    return { value: i + 1, label: `Week ${i + 1} (${shortDate(from)} – ${shortDate(to)})` };
  });

  const [start, end] = weekRange(year, week).map(toDateString);
  const rows = platforms.map((platform) => ({
    platform,
    published: books.flatMap((book) =>
      book.publications
        .filter((p) => p.platform_id === platform.id && p.published_on >= start && p.published_on <= end)
        .map((p) => ({ id: book.id, title: book.title, publishedOn: p.published_on })),
    ),
  }));

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <button
          type="button"
          onClick={onBack}
          className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-600 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          Back to books
        </button>
        <div className="flex items-center gap-2 md:flex-1">
          <SearchableSelect
            className="w-28 shrink-0"
            options={yearOptions}
            value={year}
            onChange={(value) => {
              const next = Number(value);
              setYear(next);
              setWeek((w) => Math.min(w, weeksInYear(next)));
            }}
            required
          />
          <SearchableSelect
            className="min-w-0 flex-1 md:max-w-xs"
            options={weekOptions}
            value={week}
            onChange={(value) => setWeek(Number(value))}
            required
          />
        </div>
      </div>

      {platforms.length === 0 && <p className="text-sm text-zinc-500">No platforms yet.</p>}

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {rows.map(({ platform, published }) => (
          <div
            key={platform.id}
            className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-700 dark:bg-zinc-900"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">{platform.name}</p>
              <LimitBadge count={published.length} limit={platform.weekly_limit} />
            </div>
            {published.length === 0 ? (
              <p className="pt-2 text-sm text-zinc-500">Nothing published this week.</p>
            ) : (
              <ul className="mt-2 divide-y divide-zinc-100 dark:divide-zinc-800">
                {published.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-1.5 text-sm">
                    <span className="min-w-0 break-words text-zinc-800 dark:text-zinc-200">{item.title}</span>
                    <span className="shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
                      {shortDate(new Date(`${item.publishedOn}T00:00:00`))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
