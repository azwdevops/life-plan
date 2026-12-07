"use client";

import { useMemo, useState } from "react";
import moment from "moment";
import { Dialog } from "@/components/Dialog";
import { RowActionsMenu } from "@/components/azw-books/RowActionsMenu";
import { useDeleteTransaction } from "@/lib/hooks/use-transactions";
import { EditTransactionDrawer } from "@/components/finance/EditTransactionDrawer";
import type { Ledger, LedgerItem } from "@/lib/api/accounts";
import type { TransactionWithItems } from "@/lib/api/transactions";
import { LEDGER_BREAKDOWN_COLORS } from "@/components/finance/LedgerBreakdownList";

export function useRecentTransactionsCount(defaultCount: number = 10) {
  const [inputValue, setInputValue] = useState(String(defaultCount));
  const [appliedCount, setAppliedCount] = useState(defaultCount);

  const apply = () => {
    const parsed = parseInt(inputValue, 10);
    const next = Number.isFinite(parsed) && parsed > 0 ? parsed : defaultCount;
    setInputValue(String(next));
    setAppliedCount(next);
  };

  return { inputValue, setInputValue, appliedCount, apply };
}

export function RecentTransactionsControls({
  inputValue,
  onInputChange,
  onRefresh,
}: {
  inputValue: string;
  onInputChange: (value: string) => void;
  onRefresh: () => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <label
        htmlFor="recent-transactions-count"
        className="whitespace-nowrap text-sm font-medium text-zinc-600 dark:text-zinc-400"
      >
        Recent
      </label>
      <input
        id="recent-transactions-count"
        type="number"
        min={1}
        value={inputValue}
        onChange={(e) => onInputChange(e.target.value)}
        className="w-20 rounded-lg border border-zinc-300 bg-white px-2 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
      />
      <button
        type="button"
        onClick={onRefresh}
        title="Apply and refresh recent transactions"
        className="rounded-lg border border-zinc-300 bg-white p-2 text-zinc-600 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
      >
        <svg
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
          />
        </svg>
      </button>
    </div>
  );
}

export function RecentTransactionsList({
  transactions,
  ledgers,
  ledgerItems,
  formatValue,
  onEdit,
  onDelete,
}: {
  transactions: TransactionWithItems[];
  ledgers: Ledger[];
  ledgerItems: LedgerItem[];
  formatValue: (value: number) => string;
  onEdit: (transactionId: number) => void;
  onDelete: (transactionId: number) => void;
}) {
  const ledgerNameById = useMemo(() => {
    const map = new Map<number, string>();
    ledgers.forEach((ledger) => map.set(ledger.id, ledger.name));
    return map;
  }, [ledgers]);

  const itemNameById = useMemo(() => {
    const map = new Map<number, string>();
    ledgerItems.forEach((item) => map.set(item.id, item.name));
    return map;
  }, [ledgerItems]);

  const rows = useMemo(() => {
    return transactions.flatMap((transaction, transactionIndex) => {
      const color = LEDGER_BREAKDOWN_COLORS[transactionIndex % LEDGER_BREAKDOWN_COLORS.length];
      const items = transaction.items ?? [];
      return items.map((item, itemIndex) => {
        const name =
          (item.item_id != null ? itemNameById.get(item.item_id) : undefined) ??
          ledgerNameById.get(item.ledger_id) ??
          `Ledger ${item.ledger_id}`;
        const amount = typeof item.amount === "number" ? item.amount : Number(item.amount) || 0;
        return {
          key: `${transaction.id}-${item.id}`,
          transactionId: transaction.id,
          date: transaction.transaction_date,
          reference: transaction.reference,
          name,
          drValue: item.entry_type === "DEBIT" ? amount : null,
          crValue: item.entry_type === "CREDIT" ? amount : null,
          color,
          isFirstOfTransaction: itemIndex === 0,
          isLastOfTransaction: itemIndex === items.length - 1,
        };
      });
    });
  }, [transactions, itemNameById, ledgerNameById]);

  if (rows.length === 0) {
    return (
      <div className="py-8 text-center">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">No recent transactions found.</p>
      </div>
    );
  }

  return (
    <>
      {/* Mobile: stacked cards */}
      <ul className="flex flex-col gap-2 md:hidden">
        {rows.map((row) => (
          <li
            key={row.key}
            style={{
              borderLeftColor: row.color,
              ...(row.isLastOfTransaction ? { borderBottomColor: row.color } : {}),
            }}
            className={`divide-y divide-zinc-100 rounded-lg border border-zinc-200 border-l-4 px-3 dark:divide-zinc-800 dark:border-zinc-700 ${
              row.isLastOfTransaction ? "border-b-4" : ""
            }`}
          >
            <div className="flex items-center justify-between py-1.5 text-sm">
              <span className="text-zinc-500 dark:text-zinc-400">Date</span>
              <div className="flex items-center gap-1">
                <span className="font-medium text-zinc-900 dark:text-zinc-100">
                  {moment(row.date).format("DD MMM YYYY")}
                </span>
                {row.isFirstOfTransaction && (
                  <RowActionsMenu
                    ariaLabel="More actions for this transaction"
                    items={[
                      { label: "Edit", onClick: () => onEdit(row.transactionId) },
                      { label: "Delete", onClick: () => onDelete(row.transactionId), danger: true },
                    ]}
                  />
                )}
              </div>
            </div>
            {row.reference && (
              <div className="flex items-center justify-between py-1.5 text-sm">
                <span className="text-zinc-500 dark:text-zinc-400">Reference</span>
                <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                  {row.reference}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between py-1.5 text-sm">
              <span className="text-zinc-500 dark:text-zinc-400">Line</span>
              <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                {row.name}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 text-sm">
              <span className="text-zinc-500 dark:text-zinc-400">Dr</span>
              <span className="w-full text-center font-mono text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                {row.drValue != null ? formatValue(row.drValue) : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 text-sm">
              <span className="text-zinc-500 dark:text-zinc-400">Cr</span>
              <span className="w-full text-center font-mono text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                {row.crValue != null ? formatValue(row.crValue) : "—"}
              </span>
            </div>
          </li>
        ))}
      </ul>

      {/* Desktop: table */}
      <div className="hidden md:block">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
              <th className="w-1 px-0 py-2" />
              <th className="px-2 py-2 text-left">Date</th>
              <th className="px-2 py-2 text-left">Reference</th>
              <th className="px-2 py-2 text-left">Line</th>
              <th className="px-2 py-2 text-center">Dr</th>
              <th className="px-2 py-2 text-center">Cr</th>
              <th className="px-2 py-2 text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {rows.map((row) => (
              <tr
                key={row.key}
                style={row.isLastOfTransaction ? { borderBottom: `2px solid ${row.color}` } : undefined}
              >
                <td className="w-1 p-0">
                  <div className="h-full w-1" style={{ backgroundColor: row.color }} />
                </td>
                <td className="whitespace-nowrap px-2 py-2 text-zinc-900 dark:text-zinc-100">
                  {moment(row.date).format("DD MMM YYYY")}
                </td>
                <td className="px-2 py-2 text-zinc-500 dark:text-zinc-400">{row.reference ?? ""}</td>
                <td className="px-2 py-2 text-zinc-700 dark:text-zinc-300">{row.name}</td>
                <td className="px-2 py-2 text-center font-mono text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                  {row.drValue != null ? formatValue(row.drValue) : ""}
                </td>
                <td className="px-2 py-2 text-center font-mono text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                  {row.crValue != null ? formatValue(row.crValue) : ""}
                </td>
                <td className="px-2 py-2 text-center">
                  {row.isFirstOfTransaction && (
                    <div className="flex justify-center">
                      <RowActionsMenu
                        ariaLabel="More actions for this transaction"
                        items={[
                          { label: "Edit", onClick: () => onEdit(row.transactionId) },
                          { label: "Delete", onClick: () => onDelete(row.transactionId), danger: true },
                        ]}
                      />
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function RecentTransactionsSection({
  transactions,
  ledgers,
  ledgerItems,
  formatValue,
  isLoading,
}: {
  transactions: TransactionWithItems[];
  ledgers: Ledger[];
  ledgerItems: LedgerItem[];
  formatValue: (value: number) => string;
  isLoading?: boolean;
}) {
  const [editingTransactionId, setEditingTransactionId] = useState<number | null>(null);
  const [deletingTransactionId, setDeletingTransactionId] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deleteTransactionMutation = useDeleteTransaction();

  const handleConfirmDelete = async () => {
    if (deletingTransactionId == null) return;
    try {
      await deleteTransactionMutation.mutateAsync(deletingTransactionId);
      setDeletingTransactionId(null);
      setDeleteError(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed to delete transaction");
    }
  };

  return (
    <div className="mb-8 rounded-xl border border-zinc-200 bg-white p-4 sm:p-6 md:p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <h2 className="mb-4 text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
        Recent Transactions
      </h2>
      {isLoading ? (
        <div className="py-8 text-center">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">Loading recent transactions…</p>
        </div>
      ) : (
        <RecentTransactionsList
          transactions={transactions}
          ledgers={ledgers}
          ledgerItems={ledgerItems}
          formatValue={formatValue}
          onEdit={setEditingTransactionId}
          onDelete={(id) => {
            setDeletingTransactionId(id);
            setDeleteError(null);
          }}
        />
      )}

      <EditTransactionDrawer
        transactionId={editingTransactionId}
        onClose={() => setEditingTransactionId(null)}
        ledgers={ledgers}
      />

      <Dialog
        isOpen={deletingTransactionId !== null}
        onClose={() => {
          setDeletingTransactionId(null);
          setDeleteError(null);
        }}
        title="Delete Transaction"
        size="md"
      >
        <div className="space-y-4">
          <p className="text-zinc-700 dark:text-zinc-300">
            Are you sure you want to delete this transaction? This action cannot be undone.
          </p>
          {deleteError && (
            <div className="rounded-lg bg-red-50 p-4 text-sm text-red-800 dark:bg-red-900/20 dark:text-red-200">
              {deleteError}
            </div>
          )}
          <div className="flex justify-end gap-4">
            <button
              type="button"
              onClick={() => {
                setDeletingTransactionId(null);
                setDeleteError(null);
              }}
              className="rounded-lg border border-zinc-300 px-6 py-2 font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={deleteTransactionMutation.isPending}
              className="rounded-lg bg-red-600 px-6 py-2 font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-red-500 dark:hover:bg-red-600"
            >
              {deleteTransactionMutation.isPending ? "Deleting..." : "Delete"}
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
