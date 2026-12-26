"use client";

import { useMemo, useState } from "react";
import { RightDrawer } from "@/components/RightDrawer";
import { SearchableSelect } from "@/components/SearchableSelect";
import {
  useLedgers,
  useLedgerGroups,
  useParentLedgerGroups,
  useLedgerItems,
  useBulkUpdateItemsAvoidable,
} from "@/lib/hooks/use-accounts";
import type { LedgerItem } from "@/lib/api/accounts";

interface ItemRow {
  item: LedgerItem;
  ledgerName: string;
  groupName: string;
  typeName: string;
}

type AvoidableFilter = "all" | "avoidable" | "unavoidable";

export function ViewItemsDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data: items = [], isLoading } = useLedgerItems();
  const { data: ledgers = [] } = useLedgers();
  const { data: groups = [] } = useLedgerGroups();
  const { data: parentGroups = [] } = useParentLedgerGroups();
  const bulkSaveMutation = useBulkUpdateItemsAvoidable();

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [avoidableFilter, setAvoidableFilter] = useState<AvoidableFilter>("all");
  const [pending, setPending] = useState<Record<number, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  const rows = useMemo<ItemRow[]>(() => {
    const ledgerById = new Map(ledgers.map((ledger) => [ledger.id, ledger]));
    const groupById = new Map(groups.map((group) => [group.id, group]));
    const parentById = new Map(parentGroups.map((parent) => [parent.id, parent]));
    return items
      .map((item) => {
        const ledger = ledgerById.get(item.ledger_id);
        const group = ledger ? groupById.get(ledger.ledger_group_id) : undefined;
        const parent = group
          ? (group.parent_ledger_group ?? parentById.get(group.parent_ledger_group_id))
          : undefined;
        return {
          item,
          ledgerName: ledger?.name ?? item.ledger?.name ?? "-",
          groupName: group?.name ?? "-",
          typeName: parent?.name ?? "-",
        };
      })
      .sort(
        (a, b) => a.typeName.localeCompare(b.typeName) || a.item.name.localeCompare(b.item.name)
      );
  }, [items, ledgers, groups, parentGroups]);

  const typeOptions = useMemo(
    () => Array.from(new Set(rows.map((row) => row.typeName))).sort((a, b) => a.localeCompare(b)),
    [rows]
  );

  const effectiveAvoidable = (row: ItemRow) =>
    row.item.id in pending ? pending[row.item.id] : row.item.is_avoidable;

  const query = search.trim().toLowerCase();
  const visibleRows = rows.filter((row) => {
    if (typeFilter !== "all" && row.typeName !== typeFilter) return false;
    if (avoidableFilter === "avoidable" && !effectiveAvoidable(row)) return false;
    if (avoidableFilter === "unavoidable" && effectiveAvoidable(row)) return false;
    if (!query) return true;
    return `${row.item.name} ${row.ledgerName} ${row.groupName} ${row.typeName}`
      .toLowerCase()
      .includes(query);
  });

  const pendingCount = Object.keys(pending).length;

  const handleAvoidableChange = (row: ItemRow, isAvoidable: boolean) => {
    setError(null);
    setPending((prev) => {
      const next = { ...prev };
      if (isAvoidable === row.item.is_avoidable) delete next[row.item.id];
      else next[row.item.id] = isAvoidable;
      return next;
    });
  };

  const handleSave = async () => {
    if (pendingCount === 0) return;
    setError(null);
    try {
      await bulkSaveMutation.mutateAsync(
        Object.entries(pending).map(([id, isAvoidable]) => ({
          id: Number(id),
          is_avoidable: isAvoidable,
        }))
      );
      setPending({});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save changes");
    }
  };

  const avoidableSelect = (row: ItemRow) => {
    const isAvoidable = effectiveAvoidable(row);
    const changed = row.item.id in pending;
    return (
      <div className={`w-44 rounded-lg ${changed ? "ring-2 ring-blue-500" : ""}`}>
        <SearchableSelect
          options={[
            { value: "avoidable", label: "Avoidable" },
            { value: "unavoidable", label: "Unavoidable" },
          ]}
          value={isAvoidable ? "avoidable" : "unavoidable"}
          onChange={(value) => handleAvoidableChange(row, value === "avoidable")}
          disabled={bulkSaveMutation.isPending}
          placeholder="Avoidable or not"
          className="w-full"
        />
      </div>
    );
  };

  return (
    <RightDrawer
      open={open}
      onClose={onClose}
      title="Items"
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-zinc-600 dark:text-zinc-400">
          {pendingCount === 0
            ? "No unsaved changes"
            : `${pendingCount} unsaved change${pendingCount === 1 ? "" : "s"}`}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setPending({})}
            disabled={pendingCount === 0 || bulkSaveMutation.isPending}
            className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Discard
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={pendingCount === 0 || bulkSaveMutation.isPending}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600"
          >
            {bulkSaveMutation.isPending ? "Saving..." : `Save changes (${pendingCount})`}
          </button>
        </div>
        </div>
      }
      subHeader={
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search items..."
            className="min-w-[10rem] flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
          />
          <div className="w-full sm:w-44">
            <SearchableSelect
              options={[
                { value: "all", label: "All types" },
                ...typeOptions.map((type) => ({ value: type, label: type })),
              ]}
              value={typeFilter}
              onChange={(value) => setTypeFilter(String(value))}
              placeholder="Type"
              className="w-full"
            />
          </div>
          <div className="w-full sm:w-56">
            <SearchableSelect
              options={[
                { value: "all", label: "Avoidable and unavoidable" },
                { value: "avoidable", label: "Avoidable only" },
                { value: "unavoidable", label: "Unavoidable only" },
              ]}
              value={avoidableFilter}
              onChange={(value) => setAvoidableFilter(value as AvoidableFilter)}
              placeholder="Avoidable or not"
              className="w-full"
            />
          </div>
          <span className="w-full text-xs text-zinc-500 dark:text-zinc-400 sm:w-auto">
            {visibleRows.length} of {rows.length} items
          </span>
        </div>
      }
    >
      <div className="space-y-4">
        {error && (
          <div className="rounded-lg bg-red-50 p-4 text-sm text-red-800 dark:bg-red-900/20 dark:text-red-200">
            {error}
          </div>
        )}

        {isLoading ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading items…</p>
        ) : visibleRows.length === 0 ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">No items match.</p>
        ) : (
          <>
            <div className="space-y-3 md:hidden">
              {visibleRows.map((row) => (
                <div
                  key={row.item.id}
                  className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-700 dark:border-zinc-700"
                >
                  <div className="px-3 py-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {row.item.name}
                  </div>
                  <div className="flex items-center justify-between px-3 py-2 text-sm">
                    <span className="text-zinc-500 dark:text-zinc-400">Ledger</span>
                    <span className="text-zinc-900 dark:text-zinc-100">{row.ledgerName}</span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2 text-sm">
                    <span className="text-zinc-500 dark:text-zinc-400">Type</span>
                    <span className="text-zinc-900 dark:text-zinc-100">
                      {row.typeName} · {row.groupName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2 text-sm">
                    <span className="text-zinc-500 dark:text-zinc-400">Avoidable</span>
                    {avoidableSelect(row)}
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 text-xs uppercase tracking-wide text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                    <th className="px-3 py-2 font-semibold">Item</th>
                    <th className="px-3 py-2 font-semibold">Ledger</th>
                    <th className="px-3 py-2 font-semibold">Type</th>
                    <th className="px-3 py-2 font-semibold">Avoidable</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {visibleRows.map((row) => (
                    <tr key={row.item.id}>
                      <td className="px-3 py-2 font-medium text-zinc-900 dark:text-zinc-100">
                        {row.item.name}
                      </td>
                      <td className="px-3 py-2 text-zinc-700 dark:text-zinc-300">{row.ledgerName}</td>
                      <td className="px-3 py-2 text-zinc-700 dark:text-zinc-300">
                        {row.typeName}
                        <span className="block text-xs text-zinc-500 dark:text-zinc-400">
                          {row.groupName}
                        </span>
                      </td>
                      <td className="px-3 py-2">{avoidableSelect(row)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </RightDrawer>
  );
}
