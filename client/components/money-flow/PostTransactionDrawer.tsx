"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { RightDrawer } from "@/components/RightDrawer";
import { SearchableSelect } from "@/components/SearchableSelect";
import {
  useLedgers,
  useLedgerGroups,
  useCreateLedger,
  useCreateLedgerGroup,
  useParentLedgerGroups,
  useLedgerItems,
  useCreateLedgerItem,
  useUpdateLedgerItem,
} from "@/lib/hooks/use-accounts";
import { useCreateTransaction } from "@/lib/hooks/use-transactions";
import type {
  LedgerCreate,
  LedgerGroup,
  LedgerGroupCreate,
  LedgerItem,
  LedgerItemCreate,
} from "@/lib/api/accounts";
import type { TransactionItem, TransactionType } from "@/lib/api/transactions";

type PostKind = "expense" | "income" | "asset" | "liability" | "transfer" | "journal";
type AssetMode = "buy" | "sell";
type LiabilityMode = "take" | "pay";
type LedgerTarget = "itemLedger" | "account" | "toAccount" | "charge";

interface ItemLine {
  item_id: number;
  amount: string;
}

interface JournalLine {
  ledger_id: number;
  entry_type: "DEBIT" | "CREDIT";
  amount: string;
}

interface PostForm {
  transaction_date: Date;
  reference: string;
  account_id: number;
  to_account_id: number;
  amount: string;
  charge_ledger_id: number;
  charge_amount: string;
  interest_ledger_id: number;
  interest_amount: string;
}

const KIND_OPTIONS: { value: PostKind; label: string }[] = [
  { value: "expense", label: "Expense" },
  { value: "income", label: "Income" },
  { value: "asset", label: "Asset" },
  { value: "liability", label: "Liability" },
  { value: "transfer", label: "Transfer" },
  { value: "journal", label: "Journal" },
];

const ITEM_KINDS: PostKind[] = ["expense", "income", "asset", "liability"];
const AVOIDABLE_KINDS: PostKind[] = ["expense", "asset", "liability"];

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-4 py-2 text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100";
const labelClass = "mb-2 block text-sm font-medium text-zinc-700 dark:text-zinc-300";
const cancelButtonClass =
  "rounded-lg border border-zinc-300 px-6 py-2 font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800";
const primaryButtonClass =
  "rounded-lg bg-blue-600 px-6 py-2 font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600";
const errorClass = "rounded-lg bg-red-50 p-4 text-sm text-red-800 dark:bg-red-900/20 dark:text-red-200";

function formatKsh(value: number): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: true,
  });
}

function formatDateForAPI(date: Date | null): string {
  if (!date) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toCents(value: number): number {
  return Math.round(value * 100);
}

function emptyForm(date: Date = new Date(), reference = ""): PostForm {
  return {
    transaction_date: date,
    reference,
    account_id: 0,
    to_account_id: 0,
    amount: "",
    charge_ledger_id: 0,
    charge_amount: "",
    interest_ledger_id: 0,
    interest_amount: "",
  };
}

const emptyLines = (): ItemLine[] => [{ item_id: 0, amount: "" }];
const emptyJournalLines = (): JournalLine[] => [
  { ledger_id: 0, entry_type: "DEBIT", amount: "" },
  { ledger_id: 0, entry_type: "CREDIT", amount: "" },
];

function toNumber(value: string | number): number {
  return typeof value === "number" ? value : parseInt(value as string);
}

/**
 * Global "Post Transaction" flow - reachable from any page via the header's
 * "more actions" menu. One drawer for every kind of posting (expense,
 * income, asset, liability, transfer, journal); the type select in the
 * header swaps the fields. Also owns every nested "create X while picking"
 * drawer (item, ledger, ledger group).
 */
export function PostTransactionDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { data: ledgers = [], isLoading: ledgersLoading } = useLedgers();
  const { data: groups = [] } = useLedgerGroups();
  const { data: parentGroups = [] } = useParentLedgerGroups();
  const { data: ledgerItems = [] } = useLedgerItems();
  const createTransactionMutation = useCreateTransaction();
  const createLedgerMutation = useCreateLedger();
  const createLedgerGroupMutation = useCreateLedgerGroup();
  const createLedgerItemMutation = useCreateLedgerItem();
  const updateLedgerItemMutation = useUpdateLedgerItem();

  const [kind, setKind] = useState<PostKind>("expense");
  const [assetMode, setAssetMode] = useState<AssetMode>("buy");
  const [liabilityMode, setLiabilityMode] = useState<LiabilityMode>("take");
  const [form, setForm] = useState<PostForm>(() => emptyForm());
  const [lines, setLines] = useState<ItemLine[]>(emptyLines);
  const [journalLines, setJournalLines] = useState<JournalLine[]>(emptyJournalLines);
  const [error, setError] = useState<string | null>(null);

  const [itemDrawerOpen, setItemDrawerOpen] = useState(false);
  const [creatingItemForLineIndex, setCreatingItemForLineIndex] = useState<number | null>(null);
  const [itemForm, setItemForm] = useState<LedgerItemCreate & { is_avoidable: boolean }>({
    name: "",
    ledger_id: 0,
    is_avoidable: true,
  });
  const [ledgerTarget, setLedgerTarget] = useState<LedgerTarget | null>(null);
  const [ledgerForm, setLedgerForm] = useState<LedgerCreate>({ name: "", ledger_group_id: 0 });
  const [groupDrawerOpen, setGroupDrawerOpen] = useState(false);
  const [groupForm, setGroupForm] = useState<LedgerGroupCreate>({
    name: "",
    parent_ledger_group_id: 0,
    category: "other",
  });

  const parentNameOf = (group: LedgerGroup): string =>
    (
      group.parent_ledger_group?.name ??
      parentGroups.find((parent) => parent.id === group.parent_ledger_group_id)?.name ??
      ""
    ).toLowerCase();

  const isAccountGroup = (group: LedgerGroup) =>
    group.category === "bank_accounts" || group.category === "cash_accounts";

  const expenditureParent = parentGroups.find((parent) => parent.name.toLowerCase() === "expenditure");

  const accountGroups = groups.filter(isAccountGroup);
  const chargeGroups = groups.filter((group) => group.category === "bank_charges");
  const expenseGroups = expenditureParent
    ? groups.filter((group) => group.parent_ledger_group_id === expenditureParent.id)
    : groups.filter((group) => group.category === "expenses");
  const incomeGroups = groups.filter((group) => group.category === "incomes");
  const assetItemGroups = groups.filter(
    (group) => !isAccountGroup(group) && parentNameOf(group).includes("asset")
  );
  const liabilityItemGroups = groups.filter((group) => parentNameOf(group).includes("liabilit"));

  const itemGroupsByKind: Record<PostKind, LedgerGroup[]> = {
    expense: expenseGroups,
    income: incomeGroups,
    asset: assetItemGroups,
    liability: liabilityItemGroups,
    transfer: [],
    journal: [],
  };

  const ledgersInGroups = (groupList: LedgerGroup[]) =>
    ledgers.filter((ledger) => groupList.some((group) => group.id === ledger.ledger_group_id));

  const accountLedgers = ledgersInGroups(accountGroups);
  const chargeLedgers = ledgersInGroups(chargeGroups);
  const expenseLedgers = ledgersInGroups(expenseGroups);
  const itemGroups = itemGroupsByKind[kind];
  const itemLedgers = ledgersInGroups(itemGroups);
  const kindItems = ledgerItems.filter((item) =>
    itemLedgers.some((ledger) => ledger.id === item.ledger_id)
  );

  const ledgerNameById = useMemo(() => {
    const map = new Map<number, string>();
    ledgers.forEach((ledger) => map.set(ledger.id, ledger.name));
    return map;
  }, [ledgers]);
  const itemById = useMemo(() => {
    const map = new Map<number, LedgerItem>();
    ledgerItems.forEach((item) => map.set(item.id, item));
    return map;
  }, [ledgerItems]);

  const isItemKind = ITEM_KINDS.includes(kind);
  const showAvoidable = AVOIDABLE_KINDS.includes(kind);
  const inflow =
    kind === "income" ||
    (kind === "asset" && assetMode === "sell") ||
    (kind === "liability" && liabilityMode === "take");
  const showInterest = kind === "liability" && liabilityMode === "pay";
  const kindLabel = KIND_OPTIONS.find((option) => option.value === kind)?.label ?? "Transaction";

  const itemPlaceholder: Record<PostKind, string> = {
    expense: "What did you buy?",
    income: "What did you earn from?",
    asset: "Which asset?",
    liability: "Which liability?",
    transfer: "",
    journal: "",
  };

  const itemsTotal = lines.reduce((sum, line) => sum + (parseFloat(line.amount) || 0), 0);
  const chargeValue = form.charge_ledger_id ? parseFloat(form.charge_amount) || 0 : 0;
  const interestValue =
    showInterest && form.interest_ledger_id ? parseFloat(form.interest_amount) || 0 : 0;
  const transferAmount = parseFloat(form.amount) || 0;
  const journalDebits = journalLines.reduce(
    (sum, line) => sum + (line.entry_type === "DEBIT" ? parseFloat(line.amount) || 0 : 0),
    0
  );
  const journalCredits = journalLines.reduce(
    (sum, line) => sum + (line.entry_type === "CREDIT" ? parseFloat(line.amount) || 0 : 0),
    0
  );

  let totalToPost = 0;
  if (isItemKind) totalToPost = inflow ? itemsTotal : itemsTotal + chargeValue + interestValue;
  else if (kind === "transfer") totalToPost = transferAmount + chargeValue;
  else totalToPost = journalDebits;

  const handleKindChange = (next: PostKind) => {
    setKind(next);
    setForm(emptyForm(form.transaction_date, form.reference));
    setLines(emptyLines());
    setJournalLines(emptyJournalLines());
    setError(null);
  };

  const handleModeChange = (apply: () => void) => {
    apply();
    setForm(emptyForm(form.transaction_date, form.reference));
    setLines(emptyLines());
    setError(null);
  };

  const updateLine = (index: number, field: keyof ItemLine, value: number | string) => {
    setLines((prev) =>
      prev.map((line, i) =>
        i === index
          ? field === "item_id"
            ? { ...line, item_id: toNumber(value) }
            : { ...line, amount: String(value) }
          : line
      )
    );
  };

  const updateJournalLine = (index: number, patch: Partial<JournalLine>) => {
    setJournalLines((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  };

  const resetAfterPost = () => {
    setForm(emptyForm());
    setLines(emptyLines());
    setJournalLines(emptyJournalLines());
  };

  const handleToggleAvoidable = async (itemId: number, isAvoidable: boolean) => {
    const item = itemById.get(itemId);
    if (!item || item.is_avoidable === isAvoidable) return;
    setError(null);
    try {
      await updateLedgerItemMutation.mutateAsync({
        id: item.id,
        data: { name: item.name, ledger_id: item.ledger_id, is_avoidable: isAvoidable },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update item");
    }
  };

  const buildItemKindTransaction = (): {
    type: TransactionType;
    total: number;
    items: TransactionItem[];
  } | null => {
    if (!form.account_id) {
      setError(inflow ? "Please select a receiving account" : "Please select a paying account");
      return null;
    }
    for (let i = 0; i < lines.length; i++) {
      if (!lines[i].item_id) {
        setError(`Please select an item for row ${i + 1}`);
        return null;
      }
      if (!lines[i].amount || parseFloat(lines[i].amount) <= 0) {
        setError(`Please enter a valid amount for row ${i + 1}`);
        return null;
      }
    }
    if (form.charge_ledger_id && chargeValue <= 0) {
      setError("Please enter a valid charge amount");
      return null;
    }
    if (showInterest && form.interest_ledger_id && interestValue <= 0) {
      setError("Please enter a valid interest amount");
      return null;
    }
    if (inflow && toCents(chargeValue) >= toCents(itemsTotal)) {
      setError("The charge must be less than the items total");
      return null;
    }

    const items: TransactionItem[] = [];
    const lineEntry = inflow ? "CREDIT" : "DEBIT";
    lines.forEach((line) =>
      items.push({ item_id: line.item_id, entry_type: lineEntry, amount: parseFloat(line.amount) })
    );
    if (chargeValue > 0) {
      items.push({ ledger_id: form.charge_ledger_id, entry_type: "DEBIT", amount: chargeValue });
    }
    if (interestValue > 0) {
      items.push({ ledger_id: form.interest_ledger_id, entry_type: "DEBIT", amount: interestValue });
    }
    if (inflow) {
      items.push({
        ledger_id: form.account_id,
        entry_type: "DEBIT",
        amount: itemsTotal - chargeValue,
      });
    } else {
      items.push({
        ledger_id: form.account_id,
        entry_type: "CREDIT",
        amount: itemsTotal + chargeValue + interestValue,
      });
    }

    const type: TransactionType =
      kind === "expense" ? "MONEY_PAID" : kind === "income" ? "MONEY_RECEIVED" : "JOURNAL";
    return { type, total: inflow ? itemsTotal : itemsTotal + chargeValue + interestValue, items };
  };

  const buildTransferTransaction = (): {
    type: TransactionType;
    total: number;
    items: TransactionItem[];
  } | null => {
    if (!form.account_id) {
      setError("Please select the account to transfer from");
      return null;
    }
    if (!form.to_account_id) {
      setError("Please select the account to transfer to");
      return null;
    }
    if (form.account_id === form.to_account_id) {
      setError("The from and to accounts must be different");
      return null;
    }
    if (!form.amount || transferAmount <= 0) {
      setError("Please enter a valid amount");
      return null;
    }
    if (form.charge_ledger_id && chargeValue <= 0) {
      setError("Please enter a valid charge amount");
      return null;
    }
    const items: TransactionItem[] = [
      { ledger_id: form.to_account_id, entry_type: "DEBIT", amount: transferAmount },
    ];
    if (chargeValue > 0) {
      items.push({ ledger_id: form.charge_ledger_id, entry_type: "DEBIT", amount: chargeValue });
    }
    items.push({
      ledger_id: form.account_id,
      entry_type: "CREDIT",
      amount: transferAmount + chargeValue,
    });
    return { type: "JOURNAL", total: transferAmount + chargeValue, items };
  };

  const buildJournalTransaction = (): {
    type: TransactionType;
    total: number;
    items: TransactionItem[];
  } | null => {
    for (let i = 0; i < journalLines.length; i++) {
      if (!journalLines[i].ledger_id) {
        setError(`Please select a ledger for row ${i + 1}`);
        return null;
      }
      if (!journalLines[i].amount || parseFloat(journalLines[i].amount) <= 0) {
        setError(`Please enter a valid amount for row ${i + 1}`);
        return null;
      }
    }
    if (journalDebits <= 0 || toCents(journalDebits) !== toCents(journalCredits)) {
      setError("Total debits must equal total credits");
      return null;
    }
    return {
      type: "JOURNAL",
      total: journalDebits,
      items: journalLines.map((line) => ({
        ledger_id: line.ledger_id,
        entry_type: line.entry_type,
        amount: parseFloat(line.amount),
      })),
    };
  };

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!form.transaction_date) {
      setError("Please select a transaction date");
      return;
    }

    const built = isItemKind
      ? buildItemKindTransaction()
      : kind === "transfer"
        ? buildTransferTransaction()
        : buildJournalTransaction();
    if (!built) return;

    try {
      await createTransactionMutation.mutateAsync({
        transaction_date: formatDateForAPI(form.transaction_date),
        reference: form.reference.trim() !== "" ? form.reference.trim() : null,
        transaction_type: built.type,
        total_amount: built.total,
        items: built.items,
      });
      resetAfterPost();
      onClose();
      alert(`${kindLabel} posted successfully!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to post ${kindLabel.toLowerCase()}`);
    }
  };

  const openItemDrawer = (searchTerm: string, lineIndex: number) => {
    setCreatingItemForLineIndex(lineIndex);
    setItemForm({ name: searchTerm, ledger_id: itemLedgers[0]?.id || 0, is_avoidable: true });
    setItemDrawerOpen(true);
  };

  const closeItemDrawer = () => {
    setItemDrawerOpen(false);
    setError(null);
    setCreatingItemForLineIndex(null);
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!itemForm.name.trim()) {
      setError("Item name is required");
      return;
    }
    if (!itemForm.ledger_id) {
      setError("Please select which ledger this item posts to");
      return;
    }
    try {
      const newItem = await createLedgerItemMutation.mutateAsync(itemForm);
      if (creatingItemForLineIndex !== null) {
        updateLine(creatingItemForLineIndex, "item_id", newItem.id);
      }
      setItemForm({ name: "", ledger_id: 0, is_avoidable: true });
      closeItemDrawer();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create item");
    }
  };

  const groupsForTarget = (target: LedgerTarget): LedgerGroup[] =>
    target === "itemLedger" ? itemGroups : target === "charge" ? chargeGroups : accountGroups;

  const categoryForTarget = (target: LedgerTarget): LedgerGroupCreate["category"] => {
    if (target === "charge") return "bank_charges";
    if (target === "itemLedger") {
      if (kind === "expense") return "expenses";
      if (kind === "income") return "incomes";
      return "other";
    }
    return "bank_accounts";
  };

  const openLedgerDrawer = (target: LedgerTarget, searchTerm: string) => {
    setLedgerForm({ name: searchTerm, ledger_group_id: groupsForTarget(target)[0]?.id || 0 });
    setLedgerTarget(target);
  };

  const closeLedgerDrawer = () => {
    setLedgerTarget(null);
    setError(null);
  };

  const handleCreateLedger = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!ledgerForm.name.trim()) {
      setError("Name is required");
      return;
    }
    if (!ledgerForm.ledger_group_id) {
      setError("Please select a ledger group");
      return;
    }
    try {
      const created = await createLedgerMutation.mutateAsync(ledgerForm);
      if (ledgerTarget === "itemLedger") setItemForm((prev) => ({ ...prev, ledger_id: created.id }));
      else if (ledgerTarget === "account") setForm((prev) => ({ ...prev, account_id: created.id }));
      else if (ledgerTarget === "toAccount")
        setForm((prev) => ({ ...prev, to_account_id: created.id }));
      else if (ledgerTarget === "charge")
        setForm((prev) => ({ ...prev, charge_ledger_id: created.id }));
      closeLedgerDrawer();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create ledger");
    }
  };

  const closeGroupDrawer = () => {
    setGroupDrawerOpen(false);
    setGroupForm({ name: "", parent_ledger_group_id: 0, category: "other" });
    setError(null);
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!groupForm.name.trim()) {
      setError("Ledger group name is required");
      return;
    }
    if (!groupForm.parent_ledger_group_id) {
      setError("Please select a parent ledger group");
      return;
    }
    try {
      const created = await createLedgerGroupMutation.mutateAsync(groupForm);
      setLedgerForm((prev) => ({ ...prev, ledger_group_id: created.id }));
      closeGroupDrawer();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create ledger group");
    }
  };

  const ledgerStackLevel = ledgerTarget === "itemLedger" ? 2 : 1;
  const ledgerDrawerTitle =
    ledgerTarget === "itemLedger"
      ? `Create ${kindLabel} Ledger`
      : ledgerTarget === "charge"
        ? "Create Transaction Charges Ledger"
        : "Create Account";

  const accountOptions = accountLedgers.map((ledger) => ({
    value: ledger.id,
    label: ledger.name,
    searchText: ledger.name,
  }));

  const accountSelect = (
    value: number,
    onChange: (id: number) => void,
    target: LedgerTarget,
    placeholder: string
  ) => (
    <>
      <SearchableSelect
        options={accountOptions}
        value={value || 0}
        onChange={(next) => onChange(toNumber(next))}
        placeholder={placeholder}
        searchPlaceholder="Type to search accounts..."
        required
        className="w-full"
        allowClear
        onCreateNew={(searchTerm) => openLedgerDrawer(target, searchTerm)}
        createNewLabel={(searchTerm) => `Create "${searchTerm}" account`}
      />
      {accountLedgers.length === 0 && !ledgersLoading && (
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          No asset accounts found. Create one in{" "}
          <Link href="/accounts" className="text-blue-600 hover:underline dark:text-blue-400">
            Accounts
          </Link>
        </p>
      )}
    </>
  );

  const modeToggle = (
    options: { value: string; label: string }[],
    current: string,
    onSelect: (value: string) => void
  ) => (
    <div className="flex gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => option.value !== current && onSelect(option.value)}
          className={`flex-1 rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
            option.value === current
              ? "border-blue-600 bg-blue-600 text-white dark:border-blue-500 dark:bg-blue-500"
              : "border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );

  const closeMain = () => {
    onClose();
    setError(null);
  };

  const kindSelect = (
    <div className="w-44">
      <SearchableSelect
        options={KIND_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
        value={kind}
        onChange={(value) => handleKindChange(value as PostKind)}
        placeholder="Transaction type"
        className="w-full"
      />
    </div>
  );

  return (
    <>
      <RightDrawer open={open} onClose={closeMain} title="Post Transaction" actions={kindSelect}>
        <form onSubmit={handlePost} className="space-y-4">
          {kind === "asset" &&
            modeToggle(
              [
                { value: "buy", label: "Buy asset" },
                { value: "sell", label: "Sell asset" },
              ],
              assetMode,
              (value) => handleModeChange(() => setAssetMode(value as AssetMode))
            )}
          {kind === "liability" &&
            modeToggle(
              [
                { value: "take", label: "Take on liability" },
                { value: "pay", label: "Pay down liability" },
              ],
              liabilityMode,
              (value) => handleModeChange(() => setLiabilityMode(value as LiabilityMode))
            )}

          {isItemKind && (
            <div className="space-y-3">
              <label className={labelClass}>Items *</label>
              {lines.map((line, index) => {
                const selected = line.item_id ? itemById.get(line.item_id) : undefined;
                return (
                  <div
                    key={index}
                    className="space-y-2 rounded-lg border border-zinc-200 p-3 dark:border-zinc-700"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <div className="flex-1">
                        <SearchableSelect
                          options={kindItems.map((item) => ({
                            value: item.id,
                            label: item.name,
                            searchText: item.name,
                          }))}
                          value={line.item_id || 0}
                          onChange={(value) => updateLine(index, "item_id", value)}
                          placeholder={itemPlaceholder[kind]}
                          searchPlaceholder="Type to search items..."
                          required
                          allowClear
                          createNewFirst
                          onCreateNew={(searchTerm) => openItemDrawer(searchTerm, index)}
                          createNewLabel={(searchTerm) =>
                            searchTerm ? `Create "${searchTerm}" item` : "Create new item"
                          }
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={line.amount}
                          onChange={(e) => updateLine(index, "amount", e.target.value)}
                          required
                          placeholder="0.00"
                          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 sm:w-32"
                        />
                        {lines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setLines((prev) => prev.filter((_, i) => i !== index))}
                            className="shrink-0 rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                            aria-label="Remove item"
                          >
                            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        )}
                      </div>
                    </div>
                    {selected && (
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Posts to: {ledgerNameById.get(selected.ledger_id) ?? "…"}
                        </p>
                        {showAvoidable && (
                          <div className="flex overflow-hidden rounded-lg border border-zinc-300 text-xs font-medium dark:border-zinc-700">
                            <button
                              type="button"
                              onClick={() => void handleToggleAvoidable(selected.id, true)}
                              className={`flex-1 px-3 py-1.5 ${
                                selected.is_avoidable
                                  ? "bg-amber-500 text-white"
                                  : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                              }`}
                            >
                              Avoidable
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleAvoidable(selected.id, false)}
                              className={`flex-1 px-3 py-1.5 ${
                                !selected.is_avoidable
                                  ? "bg-emerald-600 text-white"
                                  : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                              }`}
                            >
                              Unavoidable
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() => setLines((prev) => [...prev, { item_id: 0, amount: "" }])}
                className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                + Add another item
              </button>
              {kindItems.length === 0 && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  No items yet - type a name above and choose &quot;Create&quot; to add one.
                </p>
              )}
              <div className="flex items-center justify-between rounded-lg bg-zinc-50 px-4 py-2.5 dark:bg-zinc-800/50">
                <span className="text-sm font-medium text-zinc-600 dark:text-zinc-400">Items total</span>
                <span className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                  {formatKsh(itemsTotal)}
                </span>
              </div>
            </div>
          )}

          {kind === "journal" && (
            <div className="space-y-3">
              <label className={labelClass}>Journal lines *</label>
              {journalLines.map((line, index) => (
                <div
                  key={index}
                  className="space-y-2 rounded-lg border border-zinc-200 p-3 dark:border-zinc-700"
                >
                  <SearchableSelect
                    options={ledgers.map((ledger) => ({
                      value: ledger.id,
                      label: ledger.name,
                      searchText: `${ledger.name} ${ledger.ledger_group?.name ?? ""}`,
                    }))}
                    value={line.ledger_id || 0}
                    onChange={(value) => updateJournalLine(index, { ledger_id: toNumber(value) })}
                    placeholder="Select ledger"
                    searchPlaceholder="Type to search ledgers..."
                    required
                    allowClear
                    className="w-full"
                  />
                  <div className="flex items-center gap-2">
                    <div className="w-32 shrink-0">
                      <SearchableSelect
                        options={[
                          { value: "DEBIT", label: "Debit" },
                          { value: "CREDIT", label: "Credit" },
                        ]}
                        value={line.entry_type}
                        onChange={(value) =>
                          updateJournalLine(index, { entry_type: value as "DEBIT" | "CREDIT" })
                        }
                        placeholder="Debit or credit"
                        className="w-full"
                      />
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={line.amount}
                      onChange={(e) => updateJournalLine(index, { amount: e.target.value })}
                      required
                      placeholder="0.00"
                      className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                    />
                    {journalLines.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setJournalLines((prev) => prev.filter((_, i) => i !== index))}
                        className="shrink-0 rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                        aria-label="Remove line"
                      >
                        <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setJournalLines((prev) => [...prev, { ledger_id: 0, entry_type: "DEBIT", amount: "" }])
                }
                className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                + Add line
              </button>
              <div className="space-y-1 rounded-lg bg-zinc-50 px-4 py-2.5 text-sm dark:bg-zinc-800/50">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-600 dark:text-zinc-400">Total debits</span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">{formatKsh(journalDebits)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-600 dark:text-zinc-400">Total credits</span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">{formatKsh(journalCredits)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-600 dark:text-zinc-400">Difference</span>
                  <span
                    className={`font-semibold ${
                      toCents(journalDebits) === toCents(journalCredits)
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-red-600 dark:text-red-400"
                    }`}
                  >
                    {formatKsh(Math.abs(journalDebits - journalCredits))}
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={labelClass}>Transaction Date *</label>
              <DatePicker
                selected={form.transaction_date}
                onChange={(date: Date | null) => {
                  if (date) setForm((prev) => ({ ...prev, transaction_date: date }));
                }}
                dateFormat="dd/MM/yyyy"
                className={inputClass}
                required
                popperPlacement="bottom-start"
                popperClassName="react-datepicker-popper-no-backdrop"
              />
            </div>

            <div>
              <label className={labelClass}>Narration (optional)</label>
              <input
                type="text"
                value={form.reference}
                onChange={(e) => setForm((prev) => ({ ...prev, reference: e.target.value }))}
                placeholder={`What is this ${kindLabel.toLowerCase()} about?`}
                className={inputClass}
              />
            </div>

            {isItemKind && (
              <div>
                <label className={labelClass}>
                  {inflow ? "Receiving Account *" : "Paying Account *"}
                </label>
                {accountSelect(
                  form.account_id,
                  (id) => setForm((prev) => ({ ...prev, account_id: id })),
                  "account",
                  inflow ? "Select receiving account" : "Select paying account"
                )}
              </div>
            )}

            {kind === "transfer" && (
              <>
                <div>
                  <label className={labelClass}>Transfer From *</label>
                  {accountSelect(
                    form.account_id,
                    (id) => setForm((prev) => ({ ...prev, account_id: id })),
                    "account",
                    "Select account to transfer from"
                  )}
                </div>
                <div>
                  <label className={labelClass}>Transfer To *</label>
                  {accountSelect(
                    form.to_account_id,
                    (id) => setForm((prev) => ({ ...prev, to_account_id: id })),
                    "toAccount",
                    "Select account to transfer to"
                  )}
                </div>
                <div>
                  <label className={labelClass}>Amount *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={form.amount}
                    onChange={(e) => setForm((prev) => ({ ...prev, amount: e.target.value }))}
                    required
                    placeholder="0.00"
                    className={inputClass}
                  />
                </div>
              </>
            )}

            {kind !== "journal" && (
              <>
                <div>
                  <label className={labelClass}>Transaction Charges Ledger (Optional)</label>
                  <SearchableSelect
                    options={chargeLedgers.map((ledger) => ({
                      value: ledger.id,
                      label: ledger.name,
                      searchText: ledger.name,
                    }))}
                    value={form.charge_ledger_id || 0}
                    onChange={(value) => {
                      const id = toNumber(value);
                      setForm((prev) => ({
                        ...prev,
                        charge_ledger_id: id,
                        charge_amount: id ? prev.charge_amount : "",
                      }));
                    }}
                    placeholder="Select transaction charges ledger (optional)"
                    searchPlaceholder="Type to search transaction charges ledgers..."
                    className="w-full"
                    allowClear
                    onCreateNew={(searchTerm) => openLedgerDrawer("charge", searchTerm)}
                    createNewLabel={(searchTerm) => `Create "${searchTerm}" transaction charges ledger`}
                  />
                </div>

                {form.charge_ledger_id > 0 && (
                  <div>
                    <label className={labelClass}>Transaction Charges Amount *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={form.charge_amount}
                      onChange={(e) => setForm((prev) => ({ ...prev, charge_amount: e.target.value }))}
                      required
                      placeholder="0.00"
                      className={inputClass}
                    />
                  </div>
                )}
              </>
            )}

            {showInterest && (
              <>
                <div>
                  <label className={labelClass}>Interest Expense Ledger (Optional)</label>
                  <SearchableSelect
                    options={expenseLedgers.map((ledger) => ({
                      value: ledger.id,
                      label: ledger.name,
                      searchText: ledger.name,
                    }))}
                    value={form.interest_ledger_id || 0}
                    onChange={(value) => {
                      const id = toNumber(value);
                      setForm((prev) => ({
                        ...prev,
                        interest_ledger_id: id,
                        interest_amount: id ? prev.interest_amount : "",
                      }));
                    }}
                    placeholder="Select interest expense ledger (optional)"
                    searchPlaceholder="Type to search expense ledgers..."
                    className="w-full"
                    allowClear
                  />
                </div>

                {form.interest_ledger_id > 0 && (
                  <div>
                    <label className={labelClass}>Interest Amount *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={form.interest_amount}
                      onChange={(e) => setForm((prev) => ({ ...prev, interest_amount: e.target.value }))}
                      required
                      placeholder="0.00"
                      className={inputClass}
                    />
                  </div>
                )}
              </>
            )}
          </div>

          {error && <div className={errorClass}>{error}</div>}

          {kind !== "journal" && (
            <div className="flex items-center justify-between rounded-lg border border-zinc-200 px-4 py-3 dark:border-zinc-700">
              <span className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">Total to post</span>
              <span className="text-lg font-bold text-zinc-900 dark:text-zinc-100">{formatKsh(totalToPost)}</span>
            </div>
          )}

          <div className="flex justify-end gap-4">
            <button type="button" onClick={closeMain} className={cancelButtonClass}>
              Cancel
            </button>
            <button type="submit" disabled={createTransactionMutation.isPending} className={primaryButtonClass}>
              {createTransactionMutation.isPending ? "Posting..." : `Post ${kindLabel}`}
            </button>
          </div>
        </form>
      </RightDrawer>

      <RightDrawer
        open={itemDrawerOpen}
        onClose={closeItemDrawer}
        title="Create Item"
        width="md"
        stackLevel={1}
      >
        <form onSubmit={handleCreateItem} className="space-y-4">
          <div>
            <label className={labelClass}>Item Name *</label>
            <input
              type="text"
              value={itemForm.name}
              onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
              required
              className={inputClass}
              placeholder="e.g., Tea Leaves, Rent, Cloud Subscription"
            />
          </div>

          <div>
            <label className={labelClass}>Posts to Ledger *</label>
            <SearchableSelect
              options={itemLedgers.map((ledger) => ({
                value: ledger.id,
                label: ledger.name,
                searchText: ledger.name,
              }))}
              value={itemForm.ledger_id || 0}
              onChange={(value) => setItemForm({ ...itemForm, ledger_id: toNumber(value) })}
              placeholder="Select which ledger this item posts to"
              searchPlaceholder="Type to search ledgers..."
              required
              className="w-full"
              onCreateNew={(searchTerm) => openLedgerDrawer("itemLedger", searchTerm)}
              createNewLabel={(searchTerm) => `Create "${searchTerm}" ${kindLabel.toLowerCase()} ledger`}
            />
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              You can change this later - every past transaction for this item will move with it.
            </p>
          </div>

          {showAvoidable && (
            <div>
              <label className={labelClass}>Is this avoidable?</label>
              {modeToggle(
                [
                  { value: "avoidable", label: "Avoidable" },
                  { value: "unavoidable", label: "Unavoidable" },
                ],
                itemForm.is_avoidable ? "avoidable" : "unavoidable",
                (value) => setItemForm({ ...itemForm, is_avoidable: value === "avoidable" })
              )}
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Unavoidable means you would have to pay it either way, like rent. You can change this later.
              </p>
            </div>
          )}

          {error && <div className={errorClass}>{error}</div>}

          <div className="flex justify-end gap-4">
            <button type="button" onClick={closeItemDrawer} className={cancelButtonClass}>
              Cancel
            </button>
            <button type="submit" disabled={createLedgerItemMutation.isPending} className={primaryButtonClass}>
              {createLedgerItemMutation.isPending ? "Creating..." : "Create Item"}
            </button>
          </div>
        </form>
      </RightDrawer>

      <RightDrawer
        open={ledgerTarget !== null}
        onClose={closeLedgerDrawer}
        title={ledgerDrawerTitle}
        width="md"
        stackLevel={ledgerStackLevel}
      >
        <form onSubmit={handleCreateLedger} className="space-y-4">
          <div>
            <label className={labelClass}>Name *</label>
            <input
              type="text"
              value={ledgerForm.name}
              onChange={(e) => setLedgerForm({ ...ledgerForm, name: e.target.value })}
              required
              className={inputClass}
              placeholder={
                ledgerTarget === "charge"
                  ? "e.g., Bank Charges, Transaction Fees"
                  : ledgerTarget === "itemLedger"
                    ? "e.g., Office Supplies, Travel Expenses"
                    : "e.g., Equity Bank, M-Pesa, Cash"
              }
            />
          </div>

          <div>
            <label className={labelClass}>Ledger Group *</label>
            <SearchableSelect
              options={(ledgerTarget ? groupsForTarget(ledgerTarget) : []).map((group) => ({
                value: group.id,
                label: group.name,
                searchText: group.parent_ledger_group
                  ? `${group.name} ${group.parent_ledger_group.name}`
                  : group.name,
              }))}
              value={ledgerForm.ledger_group_id || 0}
              onChange={(value) => setLedgerForm({ ...ledgerForm, ledger_group_id: toNumber(value) })}
              placeholder="Select a ledger group"
              searchPlaceholder="Type to search ledger groups..."
              required
              className="w-full"
              onCreateNew={(searchTerm) => {
                setGroupForm({
                  name: searchTerm,
                  parent_ledger_group_id: 0,
                  category: ledgerTarget ? categoryForTarget(ledgerTarget) : "other",
                });
                setGroupDrawerOpen(true);
              }}
              createNewLabel={(searchTerm) => `Create "${searchTerm}" ledger group`}
            />
          </div>

          {error && <div className={errorClass}>{error}</div>}

          <div className="flex justify-end gap-4">
            <button type="button" onClick={closeLedgerDrawer} className={cancelButtonClass}>
              Cancel
            </button>
            <button type="submit" disabled={createLedgerMutation.isPending} className={primaryButtonClass}>
              {createLedgerMutation.isPending ? "Creating..." : "Create"}
            </button>
          </div>
        </form>
      </RightDrawer>

      <RightDrawer
        open={groupDrawerOpen}
        onClose={closeGroupDrawer}
        title="Create Ledger Group"
        width="lg"
        stackLevel={ledgerStackLevel + 1}
      >
        <form onSubmit={handleCreateGroup} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={labelClass}>Name *</label>
              <input
                type="text"
                value={groupForm.name}
                onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
                required
                className={inputClass}
                placeholder="e.g., Bank Accounts, Cash Accounts"
              />
            </div>

            <div>
              <label className={labelClass}>Parent Ledger Group *</label>
              <SearchableSelect
                options={parentGroups.map((group) => ({
                  value: group.id,
                  label: group.name,
                  searchText: group.name,
                }))}
                value={groupForm.parent_ledger_group_id || 0}
                onChange={(value) =>
                  setGroupForm({ ...groupForm, parent_ledger_group_id: toNumber(value) })
                }
                placeholder="Select a parent ledger group"
                searchPlaceholder="Type to search parent groups..."
                required
                className="w-full"
              />
            </div>

            <div>
              <label className={labelClass}>Category *</label>
              <SearchableSelect
                options={[
                  { value: "incomes", label: "Incomes" },
                  { value: "expenses", label: "Expenses" },
                  { value: "bank_accounts", label: "Bank Accounts" },
                  { value: "cash_accounts", label: "Cash Accounts" },
                  { value: "bank_charges", label: "Bank Charges" },
                  { value: "other", label: "Other" },
                ]}
                value={groupForm.category}
                onChange={(value) =>
                  setGroupForm({ ...groupForm, category: value as LedgerGroupCreate["category"] })
                }
                placeholder="Select a category"
                required
                className="w-full"
              />
            </div>
          </div>

          {error && <div className={errorClass}>{error}</div>}

          <div className="flex justify-end gap-4">
            <button type="button" onClick={closeGroupDrawer} className={cancelButtonClass}>
              Cancel
            </button>
            <button type="submit" disabled={createLedgerGroupMutation.isPending} className={primaryButtonClass}>
              {createLedgerGroupMutation.isPending ? "Creating..." : "Create Ledger Group"}
            </button>
          </div>
        </form>
      </RightDrawer>
    </>
  );
}
