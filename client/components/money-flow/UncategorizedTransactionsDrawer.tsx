"use client";

import { useEffect, useState } from "react";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { RightDrawer } from "@/components/RightDrawer";
import { SearchableSelect } from "@/components/SearchableSelect";
import { useLedgerItems, useCreateLedgerItem } from "@/lib/hooks/use-accounts";
import { useAssignTransactionItem, useUncategorizedLines } from "@/lib/hooks/use-transactions";
import type { UncategorizedLine } from "@/lib/api/transactions";

function formatKsh(value: number): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: true,
  });
}

function formatDateForAPI(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDisplayDate(value: string): string {
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function startOfMonth(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

const dateInputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100";

export function UncategorizedTransactionsDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [dateFrom, setDateFrom] = useState<Date>(startOfMonth);
  const [dateTo, setDateTo] = useState<Date>(() => new Date());
  const [savingLineId, setSavingLineId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [appliedRange, setAppliedRange] = useState<{ from: string; to: string } | null>(null);

  const draftRange = { from: formatDateForAPI(dateFrom), to: formatDateForAPI(dateTo) };
  const periodChanged =
    appliedRange !== null &&
    (appliedRange.from !== draftRange.from || appliedRange.to !== draftRange.to);

  const {
    data: lines = [],
    isFetching,
    refetch,
  } = useUncategorizedLines(appliedRange?.from ?? "", appliedRange?.to ?? "", open);
  const { data: ledgerItems = [], refetch: refetchItems } = useLedgerItems();

  useEffect(() => {
    if (open) void refetchItems();
  }, [open, refetchItems]);
  const assignMutation = useAssignTransactionItem();
  const createItemMutation = useCreateLedgerItem();

  const handleRefresh = () => {
    setError(null);
    void refetchItems();
    if (appliedRange && !periodChanged) {
      void refetch();
      return;
    }
    setAppliedRange(draftRange);
  };

  const assign = async (line: UncategorizedLine, itemId: number) => {
    setError(null);
    setSavingLineId(line.id);
    try {
      await assignMutation.mutateAsync({ transactionItemId: line.id, itemId });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to link item");
    } finally {
      setSavingLineId(null);
    }
  };

  const createAndAssign = async (line: UncategorizedLine, name: string) => {
    setError(null);
    setSavingLineId(line.id);
    try {
      const created = await createItemMutation.mutateAsync({
        name: name.trim(),
        ledger_id: line.ledger_id,
        is_avoidable: true,
      });
      await assignMutation.mutateAsync({ transactionItemId: line.id, itemId: created.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create item");
    } finally {
      setSavingLineId(null);
    }
  };

  const itemPicker = (line: UncategorizedLine) => (
    <SearchableSelect
      options={ledgerItems.map((item) => ({
        value: item.id,
        label: item.name,
        searchText: `${item.name} ${item.ledger?.name ?? ""}`,
      }))}
      value={0}
      onChange={(value) => {
        const itemId = typeof value === "number" ? value : parseInt(value as string);
        if (itemId) void assign(line, itemId);
      }}
      placeholder={savingLineId === line.id ? "Saving…" : "Link an item"}
      searchPlaceholder="Type to search items..."
      disabled={savingLineId === line.id}
      className="w-full"
      createNewFirst
      onCreateNew={(searchTerm) => {
        if (!searchTerm.trim()) {
          setError("Type the new item's name in the field first, then choose Create.");
          return;
        }
        void createAndAssign(line, searchTerm);
      }}
      createNewLabel={(searchTerm) =>
        searchTerm ? `Create "${searchTerm}" item` : "Create new item"
      }
    />
  );

  return (
    <RightDrawer
      open={open}
      onClose={onClose}
      title="Transactions without items"
      subHeader={
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <span className="w-10 shrink-0 text-xs font-semibold uppercase text-zinc-500 dark:text-zinc-400">
              From
            </span>
            <DatePicker
              selected={dateFrom}
              onChange={(date: Date | null) => {
                if (!date) return;
                setDateFrom(date);
                if (date > dateTo) setDateTo(date);
              }}
              selectsStart
              startDate={dateFrom}
              endDate={dateTo}
              dateFormat="dd/MM/yyyy"
              className={dateInputClass}
              popperPlacement="bottom-start"
              popperClassName="react-datepicker-popper-no-backdrop"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="w-10 shrink-0 text-xs font-semibold uppercase text-zinc-500 dark:text-zinc-400 sm:w-auto">
              To
            </span>
            <DatePicker
              selected={dateTo}
              onChange={(date: Date | null) => {
                if (date) setDateTo(date);
              }}
              selectsEnd
              startDate={dateFrom}
              endDate={dateTo}
              minDate={dateFrom}
              dateFormat="dd/MM/yyyy"
              className={dateInputClass}
              popperPlacement="bottom-start"
              popperClassName="react-datepicker-popper-no-backdrop"
            />
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isFetching}
            className="rounded-lg bg-blue-600 px-4 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600"
          >
            {isFetching ? "Loading…" : "Refresh"}
          </button>
          <span className="text-xs text-zinc-500 dark:text-zinc-400 sm:ml-auto">
            {periodChanged
              ? "Period changed - press Refresh"
              : appliedRange
                ? `${lines.length} line${lines.length === 1 ? "" : "s"} without an item`
                : ""}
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

        {!appliedRange ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Choose a period and press Refresh to load the lines.
          </p>
        ) : isFetching && lines.length === 0 ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>
        ) : lines.length === 0 ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Every line in this period already has an item.
          </p>
        ) : (
          <>
            <div className="space-y-3 md:hidden">
              {lines.map((line) => (
                <div
                  key={line.id}
                  className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-700 dark:border-zinc-700"
                >
                  <div className="flex items-center justify-between px-3 py-2 text-sm">
                    <span className="text-zinc-500 dark:text-zinc-400">Date</span>
                    <span className="text-zinc-900 dark:text-zinc-100">
                      {formatDisplayDate(line.transaction_date)}
                    </span>
                  </div>
                  {line.reference && (
                    <div className="flex items-center justify-between gap-4 px-3 py-2 text-sm">
                      <span className="text-zinc-500 dark:text-zinc-400">Narration</span>
                      <span className="text-right text-zinc-900 dark:text-zinc-100">{line.reference}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-4 px-3 py-2 text-sm">
                    <span className="text-zinc-500 dark:text-zinc-400">Ledger</span>
                    <span className="text-right text-zinc-900 dark:text-zinc-100">
                      {line.ledger_name}
                      <span className="block text-xs text-zinc-500 dark:text-zinc-400">
                        {line.parent_group_name} · {line.group_name}
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2 text-sm">
                    <span className="text-zinc-500 dark:text-zinc-400">
                      {line.entry_type === "DEBIT" ? "Debit" : "Credit"}
                    </span>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {formatKsh(Number(line.amount))}
                    </span>
                  </div>
                  <div className="px-3 py-2">{itemPicker(line)}</div>
                </div>
              ))}
            </div>

            <div className="hidden md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 text-xs uppercase tracking-wide text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                    <th className="px-3 py-2 font-semibold">Date</th>
                    <th className="px-3 py-2 font-semibold">Narration</th>
                    <th className="px-3 py-2 font-semibold">Ledger</th>
                    <th className="px-3 py-2 text-right font-semibold">Debit</th>
                    <th className="px-3 py-2 text-right font-semibold">Credit</th>
                    <th className="w-56 px-3 py-2 font-semibold">Item</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {lines.map((line) => (
                    <tr key={line.id}>
                      <td className="whitespace-nowrap px-3 py-2 text-zinc-700 dark:text-zinc-300">
                        {formatDisplayDate(line.transaction_date)}
                      </td>
                      <td className="px-3 py-2 text-zinc-700 dark:text-zinc-300">{line.reference ?? "-"}</td>
                      <td className="px-3 py-2 text-zinc-900 dark:text-zinc-100">
                        {line.ledger_name}
                        <span className="block text-xs text-zinc-500 dark:text-zinc-400">
                          {line.parent_group_name} · {line.group_name}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right text-zinc-900 dark:text-zinc-100">
                        {line.entry_type === "DEBIT" ? formatKsh(Number(line.amount)) : ""}
                      </td>
                      <td className="px-3 py-2 text-right text-zinc-900 dark:text-zinc-100">
                        {line.entry_type === "CREDIT" ? formatKsh(Number(line.amount)) : ""}
                      </td>
                      <td className="px-3 py-2">{itemPicker(line)}</td>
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
