import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  IndianRupee,
  Plus,
  Receipt,
  ShieldAlert,
  SlidersHorizontal,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useBusinessData } from '../context/BusinessDataContext';
import {
  daysAgoIso,
  endOfPrevMonthIso,
  formatCompactINR,
  formatINR,
  startOfMonthIso,
  todayIso,
} from '../lib/formatters';
import {
  ensureMonthlyBudgetAlert,
  updateMonthlyBudget,
} from '../services/firestoreService';
import { CATEGORY_LABELS, NavSection, PAYMENT_METHOD_LABELS } from '../types';

type DatePreset = 'today' | '7d' | 'month' | 'all' | 'custom';

const DONUT_COLORS = ['#101B2B', '#10B981', '#0EA5E9', '#F59E0B', '#6366F1', '#64748B'];

export const DashboardView: React.FC<{ onNavigate: (s: NavSection) => void }> = ({
  onNavigate,
}) => {
  const { firebaseUser, selectedBusiness } = useAuth();
  const { loading, transactions, customers, products, notifications } = useBusinessData();
  const [preset, setPreset] = useState<DatePreset>('month');
  const [customStart, setCustomStart] = useState(daysAgoIso(30));
  const [customEnd, setCustomEnd] = useState(todayIso());

  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [budgetLimitInput, setBudgetLimitInput] = useState('');
  const [budgetAlertPctInput, setBudgetAlertPctInput] = useState('80');
  const [budgetSaving, setBudgetSaving] = useState(false);
  const [budgetError, setBudgetError] = useState<string | null>(null);
  const syncedAlertKeyRef = useRef<string | null>(null);

  const dateRange = useMemo(() => {
    const today = todayIso();
    if (preset === 'today') return { start: today, end: today };
    if (preset === '7d') return { start: daysAgoIso(6), end: today };
    if (preset === 'month') return { start: startOfMonthIso(0), end: today };
    if (preset === 'custom') return { start: customStart, end: customEnd };
    return { start: '1970-01-01', end: '2999-12-31' };
  }, [preset, customStart, customEnd]);

  const filteredTx = useMemo(() => {
    return transactions.filter(
      (t) => t.date >= dateRange.start && t.date <= dateRange.end
    );
  }, [transactions, dateRange]);

  const metrics = useMemo(() => {
    let revenue = 0;
    let expenses = 0;
    filteredTx.forEach((t) => {
      if (t.type === 'income') revenue += t.amount;
      else expenses += t.amount;
    });
    const netProfit = revenue - expenses;
    const pendingCredit = customers.reduce(
      (sum, c) => sum + Math.max(0, c.outstandingBalance),
      0
    );

    // Monthly Growth (This Month vs Last Month actual DB transactions)
    const thisMonthStart = startOfMonthIso(0);
    const prevMonthStart = startOfMonthIso(1);
    const prevMonthEnd = endOfPrevMonthIso();
    let thisMonthRev = 0;
    let prevMonthRev = 0;
    transactions.forEach((t) => {
      if (t.type !== 'income') return;
      if (t.date >= thisMonthStart) thisMonthRev += t.amount;
      else if (t.date >= prevMonthStart && t.date <= prevMonthEnd) prevMonthRev += t.amount;
    });

    let monthlyGrowthPct: number | null = null;
    if (prevMonthRev > 0) {
      monthlyGrowthPct = ((thisMonthRev - prevMonthRev) / prevMonthRev) * 100;
    }

    return {
      revenue,
      expenses,
      netProfit,
      pendingCredit,
      txCount: filteredTx.length,
      monthlyGrowthPct,
      thisMonthRev,
      prevMonthRev,
    };
  }, [filteredTx, customers, transactions]);

  const cashflowSeries = useMemo(() => {
    const byDate: Record<string, { date: string; income: number; expense: number }> = {};
    filteredTx.forEach((t) => {
      if (!byDate[t.date]) {
        byDate[t.date] = { date: t.date, income: 0, expense: 0 };
      }
      if (t.type === 'income') byDate[t.date].income += t.amount;
      else byDate[t.date].expense += t.amount;
    });
    return Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredTx]);

  const expenseBreakdown = useMemo(() => {
    const byCat: Record<string, number> = {};
    filteredTx
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        const label = CATEGORY_LABELS[t.category] || t.category;
        byCat[label] = (byCat[label] || 0) + t.amount;
      });
    return Object.entries(byCat)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [filteredTx]);

  const lowStockProducts = useMemo(() => {
    return products.filter((p) => p.stockQuantity <= p.lowStockThreshold);
  }, [products]);

  const budgetStats = useMemo(() => {
    const thisMonthStart = startOfMonthIso(0);
    const currentMonthKey = thisMonthStart.slice(0, 7);
    const today = todayIso();

    let thisMonthExpenses = 0;
    const categorySpend: Record<string, number> = {};
    transactions.forEach((t) => {
      if (t.type === 'expense' && t.date >= thisMonthStart && t.date <= today) {
        thisMonthExpenses += t.amount;
        const label = CATEGORY_LABELS[t.category] || t.category;
        categorySpend[label] = (categorySpend[label] || 0) + t.amount;
      }
    });

    const topCategoryEntry = Object.entries(categorySpend).sort((a, b) => b[1] - a[1])[0] ?? null;

    const limit =
      typeof selectedBusiness?.monthlyBudgetLimit === 'number' &&
      selectedBusiness.monthlyBudgetLimit > 0
        ? selectedBusiness.monthlyBudgetLimit
        : 0;
    const alertPct =
      typeof selectedBusiness?.budgetAlertPct === 'number' &&
      selectedBusiness.budgetAlertPct >= 1 &&
      selectedBusiness.budgetAlertPct <= 100
        ? selectedBusiness.budgetAlertPct
        : 80;

    const usedPct = limit > 0 ? (thisMonthExpenses / limit) * 100 : 0;
    const remaining = limit > 0 ? limit - thisMonthExpenses : 0;
    const isExceeded = limit > 0 && thisMonthExpenses > limit;
    const isWarning = limit > 0 && !isExceeded && usedPct >= alertPct;

    return {
      currentMonthKey,
      thisMonthExpenses,
      limit,
      alertPct,
      usedPct,
      remaining,
      isExceeded,
      isWarning,
      topCategory: topCategoryEntry
        ? { name: topCategoryEntry[0], amount: topCategoryEntry[1] }
        : null,
    };
  }, [transactions, selectedBusiness]);

  useEffect(() => {
    if (
      loading ||
      !firebaseUser ||
      !selectedBusiness ||
      !budgetStats.isExceeded ||
      budgetStats.limit <= 0
    ) {
      return;
    }

    const notifId = `budget-${budgetStats.currentMonthKey}-${Math.round(budgetStats.limit)}`;
    const syncKey = `${selectedBusiness.id}:${notifId}`;
    if (
      syncedAlertKeyRef.current === syncKey ||
      notifications.some((n) => n.id === notifId)
    ) {
      return;
    }

    syncedAlertKeyRef.current = syncKey;
    ensureMonthlyBudgetAlert({
      ownerUid: firebaseUser.uid,
      businessId: selectedBusiness.id,
      monthKey: budgetStats.currentMonthKey,
      spentAmount: budgetStats.thisMonthExpenses,
      budgetLimit: budgetStats.limit,
    }).catch((err) => {
      console.error('Failed to record budget exceeded notification:', err);
    });
  }, [loading, firebaseUser, selectedBusiness, budgetStats, notifications]);

  const openBudgetModal = () => {
    setBudgetError(null);
    setBudgetLimitInput(budgetStats.limit > 0 ? String(budgetStats.limit) : '');
    setBudgetAlertPctInput(String(budgetStats.alertPct));
    setBudgetModalOpen(true);
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !selectedBusiness) return;

    const parsedLimit = Number(budgetLimitInput);
    const parsedPct = Number(budgetAlertPctInput);

    if (!Number.isFinite(parsedLimit) || parsedLimit <= 0 || parsedLimit > 100000000) {
      setBudgetError('Enter a valid monthly budget amount between ₹1 and ₹10,00,00,000.');
      return;
    }
    if (!Number.isFinite(parsedPct) || parsedPct < 1 || parsedPct > 100) {
      setBudgetError('Warning threshold percentage must be between 1% and 100%.');
      return;
    }

    setBudgetSaving(true);
    setBudgetError(null);
    try {
      await updateMonthlyBudget({
        businessId: selectedBusiness.id,
        ownerUid: firebaseUser.uid,
        monthlyBudgetLimit: parsedLimit,
        budgetAlertPct: parsedPct,
      });
      setBudgetModalOpen(false);
    } catch (err) {
      setBudgetError(err instanceof Error ? err.message : 'Unable to save monthly budget.');
    } finally {
      setBudgetSaving(false);
    }
  };

  const handleClearBudget = async () => {
    if (!firebaseUser || !selectedBusiness) return;
    setBudgetSaving(true);
    setBudgetError(null);
    try {
      await updateMonthlyBudget({
        businessId: selectedBusiness.id,
        ownerUid: firebaseUser.uid,
        monthlyBudgetLimit: 0,
        budgetAlertPct: 80,
      });
      setBudgetModalOpen(false);
    } catch (err) {
      setBudgetError(err instanceof Error ? err.message : 'Unable to clear monthly budget.');
    } finally {
      setBudgetSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-10 bg-slate-200 rounded-lg w-72" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-slate-200 rounded-xl" />
          ))}
        </div>
        <div className="h-80 bg-white border border-slate-200 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Date Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101B2B]">
            Financial Overview
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Live metrics calculated directly from your business records
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: '7d', label: 'Last 7 Days' },
                { id: 'month', label: 'This Month' },
                { id: 'all', label: 'All Time' },
                { id: 'custom', label: 'Custom' },
              ] as Array<{ id: DatePreset; label: string }>
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setPreset(btn.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  preset === btn.id
                    ? 'bg-[#101B2B] text-white'
                    : 'text-slate-600 hover:text-[#101B2B]'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="text-xs text-[#101B2B] focus:outline-none"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="text-xs text-[#101B2B] focus:outline-none"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => onNavigate('invoices')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-[#101B2B] text-xs font-medium hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Receipt className="w-3.5 h-3.5 text-[#10B981]" />
            Scan Invoice
          </button>

          <button
            type="button"
            onClick={() => onNavigate('transactions')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#10B981] text-white text-xs font-medium hover:bg-emerald-600 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Record Entry
          </button>
        </div>
      </div>

      {/* Monthly Expense Budget Alert Banner */}
      {budgetStats.limit > 0 && (budgetStats.isExceeded || budgetStats.isWarning) && (
        <div
          role="alert"
          className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            budgetStats.isExceeded
              ? 'bg-rose-50 border-rose-200 text-rose-950'
              : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-3">
            {budgetStats.isExceeded ? (
              <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="text-sm font-semibold">
                {budgetStats.isExceeded
                  ? `Monthly Expense Budget Exceeded (${budgetStats.currentMonthKey})`
                  : `Approaching Monthly Expense Budget (${budgetStats.currentMonthKey})`}
              </div>
              <p className="text-xs mt-0.5 leading-relaxed opacity-90">
                {budgetStats.isExceeded ? (
                  <>
                    Current month expenses of{' '}
                    <span className="font-mono-tabular font-semibold">
                      {formatINR(budgetStats.thisMonthExpenses)}
                    </span>{' '}
                    have exceeded your{' '}
                    <span className="font-mono-tabular font-semibold">
                      {formatINR(budgetStats.limit)}
                    </span>{' '}
                    limit by{' '}
                    <span className="font-mono-tabular font-semibold text-rose-700">
                      {formatINR(Math.abs(budgetStats.remaining))}
                    </span>{' '}
                    ({budgetStats.usedPct.toFixed(1)}% used).
                  </>
                ) : (
                  <>
                    You have used{' '}
                    <span className="font-mono-tabular font-semibold">
                      {budgetStats.usedPct.toFixed(1)}%
                    </span>{' '}
                    (
                    <span className="font-mono-tabular font-semibold">
                      {formatINR(budgetStats.thisMonthExpenses)}
                    </span>
                    ) of your{' '}
                    <span className="font-mono-tabular font-semibold">
                      {formatINR(budgetStats.limit)}
                    </span>{' '}
                    monthly budget —{' '}
                    <span className="font-mono-tabular font-semibold">
                      {formatINR(budgetStats.remaining)}
                    </span>{' '}
                    remaining.
                  </>
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-[#101B2B] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              Review Expenses
            </button>
            <button
              type="button"
              onClick={openBudgetModal}
              className="px-3 py-1.5 rounded-lg bg-[#101B2B] text-white text-xs font-medium hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              Adjust Budget
            </button>
          </div>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Revenue</span>
            <ArrowUpRight className="w-4 h-4 text-[#10B981]" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-bold text-[#101B2B]">
            {formatINR(metrics.revenue)}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {metrics.monthlyGrowthPct !== null ? (
              <span className={metrics.monthlyGrowthPct >= 0 ? 'text-emerald-700 font-medium' : 'text-red-600 font-medium'}>
                {metrics.monthlyGrowthPct >= 0 ? '+' : ''}
                {metrics.monthlyGrowthPct.toFixed(1)}% vs last month
              </span>
            ) : (
              <span>This month: {formatCompactINR(metrics.thisMonthRev)}</span>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Expenses</span>
            <ArrowDownRight className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-bold text-[#101B2B]">
            {formatINR(metrics.expenses)}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Across {filteredTx.filter((t) => t.type === 'expense').length} expense entries
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Net Profit</span>
            <IndianRupee className="w-4 h-4 text-[#101B2B]" />
          </div>
          <div
            className={`mt-2 font-mono-tabular text-2xl font-bold ${
              metrics.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
            }`}
          >
            {formatINR(metrics.netProfit)}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Margin:{' '}
            <span className="font-mono-tabular">
              {metrics.revenue > 0
                ? `${((metrics.netProfit / metrics.revenue) * 100).toFixed(1)}%`
                : '0.0%'}
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Pending Customer Credit</span>
            <Users className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-bold text-[#101B2B]">
            {formatINR(metrics.pendingCredit)}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {metrics.txCount} transactions · {customers.filter((c) => c.outstandingBalance > 0).length} active dues
          </div>
        </div>
      </div>

      {/* Monthly Expense Budget Tracker */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="font-display text-base font-semibold text-[#101B2B]">
                Monthly Expense Budget
              </h2>
              <span className="text-xs font-mono-tabular text-slate-400">
                {budgetStats.currentMonthKey}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Tracks actual calendar-month expenses against your spending threshold
            </p>
          </div>

          <div className="flex items-center gap-3">
            {budgetStats.limit > 0 && (
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                  budgetStats.isExceeded
                    ? 'text-rose-700'
                    : budgetStats.isWarning
                    ? 'text-amber-700'
                    : 'text-emerald-700'
                }`}
              >
                {budgetStats.isExceeded ? (
                  <>
                    <ShieldAlert className="w-4 h-4" />
                    Budget Exceeded
                  </>
                ) : budgetStats.isWarning ? (
                  <>
                    <AlertTriangle className="w-4 h-4" />
                    Approaching Limit
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Within Budget
                  </>
                )}
              </span>
            )}
            <button
              type="button"
              onClick={openBudgetModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-[#101B2B] transition-colors cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {budgetStats.limit > 0 ? 'Edit Budget' : 'Set Monthly Budget'}
            </button>
          </div>
        </div>

        {budgetStats.limit === 0 ? (
          <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              Current month expenses:{' '}
              <span className="font-mono-tabular font-semibold text-[#101B2B]">
                {formatINR(budgetStats.thisMonthExpenses)}
              </span>{' '}
              · No monthly spending threshold is configured yet.
            </div>
            <button
              type="button"
              onClick={openBudgetModal}
              className="text-xs font-semibold text-[#10B981] hover:underline cursor-pointer self-start sm:self-auto"
            >
              Configure alert threshold
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="relative">
              <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    budgetStats.isExceeded
                      ? 'bg-rose-600'
                      : budgetStats.isWarning
                      ? 'bg-amber-500'
                      : 'bg-[#10B981]'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(2, budgetStats.usedPct))}%` }}
                />
              </div>
              {budgetStats.alertPct < 100 && (
                <div
                  title={`Warning threshold at ${budgetStats.alertPct}%`}
                  className="absolute top-0 bottom-0 w-0.5 bg-slate-400/80"
                  style={{ left: `${budgetStats.alertPct}%` }}
                />
              )}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
              <div>
                <div className="text-[11px] font-medium text-slate-500">Spent This Month</div>
                <div className="font-mono-tabular text-sm font-bold text-[#101B2B] mt-0.5">
                  {formatINR(budgetStats.thisMonthExpenses)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-500">Monthly Limit</div>
                <div className="font-mono-tabular text-sm font-bold text-[#101B2B] mt-0.5">
                  {formatINR(budgetStats.limit)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-500">
                  {budgetStats.isExceeded ? 'Over Budget By' : 'Remaining Budget'}
                </div>
                <div
                  className={`font-mono-tabular text-sm font-bold mt-0.5 ${
                    budgetStats.isExceeded ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {formatINR(Math.abs(budgetStats.remaining))}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-500">Utilization & Alert</div>
                <div className="text-xs font-medium text-slate-700 mt-1">
                  <span className="font-mono-tabular font-semibold text-[#101B2B]">
                    {budgetStats.usedPct.toFixed(1)}%
                  </span>{' '}
                  used · Alert at{' '}
                  <span className="font-mono-tabular">{budgetStats.alertPct}%</span>
                  {budgetStats.topCategory && (
                    <span className="block text-[11px] text-slate-500 mt-0.5 truncate">
                      Top spend: {budgetStats.topCategory.name} (
                      {formatCompactINR(budgetStats.topCategory.amount)})
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Revenue vs Expense Chart */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#101B2B]">
                Revenue & Expense Cashflow
              </h2>
              <p className="text-xs text-slate-500">
                Daily inflow vs outflow for selected period
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('forecast')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#10B981] hover:underline cursor-pointer"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              View ML Forecast
            </button>
          </div>

          {cashflowSeries.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-lg p-6">
              <Receipt className="w-7 h-7 text-slate-300 mb-2" />
              <p className="text-sm font-medium text-slate-700">No transactions in this period</p>
              <p className="text-xs text-slate-500 mt-1">
                Add income or expense records to visualize cashflow trends.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('transactions')}
                className="mt-3 px-3.5 py-1.5 rounded-lg bg-[#101B2B] text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
              >
                Add First Transaction
              </button>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={cashflowSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#101B2B" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#101B2B" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => formatCompactINR(Number(v))}
                  />
                  <Tooltip
                    formatter={(value: unknown) => formatINR(Number(value))}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="income"
                    name="Revenue"
                    stroke="#10B981"
                    strokeWidth={2}
                    fill="url(#incomeGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="expense"
                    name="Expenses"
                    stroke="#101B2B"
                    strokeWidth={2}
                    fill="url(#expenseGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Expense Breakdown */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <h2 className="font-display text-base font-semibold text-[#101B2B]">
            Expense Breakdown
          </h2>
          <p className="text-xs text-slate-500 mb-4">Spending distribution by category</p>

          {expenseBreakdown.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg p-6">
              No expense entries recorded for this period.
            </div>
          ) : (
            <>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={expenseBreakdown}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={70}
                      paddingAngle={2}
                    >
                      {expenseBreakdown.map((_, idx) => (
                        <Cell
                          key={`cell-${idx}`}
                          fill={DONUT_COLORS[idx % DONUT_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val: unknown) => formatINR(Number(val))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 space-y-2">
                {expenseBreakdown.slice(0, 5).map((item, idx) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="flex items-center gap-2 text-slate-700 truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                      />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="font-mono-tabular font-medium text-[#101B2B] shrink-0">
                      {formatINR(item.value, false)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Bottom Tables: Recent Transactions + Low-Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#101B2B]">
              Recent Transactions
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs font-medium text-[#10B981] hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>
          {filteredTx.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No transactions match this filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-500">
                    <th className="py-2.5 px-5">Date</th>
                    <th className="py-2.5 px-4">Description</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4">Method</th>
                    <th className="py-2.5 px-5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredTx.slice(0, 7).map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-5 font-mono-tabular text-slate-600 whitespace-nowrap">
                        {tx.date}
                      </td>
                      <td className="py-2.5 px-4 text-[#101B2B] font-medium max-w-[220px] truncate">
                        {tx.description || CATEGORY_LABELS[tx.category]}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                        {CATEGORY_LABELS[tx.category]}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                        {PAYMENT_METHOD_LABELS[tx.paymentMethod]}
                      </td>
                      <td
                        className={`py-2.5 px-5 text-right font-mono-tabular font-semibold whitespace-nowrap ${
                          tx.type === 'income' ? 'text-emerald-700' : 'text-[#101B2B]'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatINR(tx.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Low Stock Alerts */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#101B2B]">
              Low-Stock Alerts
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-medium text-[#10B981] hover:underline cursor-pointer"
            >
              Manage stock
            </button>
          </div>
          <div className="p-5 flex-1">
            {lowStockProducts.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-6">
                <p className="text-xs font-medium text-slate-700">All stock levels healthy</p>
                <p className="text-xs text-slate-500 mt-1">
                  {products.length === 0
                    ? 'Add inventory items to track reorder thresholds.'
                    : 'No SKUs are currently below their minimum threshold.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {lowStockProducts.slice(0, 6).map((p) => (
                  <div
                    key={p.id}
                    className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 last:border-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#101B2B] truncate">
                        {p.name}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        SKU {p.sku} · Threshold {p.lowStockThreshold} {p.unit}
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1 text-xs font-mono-tabular font-semibold text-amber-700 shrink-0">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {p.stockQuantity} {p.unit}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      {/* Budget Threshold Configuration Modal */}
      {budgetModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-[#101B2B]">
                  Configure Monthly Expense Budget
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Receive instant dashboard & notification alerts when spending crosses your threshold
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBudgetModalOpen(false)}
                aria-label="Close budget modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBudget} className="p-5 space-y-4">
              {budgetError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {budgetError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Monthly Expense Limit (INR)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100000000}
                  step="100"
                  required
                  value={budgetLimitInput}
                  onChange={(e) => setBudgetLimitInput(e.target.value)}
                  placeholder="e.g. 150000"
                  className="w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[50000, 100000, 150000, 250000, 500000].map((presetAmt) => (
                    <button
                      key={presetAmt}
                      type="button"
                      onClick={() => setBudgetLimitInput(String(presetAmt))}
                      className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-mono-tabular font-medium text-slate-700 cursor-pointer"
                    >
                      {formatCompactINR(presetAmt)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Early Warning Alert Threshold (%)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  required
                  value={budgetAlertPctInput}
                  onChange={(e) => setBudgetAlertPctInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {Number(budgetLimitInput) > 0 && Number(budgetAlertPctInput) > 0
                    ? `Early warning triggers at ${formatINR(
                        (Number(budgetLimitInput) * Number(budgetAlertPctInput)) / 100,
                        false
                      )}; exceeded alert triggers above ${formatINR(
                        Number(budgetLimitInput),
                        false
                      )}.`
                    : 'Set an early warning percentage (default 80%) before reaching 100% of your budget.'}
                </p>
              </div>

              <div className="pt-2 flex items-center justify-between gap-3">
                {budgetStats.limit > 0 ? (
                  <button
                    type="button"
                    disabled={budgetSaving}
                    onClick={handleClearBudget}
                    className="px-3 py-2 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                  >
                    Disable Budget
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={budgetSaving}
                    onClick={() => setBudgetModalOpen(false)}
                    className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={budgetSaving}
                    className="px-4 py-2 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-emerald-600 cursor-pointer disabled:opacity-50"
                  >
                    {budgetSaving ? 'Saving...' : 'Save Budget'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
