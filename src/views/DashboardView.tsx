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
  ShoppingBag,
  SlidersHorizontal,
  TrendingUp,
  Users,
  Wallet,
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
import { useI18n } from '../context/I18nContext';
import {
  daysAgoIso,
  endOfPrevMonthIso,
  formatCompactINR,
  formatINR,
  startOfMonthIso,
  todayIso,
} from '../lib/formatters';
import { QuickBillModal } from '../components/QuickBillModal';
import {
  ensureMonthlyBudgetAlert,
  updateMonthlyBudget,
} from '../services/firestoreService';
import { NavSection } from '../types';

type DatePreset = 'today' | '7d' | 'month' | 'all' | 'custom';

const DONUT_COLORS = ['#101B2B', '#10B981', '#0EA5E9', '#F59E0B', '#6366F1', '#64748B'];

function renderRichTokens(
  template: string,
  tokens: Record<string, React.ReactNode>
): React.ReactNode[] {
  return template.split(/(\{\w+\})/g).map((part, idx) => {
    const match = part.match(/^\{(\w+)\}$/);
    if (match && match[1] in tokens) {
      return <React.Fragment key={idx}>{tokens[match[1]]}</React.Fragment>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const DashboardView: React.FC<{ onNavigate: (s: NavSection) => void }> = ({
  onNavigate,
}) => {
  const { firebaseUser, selectedBusiness } = useAuth();
  const { loading, transactions, customers, khataEntries, products, notifications } =
    useBusinessData();
  const { dict, formatMsg, getCategoryLabel, getPaymentMethodLabel } = useI18n();
  const d = dict.dashboard;

  const [preset, setPreset] = useState<DatePreset>('month');
  const [customStart, setCustomStart] = useState(daysAgoIso(30));
  const [customEnd, setCustomEnd] = useState(todayIso());
  const [quickBillOpen, setQuickBillOpen] = useState(false);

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
        const label = getCategoryLabel(t.category);
        byCat[label] = (byCat[label] || 0) + t.amount;
      });
    return Object.entries(byCat)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [filteredTx, getCategoryLabel]);

  const lowStockProducts = useMemo(() => {
    return products.filter((p) => p.stockQuantity <= p.lowStockThreshold);
  }, [products]);

  const todayGalla = useMemo(() => {
    const today = todayIso();
    let cashIn = 0;
    let cashOut = 0;
    let upiCollected = 0;
    let bankCardCollected = 0;

    transactions.forEach((t) => {
      if (t.date !== today) return;
      if (t.paymentMethod === 'cash') {
        if (t.type === 'income') cashIn += t.amount;
        else cashOut += t.amount;
      } else if (t.paymentMethod === 'upi' && t.type === 'income') {
        upiCollected += t.amount;
      } else if (
        (t.paymentMethod === 'bank_transfer' || t.paymentMethod === 'card') &&
        t.type === 'income'
      ) {
        bankCardCollected += t.amount;
      }
    });

    let khataGivenToday = 0;
    let khataRepaidToday = 0;
    khataEntries.forEach((entry) => {
      if (entry.date !== today) return;
      if (entry.type === 'credit') khataGivenToday += entry.amount;
      else khataRepaidToday += entry.amount;
    });

    return {
      today,
      cashIn,
      cashOut,
      cashDrawerNet: cashIn - cashOut,
      upiCollected,
      bankCardCollected,
      khataGivenToday,
      khataRepaidToday,
    };
  }, [transactions, khataEntries]);

  const budgetStats = useMemo(() => {
    const thisMonthStart = startOfMonthIso(0);
    const currentMonthKey = thisMonthStart.slice(0, 7);
    const today = todayIso();

    let thisMonthExpenses = 0;
    const categorySpend: Record<string, number> = {};
    transactions.forEach((t) => {
      if (t.type === 'expense' && t.date >= thisMonthStart && t.date <= today) {
        thisMonthExpenses += t.amount;
        const label = getCategoryLabel(t.category);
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
  }, [transactions, selectedBusiness, getCategoryLabel]);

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
      setBudgetError(d.invalidLimitError);
      return;
    }
    if (!Number.isFinite(parsedPct) || parsedPct < 1 || parsedPct > 100) {
      setBudgetError(d.invalidPctError);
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
            {d.title}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {d.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
            {(
              [
                { id: 'today', label: d.presets.today },
                { id: '7d', label: d.presets['7d'] },
                { id: 'month', label: d.presets.month },
                { id: 'all', label: d.presets.all },
                { id: 'custom', label: d.presets.custom },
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
              <span className="text-xs text-slate-400">{d.dateTo}</span>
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
            onClick={() => setQuickBillOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#101B2B] text-white text-xs font-medium hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-[#10B981]" />
            {d.quickBill}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('invoices')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-[#101B2B] text-xs font-medium hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Receipt className="w-3.5 h-3.5 text-[#10B981]" />
            {d.scanInvoice}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('transactions')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#10B981] text-white text-xs font-medium hover:bg-emerald-600 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {d.recordEntry}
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
                  ? formatMsg(d.budgetExceededBannerTitle, { month: budgetStats.currentMonthKey })
                  : formatMsg(d.budgetWarningBannerTitle, { month: budgetStats.currentMonthKey })}
              </div>
              <p className="text-xs mt-0.5 leading-relaxed opacity-90">
                {budgetStats.isExceeded
                  ? renderRichTokens(d.budgetExceededBannerMsg, {
                      spent: (
                        <span className="font-mono-tabular font-semibold">
                          {formatINR(budgetStats.thisMonthExpenses)}
                        </span>
                      ),
                      limit: (
                        <span className="font-mono-tabular font-semibold">
                          {formatINR(budgetStats.limit)}
                        </span>
                      ),
                      diff: (
                        <span className="font-mono-tabular font-semibold text-rose-700">
                          {formatINR(Math.abs(budgetStats.remaining))}
                        </span>
                      ),
                      pct: budgetStats.usedPct.toFixed(1),
                    })
                  : renderRichTokens(d.budgetWarningBannerMsg, {
                      pct: (
                        <span className="font-mono-tabular font-semibold">
                          {budgetStats.usedPct.toFixed(1)}
                        </span>
                      ),
                      spent: (
                        <span className="font-mono-tabular font-semibold">
                          {formatINR(budgetStats.thisMonthExpenses)}
                        </span>
                      ),
                      limit: (
                        <span className="font-mono-tabular font-semibold">
                          {formatINR(budgetStats.limit)}
                        </span>
                      ),
                      remaining: (
                        <span className="font-mono-tabular font-semibold">
                          {formatINR(budgetStats.remaining)}
                        </span>
                      ),
                    })}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-[#101B2B] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              {d.reviewExpenses}
            </button>
            <button
              type="button"
              onClick={openBudgetModal}
              className="px-3 py-1.5 rounded-lg bg-[#101B2B] text-white text-xs font-medium hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              {d.adjustBudget}
            </button>
          </div>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">{d.totalRevenue}</span>
            <ArrowUpRight className="w-4 h-4 text-[#10B981]" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-bold text-[#101B2B]">
            {formatINR(metrics.revenue)}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {metrics.monthlyGrowthPct !== null ? (
              <span
                className={
                  metrics.monthlyGrowthPct >= 0
                    ? 'text-emerald-700 font-medium'
                    : 'text-red-600 font-medium'
                }
              >
                {formatMsg(d.vsLastMonth, {
                  pct: `${metrics.monthlyGrowthPct >= 0 ? '+' : ''}${metrics.monthlyGrowthPct.toFixed(1)}%`,
                })}
              </span>
            ) : (
              <span>
                {formatMsg(d.thisMonthLabel, { amount: formatCompactINR(metrics.thisMonthRev) })}
              </span>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">{d.totalExpenses}</span>
            <ArrowDownRight className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-bold text-[#101B2B]">
            {formatINR(metrics.expenses)}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {formatMsg(d.acrossExpenseEntries, {
              count: filteredTx.filter((t) => t.type === 'expense').length,
            })}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">{d.netProfit}</span>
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
            {renderRichTokens(d.marginLabel, {
              pct: (
                <span className="font-mono-tabular">
                  {metrics.revenue > 0
                    ? `${((metrics.netProfit / metrics.revenue) * 100).toFixed(1)}%`
                    : '0.0%'}
                </span>
              ),
            })}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">{d.pendingCustomerCredit}</span>
            <Users className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-bold text-[#101B2B]">
            {formatINR(metrics.pendingCredit)}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {formatMsg(d.transactionsAndDues, {
              txCount: metrics.txCount,
              dueCount: customers.filter((c) => c.outstandingBalance > 0).length,
            })}
          </div>
        </div>
      </div>

      {/* Today's Counter / Galla Reconciliation */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <Wallet className="w-4 h-4 text-[#10B981] shrink-0" />
              <h2 className="font-display text-base font-semibold text-[#101B2B]">
                {d.gallaTitle}
              </h2>
              <span className="text-xs font-mono-tabular text-slate-400">
                {todayGalla.today}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">{d.gallaSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => setQuickBillOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-[#101B2B] transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-[#10B981]" />
            {d.quickBill}
          </button>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <div className="text-[11px] font-medium text-slate-500">{d.gallaCashDrawer}</div>
            <div
              className={`font-mono-tabular text-lg font-bold mt-0.5 ${
                todayGalla.cashDrawerNet >= 0 ? 'text-[#101B2B]' : 'text-rose-600'
              }`}
            >
              {formatINR(todayGalla.cashDrawerNet)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono-tabular">
              {formatMsg(d.gallaCashBreakdown, {
                inAmt: formatCompactINR(todayGalla.cashIn),
                outAmt: formatCompactINR(todayGalla.cashOut),
              })}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-medium text-slate-500">{d.gallaUpiCollected}</div>
            <div className="font-mono-tabular text-lg font-bold text-emerald-700 mt-0.5">
              {formatINR(todayGalla.upiCollected)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 truncate">
              {selectedBusiness?.upiId || getPaymentMethodLabel('upi')}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-medium text-slate-500">{d.gallaBankCard}</div>
            <div className="font-mono-tabular text-lg font-bold text-[#101B2B] mt-0.5">
              {formatINR(todayGalla.bankCardCollected)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {getPaymentMethodLabel('bank_transfer')} / {getPaymentMethodLabel('card')}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-medium text-slate-500">{d.gallaKhataToday}</div>
            <div className="font-mono-tabular text-lg font-bold text-amber-700 mt-0.5">
              {formatINR(todayGalla.khataGivenToday)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono-tabular">
              {formatMsg(d.gallaKhataBreakdown, {
                repaid: formatINR(todayGalla.khataRepaidToday, false),
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Monthly Expense Budget Tracker */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="font-display text-base font-semibold text-[#101B2B]">
                {d.monthlyExpenseBudget}
              </h2>
              <span className="text-xs font-mono-tabular text-slate-400">
                {budgetStats.currentMonthKey}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {d.budgetSubtitle}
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
                    {d.statusExceeded}
                  </>
                ) : budgetStats.isWarning ? (
                  <>
                    <AlertTriangle className="w-4 h-4" />
                    {d.statusWarning}
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    {d.statusWithin}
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
              {budgetStats.limit > 0 ? d.editBudget : d.setMonthlyBudget}
            </button>
          </div>
        </div>

        {budgetStats.limit === 0 ? (
          <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              {renderRichTokens(d.currentMonthExpenses, {
                amount: (
                  <span className="font-mono-tabular font-semibold text-[#101B2B]">
                    {formatINR(budgetStats.thisMonthExpenses)}
                  </span>
                ),
              })}{' '}
              {d.noBudgetConfigured}
            </div>
            <button
              type="button"
              onClick={openBudgetModal}
              className="text-xs font-semibold text-[#10B981] hover:underline cursor-pointer self-start sm:self-auto"
            >
              {d.configureAlertThreshold}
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
                  title={`${budgetStats.alertPct}%`}
                  className="absolute top-0 bottom-0 w-0.5 bg-slate-400/80"
                  style={{ left: `${budgetStats.alertPct}%` }}
                />
              )}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
              <div>
                <div className="text-[11px] font-medium text-slate-500">{d.spentThisMonth}</div>
                <div className="font-mono-tabular text-sm font-bold text-[#101B2B] mt-0.5">
                  {formatINR(budgetStats.thisMonthExpenses)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-500">{d.monthlyLimit}</div>
                <div className="font-mono-tabular text-sm font-bold text-[#101B2B] mt-0.5">
                  {formatINR(budgetStats.limit)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-500">
                  {budgetStats.isExceeded ? d.overBudgetBy : d.remainingBudget}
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
                <div className="text-[11px] font-medium text-slate-500">{d.utilizationAndAlert}</div>
                <div className="text-xs font-medium text-slate-700 mt-1">
                  {renderRichTokens(d.usedAlertAt, {
                    used: (
                      <span className="font-mono-tabular font-semibold text-[#101B2B]">
                        {budgetStats.usedPct.toFixed(1)}
                      </span>
                    ),
                    alert: <span className="font-mono-tabular">{budgetStats.alertPct}</span>,
                  })}
                  {budgetStats.topCategory && (
                    <span className="block text-[11px] text-slate-500 mt-0.5 truncate">
                      {formatMsg(d.topSpend, {
                        category: budgetStats.topCategory.name,
                        amount: formatCompactINR(budgetStats.topCategory.amount),
                      })}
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
                {d.cashflowTitle}
              </h2>
              <p className="text-xs text-slate-500">
                {d.cashflowSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('forecast')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#10B981] hover:underline cursor-pointer"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              {d.viewMlForecast}
            </button>
          </div>

          {cashflowSeries.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-lg p-6">
              <Receipt className="w-7 h-7 text-slate-300 mb-2" />
              <p className="text-sm font-medium text-slate-700">{d.noTxPeriodTitle}</p>
              <p className="text-xs text-slate-500 mt-1">
                {d.noTxPeriodDesc}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('transactions')}
                className="mt-3 px-3.5 py-1.5 rounded-lg bg-[#101B2B] text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
              >
                {d.addFirstTransaction}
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
                    name={d.seriesRevenue}
                    stroke="#10B981"
                    strokeWidth={2}
                    fill="url(#incomeGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="expense"
                    name={d.seriesExpenses}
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
            {d.expenseBreakdownTitle}
          </h2>
          <p className="text-xs text-slate-500 mb-4">{d.expenseBreakdownSubtitle}</p>

          {expenseBreakdown.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg p-6">
              {d.noExpensesPeriod}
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
              {d.recentTransactionsTitle}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs font-medium text-[#10B981] hover:underline cursor-pointer"
            >
              {d.viewAll}
            </button>
          </div>
          {filteredTx.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {d.noMatchingTransactions}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-500">
                    <th className="py-2.5 px-5">{d.colDate}</th>
                    <th className="py-2.5 px-4">{d.colDescription}</th>
                    <th className="py-2.5 px-4">{d.colCategory}</th>
                    <th className="py-2.5 px-4">{d.colMethod}</th>
                    <th className="py-2.5 px-5 text-right">{d.colAmount}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredTx.slice(0, 7).map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-5 font-mono-tabular text-slate-600 whitespace-nowrap">
                        {tx.date}
                      </td>
                      <td className="py-2.5 px-4 text-[#101B2B] font-medium max-w-[220px] truncate">
                        {tx.description || getCategoryLabel(tx.category)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                        {getCategoryLabel(tx.category)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                        {getPaymentMethodLabel(tx.paymentMethod)}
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
              {d.lowStockTitle}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-medium text-[#10B981] hover:underline cursor-pointer"
            >
              {d.manageStock}
            </button>
          </div>
          <div className="p-5 flex-1">
            {lowStockProducts.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-6">
                <p className="text-xs font-medium text-slate-700">{d.allStockHealthy}</p>
                <p className="text-xs text-slate-500 mt-1">
                  {products.length === 0 ? d.addInventoryHint : d.noLowStockHint}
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
                        {formatMsg(d.skuPrefix, {
                          sku: p.sku,
                          threshold: p.lowStockThreshold,
                          unit: p.unit,
                        })}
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
                  {d.budgetModalTitle}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {d.budgetModalSubtitle}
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
                  {d.budgetLimitLabel}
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
                  {d.budgetThresholdLabel}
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
                    ? formatMsg(d.budgetThresholdConfiguredHelp, {
                        warnAmount: formatINR(
                          (Number(budgetLimitInput) * Number(budgetAlertPctInput)) / 100,
                          false
                        ),
                        limitAmount: formatINR(Number(budgetLimitInput), false),
                      })
                    : d.budgetThresholdDefaultHelp}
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
                    {d.disableBudget}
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
                    {d.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={budgetSaving}
                    className="px-4 py-2 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-emerald-600 cursor-pointer disabled:opacity-50"
                  >
                    {budgetSaving ? d.saving : d.saveBudget}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <QuickBillModal
        open={quickBillOpen}
        onClose={() => setQuickBillOpen(false)}
        onManageInventory={() => onNavigate('inventory')}
      />
    </div>
  );
};
