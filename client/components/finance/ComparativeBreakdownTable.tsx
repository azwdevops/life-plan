"use client";

export type ComparativeColumn = {
  label: string;
  rows: { key: string; name: string; value: number }[];
};

/** Rows (ledgers or items, by name) on the left, one column per period across
 * the top - used by the breakdown drawer's "Show Comparatives" mode. Renders
 * a table on md+ and a stacked card per row below that, per the project's
 * mobile-first rule (no table-only markup on narrow viewports). */
export function ComparativeBreakdownTable({
  columns,
  formatValue,
}: {
  columns: ComparativeColumn[];
  formatValue: (value: number) => string;
}) {
  const namesByKey = new Map<string, string>();
  const totalByKey = new Map<string, number>();
  columns.forEach((column) => {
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

  if (keys.length === 0) {
    return <p className="text-sm text-zinc-500 dark:text-zinc-400">No data for this period.</p>;
  }

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-max border-collapse text-sm">
          <thead>
            <tr className="border-b border-zinc-200 dark:border-zinc-700">
              <th className="sticky left-0 bg-white px-3 py-2 text-left font-semibold text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">
                Name
              </th>
              {columns.map((column) => (
                <th
                  key={column.label}
                  className="whitespace-nowrap px-3 py-2 text-right font-semibold text-zinc-900 dark:text-zinc-100"
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {keys.map((key) => (
              <tr
                key={key}
                className="border-b border-zinc-100 last:border-0 dark:border-zinc-800"
              >
                <td className="sticky left-0 whitespace-nowrap bg-white px-3 py-2 font-medium text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">
                  {namesByKey.get(key)}
                </td>
                {columns.map((column) => {
                  const value = valueFor(column, key);
                  return (
                    <td
                      key={column.label}
                      className="whitespace-nowrap px-3 py-2 text-right font-mono text-xs text-zinc-700 dark:text-zinc-300"
                    >
                      {value > 0 ? formatValue(value) : "–"}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-2 md:hidden">
        {keys.map((key) => (
          <div
            key={key}
            className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-700"
          >
            <div className="px-3 py-2 text-sm font-bold text-zinc-900 dark:text-white">
              {namesByKey.get(key)}
            </div>
            {columns.map((column) => {
              const value = valueFor(column, key);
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
          </div>
        ))}
      </div>
    </>
  );
}
