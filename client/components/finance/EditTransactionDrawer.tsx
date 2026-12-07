"use client";

import { useEffect, useState } from "react";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { RightDrawer } from "@/components/RightDrawer";
import { SearchableSelect } from "@/components/SearchableSelect";
import { useAuth } from "@/lib/hooks/use-auth";
import { useUpdateTransaction } from "@/lib/hooks/use-transactions";
import { getTransaction } from "@/lib/api/transactions";
import type { Ledger } from "@/lib/api/accounts";
import type { TransactionItem, TransactionUpdate } from "@/lib/api/transactions";

interface EditItemDraft {
  ledger_id: number;
  entry_type: "DEBIT" | "CREDIT";
  amount: number | string;
}

function formatDateForAPI(date: Date | null): string {
  if (!date) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function EditTransactionDrawer({
  transactionId,
  onClose,
  ledgers,
}: {
  transactionId: number | null;
  onClose: () => void;
  ledgers: Ledger[];
}) {
  const { token } = useAuth();
  const updateTransactionMutation = useUpdateTransaction();
  const [formData, setFormData] = useState<TransactionUpdate | null>(null);
  const [items, setItems] = useState<EditItemDraft[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (transactionId == null || !token) {
      setFormData(null);
      setItems([]);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    getTransaction(token, transactionId)
      .then((transaction) => {
        setFormData({
          transaction_date: transaction.transaction_date,
          reference: transaction.reference,
          transaction_type: transaction.transaction_type,
        });
        setItems(
          transaction.items.map((item) => ({
            ledger_id: item.ledger_id,
            entry_type: item.entry_type,
            amount: Number(item.amount),
          }))
        );
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load transaction"))
      .finally(() => setLoading(false));
  }, [transactionId, token]);

  const totalDebits = items.reduce((sum, item) => {
    if (item.entry_type !== "DEBIT") return sum;
    const amount = typeof item.amount === "string" ? parseFloat(item.amount) || 0 : item.amount;
    return sum + amount;
  }, 0);
  const totalCredits = items.reduce((sum, item) => {
    if (item.entry_type !== "CREDIT") return sum;
    const amount = typeof item.amount === "string" ? parseFloat(item.amount) || 0 : item.amount;
    return sum + amount;
  }, 0);
  const isBalanced = Math.abs(totalDebits - totalCredits) < 0.01;
  const balanceDifference = totalDebits - totalCredits;

  const handleAddItem = () => {
    setItems([...items, { ledger_id: 0, entry_type: "DEBIT", amount: "" }]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length > 1) {
      setItems(items.filter((_, i) => i !== index));
    }
  };

  const handleUpdateItem = (
    index: number,
    field: keyof EditItemDraft,
    value: number | string
  ) => {
    const updated = [...items];
    const item = { ...updated[index] };
    if (field === "entry_type") {
      item.entry_type = value as "DEBIT" | "CREDIT";
    } else if (field === "ledger_id") {
      item.ledger_id = typeof value === "number" ? value : parseInt(value as string);
    } else if (field === "amount") {
      item.amount = value;
    }
    updated[index] = item;
    setItems(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (transactionId == null || !formData) return;
    setError(null);

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item.ledger_id) {
        setError(`Please select a ledger for row ${i + 1}`);
        return;
      }
      const amount = typeof item.amount === "string" ? parseFloat(item.amount) : item.amount;
      if (!amount || amount <= 0) {
        setError(`Please enter a valid amount for row ${i + 1}`);
        return;
      }
    }

    if (!isBalanced) {
      setError(`Transaction is not balanced. Difference: ${Math.abs(balanceDifference).toFixed(2)}`);
      return;
    }

    const transactionItems: TransactionItem[] = items.map((item) => ({
      ledger_id: item.ledger_id,
      entry_type: item.entry_type,
      amount: typeof item.amount === "string" ? parseFloat(item.amount) : item.amount,
    }));

    try {
      await updateTransactionMutation.mutateAsync({
        transactionId,
        data: { ...formData, items: transactionItems },
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update transaction");
    }
  };

  return (
    <RightDrawer open={transactionId !== null} onClose={onClose} title="Edit Transaction" width="xl">
      {loading ? (
        <div className="py-8 text-center">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">Loading transaction…</p>
        </div>
      ) : formData ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-2 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Transaction Date *
            </label>
            <DatePicker
              selected={formData.transaction_date ? new Date(formData.transaction_date) : null}
              onChange={(date: Date | null) => {
                if (date) {
                  setFormData({ ...formData, transaction_date: formatDateForAPI(date) });
                }
              }}
              dateFormat="dd/MM/yyyy"
              className="w-full rounded-lg border border-zinc-300 bg-white px-4 py-2 text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              required
              popperPlacement="bottom-start"
              popperClassName="react-datepicker-popper-no-backdrop"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Reference
            </label>
            <input
              type="text"
              value={formData.reference || ""}
              onChange={(e) => setFormData({ ...formData, reference: e.target.value || null })}
              className="w-full rounded-lg border border-zinc-300 bg-white px-4 py-2 text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              placeholder="Optional reference"
            />
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Transaction Items *
              </label>
              <button
                type="button"
                onClick={handleAddItem}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
              >
                + Add Entry
              </button>
            </div>

            <ul className="flex flex-col gap-3">
              {items.map((item, index) => (
                <li
                  key={index}
                  className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-700"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      Row {index + 1}
                    </span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(index)}
                        className="rounded p-1 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/20"
                        title="Remove row"
                      >
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M6 18L18 6M6 6l12 12"
                          />
                        </svg>
                      </button>
                    )}
                  </div>
                  <div className="mt-2 flex flex-col gap-2">
                    <SearchableSelect
                      options={ledgers.map((ledger) => ({
                        value: ledger.id,
                        label: ledger.name,
                        searchText: ledger.name,
                      }))}
                      value={item.ledger_id || 0}
                      onChange={(value) =>
                        handleUpdateItem(
                          index,
                          "ledger_id",
                          typeof value === "number" ? value : parseInt(value as string)
                        )
                      }
                      placeholder="Select ledger"
                      searchPlaceholder="Type to search ledgers..."
                      required
                      className="w-full"
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <select
                        value={item.entry_type}
                        onChange={(e) =>
                          handleUpdateItem(index, "entry_type", e.target.value as "DEBIT" | "CREDIT")
                        }
                        required
                        className="rounded-lg border border-zinc-300 bg-white px-2 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                      >
                        <option value="DEBIT">DR</option>
                        <option value="CREDIT">CR</option>
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={
                          item.entry_type === "DEBIT"
                            ? typeof item.amount === "string"
                              ? item.amount
                              : item.amount.toString()
                            : ""
                        }
                        onChange={(e) => handleUpdateItem(index, "amount", e.target.value)}
                        disabled={item.entry_type === "CREDIT"}
                        placeholder="Dr 0.00"
                        className={`rounded-lg border border-zinc-300 px-2 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 ${
                          item.entry_type === "CREDIT"
                            ? "cursor-not-allowed bg-zinc-100 opacity-50 dark:bg-zinc-900"
                            : "bg-white"
                        }`}
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={
                          item.entry_type === "CREDIT"
                            ? typeof item.amount === "string"
                              ? item.amount
                              : item.amount.toString()
                            : ""
                        }
                        onChange={(e) => handleUpdateItem(index, "amount", e.target.value)}
                        disabled={item.entry_type === "DEBIT"}
                        placeholder="Cr 0.00"
                        className={`rounded-lg border border-zinc-300 px-2 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 ${
                          item.entry_type === "DEBIT"
                            ? "cursor-not-allowed bg-zinc-100 opacity-50 dark:bg-zinc-900"
                            : "bg-white"
                        }`}
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-lg border-2 border-zinc-300 bg-zinc-50 p-4 dark:border-zinc-700 dark:bg-zinc-800/50">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Balance Status:</span>
              <span
                className={`text-sm font-semibold ${
                  isBalanced ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"
                }`}
              >
                {isBalanced ? "✓ Balanced" : `Out of balance: ${Math.abs(balanceDifference).toFixed(2)}`}
              </span>
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 p-4 text-sm text-red-800 dark:bg-red-900/20 dark:text-red-200">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-300 px-6 py-2 font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={updateTransactionMutation.isPending || !isBalanced}
              className="rounded-lg bg-blue-600 px-6 py-2 font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600"
            >
              {updateTransactionMutation.isPending ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      ) : null}
    </RightDrawer>
  );
}
