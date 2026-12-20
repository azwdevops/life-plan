"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { RightDrawer } from "@/components/RightDrawer";
import { UpcomingExpensesButton } from "@/components/UpcomingExpensesButton";
import { useAuth } from "@/lib/hooks/use-auth";
import { useSidebar } from "@/contexts/SidebarContext";
import { useTransactions } from "@/lib/hooks/use-transactions";
import {
  useLedgers,
  useLedgerGroups,
  useParentLedgerGroups,
  useLedgerItems,
} from "@/lib/hooks/use-accounts";
import { useUpcomingExpenses } from "@/lib/hooks/use-upcoming-expenses";
import {
  buildLedgerBreakdown,
  buildItemBreakdown,
  LedgerBreakdownList,
  FlatBreakdownList,
  type LedgerBreakdownRow,
  type ItemBreakdownRow,
} from "@/components/finance/LedgerBreakdownList";
import {
  ComparativeBreakdownTable,
  ComparativeHeaderRow,
  type ComparativeColumn,
} from "@/components/finance/ComparativeBreakdownTable";
import { getTransactions, type TransactionWithItems } from "@/lib/api/transactions";
import {
  useRecentTransactionsCount,
  RecentTransactionsControls,
  RecentTransactionsSection,
} from "@/components/finance/RecentTransactions";

function formatAmount(value: number): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: true,
  });
}

type PeriodType = "month" | "custom";
type CashBreakdownViewMode = "ledgers" | "items";

const SEARCH_DEBOUNCE_MS = 400;

function monthRange(date: Date): { start: Date; end: Date } {
  const start = new Date(date.getFullYear(), date.getMonth(), 1);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
  return { start, end };
}

function buildCompareBuckets(
  endMonth: Date,
  count: number
): { start: Date; end: Date; label: string }[] {
  const buckets: { start: Date; end: Date; label: string }[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(endMonth.getFullYear(), endMonth.getMonth() - i, 1);
    const { start, end } = monthRange(d);
    const label = d.toLocaleDateString("en-GB", { month: "short", year: "numeric" });
    buckets.push({ start, end, label });
  }
  return buckets;
}

function toComparativeRows(
  rows: LedgerBreakdownRow[] | ItemBreakdownRow[],
  viewMode: CashBreakdownViewMode
): { key: string; name: string; value: number }[] {
  if (viewMode === "items") {
    return (rows as ItemBreakdownRow[]).map((r) => ({ key: r.key, name: r.name, value: r.value }));
  }
  return (rows as LedgerBreakdownRow[]).map((r) => ({
    key: String(r.ledgerId),
    name: r.name,
    value: r.value,
  }));
}

type TxWithItems = {
  transaction_date: string;
  items?: {
    entry_type: string;
    ledger_id: number;
    item_id: number | null;
    amount: number | string;
  }[];
};

/** Shared Cash In / Cash Out computation - income credited to income
 * ledgers, cash out = expenses + transfers whose CREDIT leg hits a bank/cash
 * ledger (so internal transfers between the user's own accounts net out).
 * Used by both the page's own totals and the breakdown drawer. */
function computeCashBreakdown<T extends TxWithItems>({
  incomeTxns,
  expenseTxns,
  transferTxns,
  ledgers,
  ledgerItems,
  incomeLedgerIds,
  bankCashLedgerIds,
  nonBankCashLedgerIds,
  viewMode,
}: {
  incomeTxns: T[];
  expenseTxns: T[];
  transferTxns: T[];
  ledgers: { id: number; name: string }[];
  ledgerItems: { id: number; name: string }[];
  incomeLedgerIds: Set<number>;
  bankCashLedgerIds: Set<number>;
  nonBankCashLedgerIds: Set<number>;
  viewMode: CashBreakdownViewMode;
}): {
  viewMode: CashBreakdownViewMode;
  cashInRows: LedgerBreakdownRow[] | ItemBreakdownRow[];
  cashInItemsByLedgerId: Map<number, { key: string; name: string; value: number }[]>;
  cashOutRows: LedgerBreakdownRow[] | ItemBreakdownRow[];
  cashOutItemsByLedgerId: Map<number, { key: string; name: string; value: number }[]>;
} {
  const cashOutTxns = [...expenseTxns, ...transferTxns].filter((t) =>
    (t.items ?? []).some(
      (item) => item.entry_type === "CREDIT" && bankCashLedgerIds.has(item.ledger_id)
    )
  );

  if (viewMode === "items") {
    return {
      viewMode: "items",
      cashInRows: buildItemBreakdown(incomeTxns, incomeLedgerIds, ledgerItems, "CREDIT"),
      cashInItemsByLedgerId: new Map(),
      cashOutRows: buildItemBreakdown(cashOutTxns, nonBankCashLedgerIds, ledgerItems),
      cashOutItemsByLedgerId: new Map(),
    };
  }

  const cashIn = buildLedgerBreakdown(incomeTxns, incomeLedgerIds, ledgers, ledgerItems, "CREDIT");
  const cashOut = buildLedgerBreakdown(cashOutTxns, nonBankCashLedgerIds, ledgers, ledgerItems);
  return {
    viewMode: "ledgers",
    cashInRows: cashIn.rows,
    cashInItemsByLedgerId: cashIn.itemsByLedgerId,
    cashOutRows: cashOut.rows,
    cashOutItemsByLedgerId: cashOut.itemsByLedgerId,
  };
}

export default function DashboardPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, token } = useAuth();
  const { isSidebarOpen, setIsSidebarOpen, toggleSidebar } = useSidebar();
  const { data: incomeTransactions = [], refetch: refetchIncome } = useTransactions("MONEY_RECEIVED");
  const { data: expenseTransactions = [], refetch: refetchExpenses, isLoading: isLoadingExpenseTransactions } = useTransactions("MONEY_PAID");
  const { data: transferTransactions = [], refetch: refetchTransfers } = useTransactions("JOURNAL");
  const { data: ledgers = [], refetch: refetchLedgers } = useLedgers();
  const { data: ledgerGroups = [] } = useLedgerGroups();
  const { data: parentLedgerGroups = [] } = useParentLedgerGroups();
  const { data: ledgerItems = [] } = useLedgerItems();
  const { data: upcomingExpenses = [] } = useUpcomingExpenses();
  const {
    inputValue: recentCountInput,
    setInputValue: setRecentCountInput,
    appliedCount: recentCount,
    apply: applyRecentCount,
  } = useRecentTransactionsCount(10);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [periodType, setPeriodType] = useState<PeriodType>("month");
  const [selectedMonthDate, setSelectedMonthDate] = useState<Date>(new Date());
  const [customStartDate, setCustomStartDate] = useState<Date | null>(null);
  const [customEndDate, setCustomEndDate] = useState<Date | null>(null);
  const [expandedExpenseLedgerIds, setExpandedExpenseLedgerIds] = useState<Record<number, boolean>>({});
  const [expandedCashInLedgerIds, setExpandedCashInLedgerIds] = useState<Record<number, boolean>>({});
  const [expandedCashOutLedgerIds, setExpandedCashOutLedgerIds] = useState<Record<number, boolean>>({});
  const [showCurrentMonthBreakdown, setShowCurrentMonthBreakdown] = useState(false);
  const [cashInSearchInput, setCashInSearchInput] = useState("");
  const [cashInDebouncedSearch, setCashInDebouncedSearch] = useState("");
  const [cashOutSearchInput, setCashOutSearchInput] = useState("");
  const [cashOutDebouncedSearch, setCashOutDebouncedSearch] = useState("");
  const [breakdownViewMode, setBreakdownViewMode] = useState<CashBreakdownViewMode>("ledgers");
  const [breakdownDraftPeriodType, setBreakdownDraftPeriodType] = useState<PeriodType>("month");
  const [breakdownDraftMonth, setBreakdownDraftMonth] = useState<Date>(new Date());
  const [breakdownDraftCustomStart, setBreakdownDraftCustomStart] = useState<Date | null>(null);
  const [breakdownDraftCustomEnd, setBreakdownDraftCustomEnd] = useState<Date | null>(null);
  const [breakdownCompareEnabled, setBreakdownCompareEnabled] = useState(false);
  const [breakdownCompareMonthsInput, setBreakdownCompareMonthsInput] = useState("3");
  const [breakdownFetchedTx, setBreakdownFetchedTx] = useState<{
    income: TransactionWithItems[];
    expense: TransactionWithItems[];
    transfer: TransactionWithItems[];
  } | null>(null);
  const [breakdownResult, setBreakdownResult] = useState<
    | { mode: "single" }
    | { mode: "compare"; buckets: { start: Date; end: Date; label: string }[] }
  >({ mode: "single" });
  const [isLoadingBreakdown, setIsLoadingBreakdown] = useState(false);
  const [breakdownError, setBreakdownError] = useState<string | null>(null);
  const cashInSearchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cashOutSearchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const compareHeaderScrollRef = useRef<HTMLDivElement | null>(null);
  const compareBodyScrollRef = useRef<HTMLDivElement | null>(null);
  const compareScrollSyncingRef = useRef(false);

  const handleCompareHeaderScroll = () => {
    if (compareScrollSyncingRef.current) return;
    if (!compareHeaderScrollRef.current || !compareBodyScrollRef.current) return;
    compareScrollSyncingRef.current = true;
    compareBodyScrollRef.current.scrollLeft = compareHeaderScrollRef.current.scrollLeft;
    compareScrollSyncingRef.current = false;
  };
  const handleCompareBodyScroll = () => {
    if (compareScrollSyncingRef.current) return;
    if (!compareHeaderScrollRef.current || !compareBodyScrollRef.current) return;
    compareScrollSyncingRef.current = true;
    compareHeaderScrollRef.current.scrollLeft = compareBodyScrollRef.current.scrollLeft;
    compareScrollSyncingRef.current = false;
  };

  const handleCashInSearchChange = (value: string) => {
    setCashInSearchInput(value);
    if (cashInSearchDebounceRef.current) clearTimeout(cashInSearchDebounceRef.current);
    cashInSearchDebounceRef.current = setTimeout(() => {
      setCashInDebouncedSearch(value);
      cashInSearchDebounceRef.current = null;
    }, SEARCH_DEBOUNCE_MS);
  };
  const handleCashOutSearchChange = (value: string) => {
    setCashOutSearchInput(value);
    if (cashOutSearchDebounceRef.current) clearTimeout(cashOutSearchDebounceRef.current);
    cashOutSearchDebounceRef.current = setTimeout(() => {
      setCashOutDebouncedSearch(value);
      cashOutSearchDebounceRef.current = null;
    }, SEARCH_DEBOUNCE_MS);
  };

  useEffect(() => {
    return () => {
      if (cashInSearchDebounceRef.current) clearTimeout(cashInSearchDebounceRef.current);
      if (cashOutSearchDebounceRef.current) clearTimeout(cashOutSearchDebounceRef.current);
    };
  }, []);

  const toggleExpenseLedger = (ledgerId: number) =>
    setExpandedExpenseLedgerIds((prev) => ({ ...prev, [ledgerId]: !prev[ledgerId] }));
  const toggleCashInLedger = (ledgerId: number) =>
    setExpandedCashInLedgerIds((prev) => ({ ...prev, [ledgerId]: !prev[ledgerId] }));
  const toggleCashOutLedger = (ledgerId: number) =>
    setExpandedCashOutLedgerIds((prev) => ({ ...prev, [ledgerId]: !prev[ledgerId] }));

  // Initialize custom dates when switching to custom mode
  useEffect(() => {
    if (periodType === "custom" && !customStartDate && !customEndDate) {
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      setCustomStartDate(start);
      setCustomEndDate(end);
    }
  }, [periodType, customStartDate, customEndDate]);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push("/login");
    }
  }, [isAuthenticated, isLoading, router]);

  // Don't show loading screen if we're just checking auth - only show if actually loading
  if (!isAuthenticated && !isLoading) {
    return null; // Will redirect, don't render anything
  }

  // Calculate date range based on period type
  const getDateRange = () => {
    if (periodType === "month") {
      const start = new Date(selectedMonthDate.getFullYear(), selectedMonthDate.getMonth(), 1);
      const end = new Date(selectedMonthDate.getFullYear(), selectedMonthDate.getMonth() + 1, 0, 23, 59, 59, 999);
      return { start, end };
    } else {
      // Custom date range
      if (!customStartDate || !customEndDate) {
        // Default to current month if custom dates not set
        const now = new Date();
        const start = new Date(now.getFullYear(), now.getMonth(), 1);
        const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
        return { start, end };
      }
      const start = new Date(customStartDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(customEndDate);
      end.setHours(23, 59, 59, 999);
      return { start, end };
    }
  };

  const { start: startDate, end: endDate } = getDateRange();

  // Filter transactions by date range
  const filteredIncomeTransactions = useMemo(() => {
    return incomeTransactions.filter((transaction) => {
      const transactionDate = new Date(transaction.transaction_date);
      return transactionDate >= startDate && transactionDate <= endDate;
    });
  }, [incomeTransactions, startDate, endDate]);

  const filteredExpenseTransactions = useMemo(() => {
    return expenseTransactions.filter((transaction) => {
      const transactionDate = new Date(transaction.transaction_date);
      return transactionDate >= startDate && transactionDate <= endDate;
    });
  }, [expenseTransactions, startDate, endDate]);

  const filteredTransferTransactions = useMemo(() => {
    return transferTransactions.filter((transaction) => {
      const transactionDate = new Date(transaction.transaction_date);
      return transactionDate >= startDate && transactionDate <= endDate;
    });
  }, [transferTransactions, startDate, endDate]);

  // Bank/cash account ledgers - used to tell a real external outflow (an
  // expense, or a transfer to something outside the user's own cash/bank
  // accounts) from a transfer between two of the user's own cash/bank
  // ledgers, which nets to zero and isn't a real outflow.
  const bankCashLedgerIds = useMemo(() => {
    const bankCashGroups = ledgerGroups.filter(
      (group) =>
        group.category === "bank_accounts" || group.category === "cash_accounts"
    );
    return new Set(
      ledgers
        .filter((ledger) =>
          bankCashGroups.some((group) => group.id === ledger.ledger_group_id)
        )
        .map((ledger) => ledger.id)
    );
  }, [ledgers, ledgerGroups]);
  const nonBankCashLedgerIds = useMemo(
    () => new Set(ledgers.filter((l) => !bankCashLedgerIds.has(l.id)).map((l) => l.id)),
    [ledgers, bankCashLedgerIds]
  );

  // Cash Out: any cash that actually left an account in the period, not just
  // MONEY_PAID expenses - also includes JOURNAL transfers that credit a
  // cash/bank ledger (e.g. a loan payment, moving money into an investment).
  const cashOutTransactions = useMemo(
    () =>
      [...filteredExpenseTransactions, ...filteredTransferTransactions].filter((t) =>
        (t.items ?? []).some(
          (item) => item.entry_type === "CREDIT" && bankCashLedgerIds.has(item.ledger_id)
        )
      ),
    [filteredExpenseTransactions, filteredTransferTransactions, bankCashLedgerIds]
  );
  const { rows: currentMonthCashOutRows } = useMemo(
    () => buildLedgerBreakdown(cashOutTransactions, nonBankCashLedgerIds, ledgers, ledgerItems),
    [cashOutTransactions, nonBankCashLedgerIds, ledgers, ledgerItems]
  );

  // Calculate totals - ensure values are numbers
  // Cash In: MONEY_RECEIVED transactions
  const totalCashIn = filteredIncomeTransactions.reduce(
    (sum, transaction) => {
      const amount = typeof transaction.total_amount === 'string'
        ? parseFloat(transaction.total_amount)
        : Number(transaction.total_amount) || 0;
      return sum + amount;
    },
    0
  );

  // Cash Out: kept equal to the breakdown's own total (see cashOutTransactions
  // above) rather than a separate MONEY_PAID-only sum, so the summary card
  // and the breakdown drawer never disagree.
  const totalCashOut = currentMonthCashOutRows.reduce((sum, row) => sum + row.value, 0);

  // Transfers: JOURNAL transactions (separate, not counted in cash in/out)
  const totalTransfers = filteredTransferTransactions.reduce(
    (sum, transaction) => {
      const amount = typeof transaction.total_amount === 'string' 
        ? parseFloat(transaction.total_amount) 
        : Number(transaction.total_amount) || 0;
      return sum + amount;
    },
    0
  );
  
  // Net Cash: Cash In - Cash Out (transfers are separate)
  const netCash = totalCashIn - totalCashOut;

  // Calculate total upcoming expenses
  const totalUpcomingExpenses = upcomingExpenses.reduce(
    (sum, expense) => {
      const amount = typeof expense.amount === 'string' ? parseFloat(expense.amount) : Number(expense.amount) || 0;
      return sum + amount;
    },
    0
  );

  // Get all transactions (with items) to calculate cash/bank balances, and to
  // feed the Recent Transactions section below (same feed, since it's already
  // all transaction types sorted most-recent-first).
  // The list endpoint now returns items eagerly, so no per-transaction fetch is needed.
  const {
    data: allTransactionsWithItems = [],
    isLoading: isLoadingAllTransactions,
  } = useTransactions(undefined, Math.max(100, recentCount));
  const recentTransactions = useMemo(
    () => allTransactionsWithItems.slice(0, recentCount),
    [allTransactionsWithItems, recentCount]
  );

  // Calculate cash/bank account balances
  const actualCashBankTotal = useMemo(() => {
    // Calculate balances for cash/bank accounts (debit - credit for assets)
    const ledgerBalances = new Map<number, number>();

    if (allTransactionsWithItems.length > 0) {
      allTransactionsWithItems.forEach((transaction) => {
        (transaction.items ?? []).forEach((item) => {
          if (bankCashLedgerIds.has(item.ledger_id)) {
            const amount =
              typeof item.amount === "string"
                ? parseFloat(item.amount)
                : Number(item.amount) || 0;

            const existing = ledgerBalances.get(item.ledger_id) || 0;
            // For assets: DEBIT increases balance, CREDIT decreases balance
            if (item.entry_type === "DEBIT") {
              ledgerBalances.set(item.ledger_id, existing + amount);
            } else if (item.entry_type === "CREDIT") {
              ledgerBalances.set(item.ledger_id, existing - amount);
            }
          }
        });
      });
    }

    // Sum all positive balances (negative balances are overdrafts/liabilities)
    return Array.from(ledgerBalances.values())
      .filter((balance) => balance > 0)
      .reduce((sum, balance) => sum + balance, 0);
  }, [allTransactionsWithItems, bankCashLedgerIds]);

  // Expected Net = Actual Cash/Bank - Upcoming Expenses
  const expectedNet = actualCashBankTotal - totalUpcomingExpenses;

  // Fetch transaction details for filtered expense transactions to get items
  // filteredExpenseTransactions already carries items (list endpoint eager-loads them).
  const expenseTransactionsWithItems = filteredExpenseTransactions;
  const isLoadingTransactions = isLoadingExpenseTransactions;

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        refetchIncome(),
        refetchExpenses(),
        refetchTransfers(),
        refetchLedgers(),
      ]);
    } catch (error) {
      console.error("Error refreshing data:", error);
    } finally {
      setIsRefreshing(false);
    }
  };

  // Expense ledgers only (under the Expenditure parent group), excluding bank
  // charge ledgers - same filter the Expenses page uses.
  const expenditureParentGroup = parentLedgerGroups.find(
    (parent) => parent.name.toLowerCase() === "expenditure"
  );
  const expenseGroups = expenditureParentGroup
    ? ledgerGroups.filter(
        (group) => group.parent_ledger_group_id === expenditureParentGroup.id
      )
    : ledgerGroups.filter((group) => group.category === "expenses");
  const expenseLedgerIds = new Set(
    ledgers
      .filter((ledger) =>
        expenseGroups.some((group) => group.id === ledger.ledger_group_id)
      )
      .map((ledger) => ledger.id)
  );

  // Group expenses by ledger - a ledger IS the spending category, so this
  // replaces the old spending-type breakdown without needing that field.
  const { rows: expensesByLedger, itemsByLedgerId: expenseItemsByLedgerId } = useMemo(
    () => buildLedgerBreakdown(expenseTransactionsWithItems, expenseLedgerIds, ledgers, ledgerItems),
    [expenseTransactionsWithItems, expenseLedgerIds, ledgers, ledgerItems]
  );

  // Income ledgers, for the Current Month Cash In breakdown.
  const incomeLedgerIds = useMemo(
    () =>
      new Set(
        ledgers
          .filter((ledger) => {
            const group = ledgerGroups.find((g) => g.id === ledger.ledger_group_id);
            return group?.category === "incomes";
          })
          .map((ledger) => ledger.id)
      ),
    [ledgers, ledgerGroups]
  );

  // Breakdown drawer: its own period/view-mode/comparatives state, decoupled
  // from the dashboard's shared filter - seeded from it when the drawer
  // opens, but changes inside the drawer only take effect when Refresh is
  // clicked, and never write back to the dashboard's own filter.
  useEffect(() => {
    if (showCurrentMonthBreakdown) {
      setBreakdownDraftPeriodType(periodType);
      setBreakdownDraftMonth(selectedMonthDate);
      setBreakdownDraftCustomStart(customStartDate);
      setBreakdownDraftCustomEnd(customEndDate);
      setBreakdownCompareEnabled(false);
      setBreakdownCompareMonthsInput("3");
      setBreakdownFetchedTx({
        income: filteredIncomeTransactions,
        expense: filteredExpenseTransactions,
        transfer: filteredTransferTransactions,
      });
      setBreakdownResult({ mode: "single" });
      setBreakdownError(null);
    }
    // Only re-seed on the open transition, not on every render while open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showCurrentMonthBreakdown]);

  const handleBreakdownRefresh = async () => {
    if (!token) return;
    setIsLoadingBreakdown(true);
    setBreakdownError(null);
    try {
      if (!breakdownCompareEnabled) {
        const { start, end } =
          breakdownDraftPeriodType === "month"
            ? monthRange(breakdownDraftMonth)
            : {
                start: breakdownDraftCustomStart
                  ? new Date(new Date(breakdownDraftCustomStart).setHours(0, 0, 0, 0))
                  : monthRange(new Date()).start,
                end: breakdownDraftCustomEnd
                  ? new Date(new Date(breakdownDraftCustomEnd).setHours(23, 59, 59, 999))
                  : monthRange(new Date()).end,
              };

        const [income, expense, transfer] = await Promise.all([
          getTransactions(token, "MONEY_RECEIVED", 1000, 0, undefined, start, end),
          getTransactions(token, "MONEY_PAID", 1000, 0, undefined, start, end),
          getTransactions(token, "JOURNAL", 1000, 0, undefined, start, end),
        ]);

        setBreakdownFetchedTx({ income, expense, transfer });
        setBreakdownResult({ mode: "single" });
      } else {
        const months = Math.min(24, Math.max(1, parseInt(breakdownCompareMonthsInput, 10) || 3));
        const buckets = buildCompareBuckets(breakdownDraftMonth, months);
        const rangeStart = buckets[0].start;
        const rangeEnd = buckets[buckets.length - 1].end;

        const [income, expense, transfer] = await Promise.all([
          getTransactions(token, "MONEY_RECEIVED", 2000, 0, undefined, rangeStart, rangeEnd),
          getTransactions(token, "MONEY_PAID", 2000, 0, undefined, rangeStart, rangeEnd),
          getTransactions(token, "JOURNAL", 2000, 0, undefined, rangeStart, rangeEnd),
        ]);

        setBreakdownFetchedTx({ income, expense, transfer });
        setBreakdownResult({ mode: "compare", buckets });
      }
    } catch (error) {
      console.error("Error refreshing breakdown:", error);
      setBreakdownError("Failed to load breakdown data.");
    } finally {
      setIsLoadingBreakdown(false);
    }
  };

  const breakdownDisplayData = useMemo(() => {
    if (!breakdownFetchedTx) return null;

    if (breakdownResult.mode === "single") {
      return {
        mode: "single" as const,
        breakdown: computeCashBreakdown({
          incomeTxns: breakdownFetchedTx.income,
          expenseTxns: breakdownFetchedTx.expense,
          transferTxns: breakdownFetchedTx.transfer,
          ledgers,
          ledgerItems,
          incomeLedgerIds,
          bankCashLedgerIds,
          nonBankCashLedgerIds,
          viewMode: breakdownViewMode,
        }),
      };
    }

    const perBucket = breakdownResult.buckets.map((bucket) => {
      const inBucket = <T extends { transaction_date: string }>(txns: T[]) =>
        txns.filter((t) => {
          const d = new Date(t.transaction_date);
          return d >= bucket.start && d <= bucket.end;
        });

      const breakdown = computeCashBreakdown({
        incomeTxns: inBucket(breakdownFetchedTx.income),
        expenseTxns: inBucket(breakdownFetchedTx.expense),
        transferTxns: inBucket(breakdownFetchedTx.transfer),
        ledgers,
        ledgerItems,
        incomeLedgerIds,
        bankCashLedgerIds,
        nonBankCashLedgerIds,
        viewMode: breakdownViewMode,
      });

      return {
        label: bucket.label,
        cashIn: toComparativeRows(breakdown.cashInRows, breakdownViewMode),
        cashOut: toComparativeRows(breakdown.cashOutRows, breakdownViewMode),
      };
    });

    return {
      mode: "compare" as const,
      cashInColumns: perBucket.map((b) => ({ label: b.label, rows: b.cashIn })),
      cashOutColumns: perBucket.map((b) => ({ label: b.label, rows: b.cashOut })),
    };
  }, [
    breakdownFetchedTx,
    breakdownResult,
    breakdownViewMode,
    ledgers,
    ledgerItems,
    incomeLedgerIds,
    bankCashLedgerIds,
    nonBankCashLedgerIds,
  ]);

  const singleBreakdown = breakdownDisplayData?.mode === "single" ? breakdownDisplayData.breakdown : null;
  const cashInQuery = cashInDebouncedSearch.trim().toLowerCase();
  const cashOutQuery = cashOutDebouncedSearch.trim().toLowerCase();

  const filteredSingleCashInRows = singleBreakdown
    ? cashInQuery
      ? singleBreakdown.cashInRows.filter((r) => r.name.toLowerCase().includes(cashInQuery))
      : singleBreakdown.cashInRows
    : [];
  const filteredSingleCashOutRows = singleBreakdown
    ? cashOutQuery
      ? singleBreakdown.cashOutRows.filter((r) => r.name.toLowerCase().includes(cashOutQuery))
      : singleBreakdown.cashOutRows
    : [];

  const compareCashInColumns: ComparativeColumn[] =
    breakdownDisplayData?.mode === "compare"
      ? breakdownDisplayData.cashInColumns.map((col) => ({
          ...col,
          rows: cashInQuery ? col.rows.filter((r) => r.name.toLowerCase().includes(cashInQuery)) : col.rows,
        }))
      : [];
  const compareCashOutColumns: ComparativeColumn[] =
    breakdownDisplayData?.mode === "compare"
      ? breakdownDisplayData.cashOutColumns.map((col) => ({
          ...col,
          rows: cashOutQuery ? col.rows.filter((r) => r.name.toLowerCase().includes(cashOutQuery)) : col.rows,
        }))
      : [];

  return (
    <div className="flex min-h-screen flex-col bg-zinc-50 dark:bg-zinc-950" suppressHydrationWarning>
      <Header
        onMenuClick={toggleSidebar}
        isSidebarOpen={isSidebarOpen}
      />
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        isLoggedIn={isAuthenticated}
      />
      <main
        className={`flex-1 transition-all duration-300 ${
          isSidebarOpen && isAuthenticated ? "lg:ml-60" : "lg:ml-0"
        }`}
      >
        <div className="container mx-auto px-4 pb-8 pt-2 md:px-6 md:pb-12 md:pt-3">
          {/* Financial Overview */}
          <div className="mb-8 rounded-xl border border-zinc-200 bg-white p-4 sm:p-6 md:p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-6">
              <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
              Your Financial Overview
            </h2>
              
              {/* Period Filter */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPeriodType("month")}
                    className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                      periodType === "month"
                        ? "bg-blue-600 text-white dark:bg-blue-500"
                        : "border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                    }`}
                  >
                    Month
                  </button>
                  <button
                    onClick={() => setPeriodType("custom")}
                    className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                      periodType === "custom"
                        ? "bg-blue-600 text-white dark:bg-blue-500"
                        : "border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                    }`}
                  >
                    Custom
                  </button>
                </div>

                {periodType === "month" ? (
                  <DatePicker
                    selected={selectedMonthDate}
                    onChange={(date: Date | null) => {
                      if (date) setSelectedMonthDate(date);
                    }}
                    dateFormat="MMMM yyyy"
                    showMonthYearPicker
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 sm:w-48"
                    popperPlacement="bottom-start"
                  />
                ) : (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <DatePicker
                      selected={customStartDate}
                      onChange={(date: Date | null) => setCustomStartDate(date)}
                      selectsStart
                      startDate={customStartDate}
                      endDate={customEndDate}
                      dateFormat="dd/MM/yyyy"
                      placeholderText="Start Date"
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 sm:w-40"
                      popperPlacement="bottom-start"
                    />
                    <span className="text-center text-zinc-600 dark:text-zinc-400 sm:text-left">to</span>
                    <DatePicker
                      selected={customEndDate}
                      onChange={(date: Date | null) => setCustomEndDate(date)}
                      selectsEnd
                      startDate={customStartDate}
                      endDate={customEndDate}
                      minDate={customStartDate || undefined}
                      dateFormat="dd/MM/yyyy"
                      placeholderText="End Date"
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 sm:w-40"
                      popperPlacement="bottom-start"
                    />
                  </div>
                )}

                <button
                  onClick={handleRefresh}
                  disabled={isRefreshing}
                  className="flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                  title="Refresh data"
                >
                  <svg
                    className={`h-5 w-5 ${isRefreshing ? "animate-spin" : ""}`}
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
                  <span>{isRefreshing ? "Refreshing..." : "Refresh"}</span>
                </button>
              </div>
              </div>
              {/* Period Display */}
              <div className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                {periodType === "month" ? (
                  <span>
                    {selectedMonthDate.toLocaleDateString("en-GB", {
                      month: "long",
                      year: "numeric",
                    })}
                  </span>
                ) : customStartDate && customEndDate ? (
                  <span>
                    {customStartDate.toLocaleDateString("en-GB", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                    })}{" "}
                    to{" "}
                    {customEndDate.toLocaleDateString("en-GB", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                    })}
                  </span>
                ) : (
                  <span>Select date range</span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-4">
              {/* Current Month Card */}
              <div className="flex-1 min-w-[280px] rounded-lg border-2 border-blue-300 bg-blue-50 p-3 dark:border-blue-700 dark:bg-blue-900/20">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="text-sm font-semibold text-blue-700 dark:text-blue-300">
                      Current Month
                    </div>
                    <span className="text-xs rounded-full bg-blue-200 px-2 py-0.5 text-blue-800 dark:bg-blue-800 dark:text-blue-200">
                      Active
                    </span>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-600 dark:text-zinc-400">Cash In:</span>
                    <span className="text-sm font-bold text-green-600 dark:text-green-400">
                      +{totalCashIn.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                        useGrouping: true,
                      })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-600 dark:text-zinc-400">Cash Out:</span>
                    <span className="text-sm font-bold text-red-600 dark:text-red-400">
                      -{totalCashOut.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                        useGrouping: true,
                      })}
                    </span>
                  </div>
                  <div className="border-t border-blue-300 pt-2 dark:border-blue-600">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">Net:</span>
                      <span
                        className={`text-base font-bold ${
                          netCash >= 0
                            ? "text-green-600 dark:text-green-400"
                            : "text-red-600 dark:text-red-400"
                        }`}
                      >
                        {netCash >= 0 ? "+" : ""}{netCash.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                          useGrouping: true,
                        })}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCurrentMonthBreakdown(true)}
                    className="w-full rounded-md border border-blue-300 bg-white py-1.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-50 dark:border-blue-700 dark:bg-blue-900/40 dark:text-blue-300 dark:hover:bg-blue-900/60"
                  >
                    View breakdown
                  </button>
                </div>
              </div>

              {/* Next Month Card */}
              <div className="flex-1 min-w-[280px] rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-700 dark:bg-zinc-800/50">
                <div className="mb-2 flex items-center justify-between">
                  <div className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                    Next Month
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-600 dark:text-zinc-400">Current Cash:</span>
                    <span className="text-sm font-bold text-blue-600 dark:text-blue-400">
                      {actualCashBankTotal.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                        useGrouping: true,
                      })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-600 dark:text-zinc-400">Upcoming Expenses:</span>
                    <span className="text-sm font-bold text-orange-600 dark:text-orange-400">
                      -{Number(totalUpcomingExpenses).toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                        useGrouping: true,
                      })}
                    </span>
                  </div>
                  <div className="mb-2 flex justify-center">
                    <UpcomingExpensesButton />
                  </div>
                  <div className="border-t border-zinc-300 pt-2 dark:border-zinc-600">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Expected Net:</span>
                      <span
                        className={`text-base font-bold ${
                          expectedNet >= 0
                            ? "text-green-600 dark:text-green-400"
                            : "text-red-600 dark:text-red-400"
                        }`}
                      >
                        {expectedNet >= 0 ? "+" : ""}{expectedNet.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                          useGrouping: true,
                        })}
                      </span>
                    </div>
                    <div className="mt-1 text-right text-xs text-zinc-500 dark:text-zinc-400">
                      {expectedNet >= 0 ? "✓ Can cover expenses" : "⚠ Insufficient funds"}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>


          {/* Expenses by Ledger */}
          <div className="mb-8 rounded-xl border border-zinc-200 bg-white p-4 sm:p-6 md:p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="mb-3 text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
              Expenses by Ledger
            </h2>
            {isLoadingTransactions ? (
              <div className="py-12 text-center">
                <p className="text-zinc-600 dark:text-zinc-400">Loading spending breakdown...</p>
              </div>
            ) : expensesByLedger.length > 0 ? (
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">Total</p>
                  <p className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                    {formatAmount(
                      expensesByLedger.reduce((sum, item) => sum + item.value, 0)
                    )}
                  </p>
                </div>
                <LedgerBreakdownList
                  rows={expensesByLedger}
                  itemsByLedgerId={expenseItemsByLedgerId}
                  expandedIds={expandedExpenseLedgerIds}
                  onToggle={toggleExpenseLedger}
                  formatValue={formatAmount}
                />
              </div>
            ) : (
              <div className="py-12 text-center">
                <p className="text-zinc-600 dark:text-zinc-400">
                  {filteredExpenseTransactions.length === 0
                    ? "No expense transactions yet. Start recording expenses to see spending breakdown."
                    : expenseLedgerIds.size === 0
                    ? "No expense ledgers found. Create expense ledgers in the Accounts page."
                    : "No expenses found in the selected transactions."}
                </p>
              </div>
            )}
          </div>

          {/* Recent Transactions (all types) */}
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
              Recent Transactions
            </h2>
            <RecentTransactionsControls
              inputValue={recentCountInput}
              onInputChange={setRecentCountInput}
              onRefresh={applyRecentCount}
            />
          </div>
          <RecentTransactionsSection
            transactions={recentTransactions}
            ledgers={ledgers}
            ledgerItems={ledgerItems}
            formatValue={formatAmount}
            isLoading={isLoadingAllTransactions}
          />
        </div>
      </main>

      <RightDrawer
        open={showCurrentMonthBreakdown}
        onClose={() => setShowCurrentMonthBreakdown(false)}
        title="Current Month Breakdown"
        width="6xl"
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 md:flex-nowrap md:justify-between">
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setBreakdownDraftPeriodType("month")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    breakdownDraftPeriodType === "month"
                      ? "bg-blue-600 text-white dark:bg-blue-500"
                      : "border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                  }`}
                >
                  Month
                </button>
                <button
                  onClick={() => setBreakdownDraftPeriodType("custom")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    breakdownDraftPeriodType === "custom"
                      ? "bg-blue-600 text-white dark:bg-blue-500"
                      : "border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                  }`}
                >
                  Custom
                </button>
              </div>

              {breakdownDraftPeriodType === "month" ? (
                <DatePicker
                  selected={breakdownDraftMonth}
                  onChange={(date: Date | null) => {
                    if (date) setBreakdownDraftMonth(date);
                  }}
                  dateFormat="MMMM yyyy"
                  showMonthYearPicker
                  className="w-36 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  popperPlacement="bottom-end"
                />
              ) : (
                <div className="flex items-center gap-1.5">
                  <DatePicker
                    selected={breakdownDraftCustomStart}
                    onChange={(date: Date | null) => setBreakdownDraftCustomStart(date)}
                    selectsStart
                    startDate={breakdownDraftCustomStart}
                    endDate={breakdownDraftCustomEnd}
                    dateFormat="dd/MM/yyyy"
                    placeholderText="Start"
                    className="w-24 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                    popperPlacement="bottom-end"
                  />
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">to</span>
                  <DatePicker
                    selected={breakdownDraftCustomEnd}
                    onChange={(date: Date | null) => setBreakdownDraftCustomEnd(date)}
                    selectsEnd
                    startDate={breakdownDraftCustomStart}
                    endDate={breakdownDraftCustomEnd}
                    minDate={breakdownDraftCustomStart || undefined}
                    dateFormat="dd/MM/yyyy"
                    placeholderText="End"
                    className="w-24 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                    popperPlacement="bottom-end"
                  />
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setBreakdownViewMode("ledgers")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    breakdownViewMode === "ledgers"
                      ? "bg-blue-600 text-white dark:bg-blue-500"
                      : "border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                  }`}
                >
                  Ledgers
                </button>
                <button
                  onClick={() => setBreakdownViewMode("items")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    breakdownViewMode === "items"
                      ? "bg-blue-600 text-white dark:bg-blue-500"
                      : "border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                  }`}
                >
                  Items
                </button>
              </div>

              <button
                onClick={() => setBreakdownCompareEnabled((prev) => !prev)}
                disabled={breakdownDraftPeriodType === "custom"}
                title={
                  breakdownDraftPeriodType === "custom"
                    ? "Comparatives only apply to Month mode"
                    : undefined
                }
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  breakdownCompareEnabled
                    ? "bg-blue-600 text-white dark:bg-blue-500"
                    : "border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                }`}
              >
                Show Comparatives
              </button>

              {breakdownCompareEnabled && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={breakdownCompareMonthsInput}
                    onChange={(e) => setBreakdownCompareMonthsInput(e.target.value)}
                    className="w-16 rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  />
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">months</span>
                </div>
              )}

              <button
                onClick={handleBreakdownRefresh}
                disabled={isLoadingBreakdown}
                className="flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                title="Fetch updated details for the selected period"
              >
                <svg
                  className={`h-3.5 w-3.5 ${isLoadingBreakdown ? "animate-spin" : ""}`}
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
                <span>{isLoadingBreakdown ? "Refreshing..." : "Refresh"}</span>
              </button>
          </div>
        }
        subHeader={
          breakdownCompareEnabled && breakdownDisplayData?.mode === "compare" ? (
            <div className="flex flex-col gap-2">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="search"
                  value={cashInSearchInput}
                  onChange={(e) => handleCashInSearchChange(e.target.value)}
                  placeholder="Search cash in..."
                  className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 sm:flex-1"
                />
                <input
                  type="search"
                  value={cashOutSearchInput}
                  onChange={(e) => handleCashOutSearchChange(e.target.value)}
                  placeholder="Search cash out..."
                  className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 sm:flex-1"
                />
              </div>
              <ComparativeHeaderRow
                monthLabels={compareCashInColumns.map((c) => c.label)}
                scrollRef={compareHeaderScrollRef}
                onScroll={handleCompareHeaderScroll}
              />
            </div>
          ) : null
        }
      >
        {breakdownError && (
          <p className="mb-4 text-sm text-red-600 dark:text-red-400">{breakdownError}</p>
        )}

        {breakdownCompareEnabled && breakdownDisplayData?.mode !== "compare" ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Click Refresh to load comparatives.
          </p>
        ) : breakdownDisplayData?.mode === "compare" ? (
          <ComparativeBreakdownTable
            sections={[
              {
                title: "Cash In",
                titleClassName: "text-green-700 dark:text-green-400",
                columns: compareCashInColumns,
              },
              {
                title: "Cash Out",
                titleClassName: "text-red-700 dark:text-red-400",
                columns: compareCashOutColumns,
              },
            ]}
            formatValue={formatAmount}
            scrollRef={compareBodyScrollRef}
            onScroll={handleCompareBodyScroll}
          />
        ) : (
          <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2">
            <h3 className="whitespace-nowrap text-sm font-semibold text-green-700 dark:text-green-400">
              Cash In: {formatAmount(singleBreakdown?.cashInRows.reduce((sum, r) => sum + r.value, 0) ?? 0)}
            </h3>
            <input
              type="search"
              value={cashInSearchInput}
              onChange={(e) => handleCashInSearchChange(e.target.value)}
              placeholder="Search cash in..."
              className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />

            <div className="col-span-2">
              {filteredSingleCashInRows.length > 0 ? (
                singleBreakdown?.viewMode === "items" ? (
                  <FlatBreakdownList rows={filteredSingleCashInRows as ItemBreakdownRow[]} formatValue={formatAmount} />
                ) : (
                  <LedgerBreakdownList
                    rows={filteredSingleCashInRows as LedgerBreakdownRow[]}
                    itemsByLedgerId={singleBreakdown?.cashInItemsByLedgerId ?? new Map()}
                    expandedIds={expandedCashInLedgerIds}
                    onToggle={toggleCashInLedger}
                    formatValue={formatAmount}
                  />
                )
              ) : (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  {cashInDebouncedSearch ? "No matching cash in entries." : "No income recorded this period."}
                </p>
              )}
            </div>

            <h3 className="mt-4 whitespace-nowrap text-sm font-semibold text-red-700 dark:text-red-400">
              Cash Out: {formatAmount(singleBreakdown?.cashOutRows.reduce((sum, r) => sum + r.value, 0) ?? 0)}
            </h3>
            <input
              type="search"
              value={cashOutSearchInput}
              onChange={(e) => handleCashOutSearchChange(e.target.value)}
              placeholder="Search cash out..."
              className="mt-4 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />

            <div className="col-span-2">
              {filteredSingleCashOutRows.length > 0 ? (
                singleBreakdown?.viewMode === "items" ? (
                  <FlatBreakdownList rows={filteredSingleCashOutRows as ItemBreakdownRow[]} formatValue={formatAmount} />
                ) : (
                  <LedgerBreakdownList
                    rows={filteredSingleCashOutRows as LedgerBreakdownRow[]}
                    itemsByLedgerId={singleBreakdown?.cashOutItemsByLedgerId ?? new Map()}
                    expandedIds={expandedCashOutLedgerIds}
                    onToggle={toggleCashOutLedger}
                    formatValue={formatAmount}
                  />
                )
              ) : (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  {cashOutDebouncedSearch ? "No matching cash out entries." : "No expenses recorded this period."}
                </p>
              )}
            </div>
          </div>
        )}
      </RightDrawer>
    </div>
  );
}


