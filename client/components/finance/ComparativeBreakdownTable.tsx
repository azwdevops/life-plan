"use client";

import { Fragment, type RefObject } from "react";

export type ComparativeColumn = {
  label: string;
  rows: { key: string; name: string; value: number }[];
};

export type ComparativeSection = {
  title: string;
  titleClassName?: string;
  columns: ComparativeColumn[];
};

const NAME_COL_CLASS = "w-40";
const VALUE_COL_CLASS = "w-24";

/** Name/month/Total header row for the comparatives table, rendered in the
 * drawer's own (non-scrolling) header bar so it behaves as a genuinely fixed
 * header rather than relying on CSS sticky - its horizontal scroll is kept
 * in sync with the body's via scrollRef/onScroll. */
export function ComparativeHeaderRow({
  monthLabels,
  scrollRef,
  onScroll,
}: {
  monthLabels: string[];
  scrollRef: RefObject<HTMLDivElement | null>;
  onScroll: () => void;
}) {
  return (
    <div
      ref={scrollRef}
      onScroll={onScroll}
      className="overflow-x-auto overflow-y-hidden [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <table className="w-full min-w-max table-fixed border-collapse text-sm">
        <colgroup>
          <col className={NAME_COL_CLASS} />
          {monthLabels.map((label) => (
            <col key={label} className={VALUE_COL_CLASS} />
          ))}
          <col className={VALUE_COL_CLASS} />
        </colgroup>
        <thead>
          <tr className="border-b border-zinc-200 dark:border-zinc-700">
            <th className="sticky left-0 whitespace-normal break-words bg-white px-3 py-2 text-left font-semibold text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">
              Name
            </th>
            {monthLabels.map((label) => (
              <th
                key={label}
                className="whitespace-normal break-words px-3 py-2 text-right font-semibold text-zinc-900 dark:text-zinc-100"
              >
                {label}
              </th>
            ))}
            <th className="whitespace-normal break-words px-3 py-2 text-right font-semibold text-zinc-900 dark:text-zinc-100">
              Total
            </th>
          </tr>
        </thead>
      </table>
    </div>
  );
}

/** Rows (ledgers or items, by name) on the left, one column per period across
 * the top - used by the breakdown drawer's "Show Comparatives" mode. The
 * header row is rendered separately via ComparativeHeaderRow (see above) so
 * it can live in the drawer's fixed header bar; this component renders only
 * the body rows, horizontally scrolled in sync with that header via
 * scrollRef/onScroll. Renders a table on md+ and a stacked card per row below
 * that, per the project's mobile-first rule (no table-only markup on narrow
 * viewports). */
export function ComparativeBreakdownTable({
  sections,
  formatValue,
  scrollRef,
  onScroll,
}: {
  sections: ComparativeSection[];
  formatValue: (value: number) => string;
  scrollRef: RefObject<HTMLDivElement | null>;
  onScroll: () => void;
}) {
  const monthLabels = sections.find((s) => s.columns.length > 0)?.columns.map((c) => c.label) ?? [];

  const sectionData = sections.map((section) => {
    const namesByKey = new Map<string, string>();
    const totalByKey = new Map<string, number>();
    section.columns.forEach((column) => {
      column.rows.forEach((row) => {
        namesByKey.set(row.key, row.name);
        totalByKey.set(row.key, (totalByKey.get(row.key) || 0) + row.value);
      });
    });
    const keys = Array.from(namesByKey.keys()).sort(
      (a, b) => (totalByKey.get(b) || 0) - (totalByKey.get(a) || 0)
    );
    const valueFor = (column: ComparativeColumn, key: string) =>
      column.rows.find((row) => row.key === key)?.value ?? 0;
    return { ...section, namesByKey, totalByKey, keys, valueFor };
  });

  const hasAnyData = sectionData.some((s) => s.keys.length > 0);
  if (!hasAnyData) {
    return <p className="text-sm text-zinc-500 dark:text-zinc-400">No data for this period.</p>;
  }

  return (
    <>
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="hidden overflow-x-auto pb-1.5 md:block [scrollbar-width:thin] [scrollbar-color:#3b82f6_transparent] [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-blue-500 hover:[&::-webkit-scrollbar-thumb]:bg-blue-600"
      >
        <table className="w-full min-w-max table-fixed border-collapse text-sm">
          <colgroup>
            <col className={NAME_COL_CLASS} />
            {monthLabels.map((label) => (
              <col key={label} className={VALUE_COL_CLASS} />
            ))}
            <col className={VALUE_COL_CLASS} />
          </colgroup>
          <tbody>
            {sectionData.map((section) => (
              <Fragment key={section.title}>
                <tr className="border-b border-zinc-200 dark:border-zinc-700">
                  <td
                    colSpan={monthLabels.length + 2}
                    className={`bg-zinc-50 px-3 py-1.5 text-xs font-bold uppercase tracking-wide dark:bg-zinc-800/60 ${
                      section.titleClassName ?? "text-zinc-700 dark:text-zinc-300"
                    }`}
                  >
                    {section.title}
                  </td>
                </tr>
                {section.keys.length === 0 ? (
                  <tr className="border-b border-zinc-100 last:border-0 dark:border-zinc-800">
                    <td
                      colSpan={monthLabels.length + 2}
                      className="px-3 py-2 text-xs text-zinc-500 dark:text-zinc-400"
                    >
                      No data.
                    </td>
                  </tr>
                ) : (
                  section.keys.map((key) => (
                    <tr key={key} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800">
                      <td className="sticky left-0 whitespace-normal break-words bg-white px-3 py-2 align-top font-medium text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">
                        {section.namesByKey.get(key)}
                      </td>
                      {section.columns.map((column) => {
                        const value = section.valueFor(column, key);
                        return (
                          <td
                            key={column.label}
                            className="whitespace-nowrap px-3 py-2 text-right align-top font-mono text-xs text-zinc-700 dark:text-zinc-300"
                          >
                            {value > 0 ? formatValue(value) : "–"}
                          </td>
                        );
                      })}
                      <td className="whitespace-nowrap px-3 py-2 text-right align-top font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100">
                        {formatValue(section.totalByKey.get(key) || 0)}
                      </td>
                    </tr>
                  ))
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-4 md:hidden">
        {sectionData.map((section) => (
          <div key={section.title}>
            <h4
              className={`mb-2 text-xs font-bold uppercase tracking-wide ${
                section.titleClassName ?? "text-zinc-700 dark:text-zinc-300"
              }`}
            >
              {section.title}
            </h4>
            {section.keys.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">No data.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {section.keys.map((key) => (
                  <div
                    key={key}
                    className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-700"
                  >
                    <div className="px-3 py-2 text-sm font-bold text-zinc-900 dark:text-white">
                      {section.namesByKey.get(key)}
                    </div>
                    {section.columns.map((column) => {
                      const value = section.valueFor(column, key);
                      return (
                        <div
                          key={column.label}
                          className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs"
                        >
                          <span className="text-zinc-600 dark:text-zinc-400">{column.label}</span>
                          <span className="font-mono text-zinc-800 dark:text-zinc-200">
                            {value > 0 ? formatValue(value) : "–"}
                          </span>
                        </div>
                      );
                    })}
                    <div className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs">
                      <span className="font-semibold text-zinc-700 dark:text-zinc-300">Total</span>
                      <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">
                        {formatValue(section.totalByKey.get(key) || 0)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
