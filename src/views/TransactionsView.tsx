import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Edit2,
  FileScan,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { QuickBillModal } from '../components/QuickBillModal';
import { useAuth } from '../context/AuthContext';
import { useBusinessData } from '../context/BusinessDataContext';
import { formatINR, todayIso } from '../lib/formatters';
import {
  addTransaction,
  createRecurringTransaction,
  deleteRecurringTransaction,
  deleteTransaction,
  toggleRecurringTransactionActive,
  triggerRecurringOccurrenceNow,
  updateRecurringTransaction,
  updateTransaction,
} from '../services/firestoreService';
import {
  CATEGORY_LABELS,
  NavSection,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  RECURRING_FREQUENCY_LABELS,
  RecurringFrequency,
  RecurringTransaction,
  Transaction,
  TransactionCategory,
  TransactionType,
} from '../types';

const INCOME_CATEGORIES: TransactionCategory[] = ['sales', 'other_income'];
const EXPENSE_CATEGORIES: TransactionCategory[] = [
  'inventory',
  'rent',
  'salaries',
  'electricity',
  'transportation',
  'other_expense',
];

const RECURRING_PRESETS: Array<{
  title: string;
  type: TransactionType;
  category: TransactionCategory;
  frequency: RecurringFrequency;
  method: PaymentMethod;
  description: string;
}> = [
  {
    title: 'Shop / Office Rent',
    type: 'expense',
    category: 'rent',
    frequency: 'monthly',
    method: 'bank_transfer',
    description: 'Monthly commercial lease rent',
  },
  {
    title: 'Staff Salaries',
    type: 'expense',
    category: 'salaries',
    frequency: 'monthly',
    method: 'bank_transfer',
    description: 'Monthly team payroll',
  },
  {
    title: 'Software / Utility Subscription',
    type: 'expense',
    category: 'other_expense',
    frequency: 'monthly',
    method: 'upi',
    description: 'Recurring SaaS or broadband subscription',
  },
  {
    title: 'Monthly Retainer Income',
    type: 'income',
    category: 'sales',
    frequency: 'monthly',
    method: 'bank_transfer',
    description: 'Recurring client retainer or AMC fee',
  },
];

function toMonthlyEquivalent(amount: number, frequency: RecurringFrequency): number {
  if (frequency === 'weekly') return (amount * 52) / 12;
  if (frequency === 'quarterly') return amount / 3;
  if (frequency === 'yearly') return amount / 12;
  return amount;
}

export const TransactionsView: React.FC<{ onNavigate?: (s: NavSection) => void }> = ({
  onNavigate,
}) => {
  const { firebaseUser, selectedBusiness } = useAuth();
  const {
    transactions,
    recurringTransactions,
    autoLoggedCount,
    dismissAutoLoggedNotice,
    loading,
  } = useBusinessData();

  const [activeTab, setActiveTab] = useState<'ledger' | 'recurring'>('ledger');
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [quickBillOpen, setQuickBillOpen] = useState(false);

  // Add/Edit Transaction Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [formType, setFormType] = useState<TransactionType>('income');
  const [formAmount, setFormAmount] = useState('');
  const [formCategory, setFormCategory] = useState<TransactionCategory>('sales');
  const [formMethod, setFormMethod] = useState<PaymentMethod>('upi');
  const [formDate, setFormDate] = useState(todayIso());
  const [formDesc, setFormDesc] = useState('');
  const [makeRecurring, setMakeRecurring] = useState(false);
  const [inlineRecTitle, setInlineRecTitle] = useState('');
  const [inlineRecFreq, setInlineRecFreq] = useState<RecurringFrequency>('monthly');
  const [inlineRecEndDate, setInlineRecEndDate] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add/Edit Recurring Schedule Modal
  const [recModalOpen, setRecModalOpen] = useState(false);
  const [editingRec, setEditingRec] = useState<RecurringTransaction | null>(null);
  const [recTitle, setRecTitle] = useState('');
  const [recType, setRecType] = useState<TransactionType>('expense');
  const [recAmount, setRecAmount] = useState('');
  const [recCategory, setRecCategory] = useState<TransactionCategory>('rent');
  const [recMethod, setRecMethod] = useState<PaymentMethod>('bank_transfer');
  const [recFreq, setRecFreq] = useState<RecurringFrequency>('monthly');
  const [recStartDate, setRecStartDate] = useState(todayIso());
  const [recNextRunDate, setRecNextRunDate] = useState(todayIso());
  const [recEndDate, setRecEndDate] = useState('');
  const [recDesc, setRecDesc] = useState('');
  const [recIsActive, setRecIsActive] = useState(true);
  const [recError, setRecError] = useState<string | null>(null);
  const [recSaving, setRecSaving] = useState(false);
  const [confirmDeleteRecId, setConfirmDeleteRecId] = useState<string | null>(null);
  const [triggeringRecId, setTriggeringRecId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return transactions.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (methodFilter !== 'all' && t.paymentMethod !== methodFilter) return false;
      if (startDate && t.date < startDate) return false;
      if (endDate && t.date > endDate) return false;
      if (
        q &&
        !t.description.toLowerCase().includes(q) &&
        !CATEGORY_LABELS[t.category].toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [transactions, searchTerm, typeFilter, categoryFilter, methodFilter, startDate, endDate]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    filtered.forEach((t) => {
      if (t.type === 'income') income += t.amount;
      else expense += t.amount;
    });
    return { income, expense, net: income - expense };
  }, [filtered]);

  const recurringSummary = useMemo(() => {
    let monthlyIncome = 0;
    let monthlyExpense = 0;
    let activeCount = 0;
    recurringTransactions.forEach((r) => {
      if (!r.isActive) return;
      activeCount += 1;
      const monthly = toMonthlyEquivalent(r.amount, r.frequency);
      if (r.type === 'income') monthlyIncome += monthly;
      else monthlyExpense += monthly;
    });
    return { monthlyIncome, monthlyExpense, activeCount };
  }, [recurringTransactions]);

  const openAddModal = (defaultType: TransactionType) => {
    setEditingTx(null);
    setFormType(defaultType);
    setFormCategory(defaultType === 'income' ? 'sales' : 'inventory');
    setFormAmount('');
    setFormMethod('upi');
    setFormDate(todayIso());
    setFormDesc('');
    setMakeRecurring(false);
    setInlineRecTitle('');
    setInlineRecFreq('monthly');
    setInlineRecEndDate('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (tx: Transaction) => {
    setEditingTx(tx);
    setFormType(tx.type);
    setFormCategory(tx.category);
    setFormAmount(String(tx.amount));
    setFormMethod(tx.paymentMethod);
    setFormDate(tx.date);
    setFormDesc(tx.description);
    setMakeRecurring(false);
    setFormError(null);
    setModalOpen(true);
  };

  const openAddRecurringModal = (preset?: (typeof RECURRING_PRESETS)[number]) => {
    setEditingRec(null);
    if (preset) {
      setRecTitle(preset.title);
      setRecType(preset.type);
      setRecCategory(preset.category);
      setRecFreq(preset.frequency);
      setRecMethod(preset.method);
      setRecDesc(preset.description);
    } else {
      setRecTitle('');
      setRecType('expense');
      setRecCategory('rent');
      setRecFreq('monthly');
      setRecMethod('bank_transfer');
      setRecDesc('');
    }
    setRecAmount('');
    const today = todayIso();
    setRecStartDate(today);
    setRecNextRunDate(today);
    setRecEndDate('');
    setRecIsActive(true);
    setRecError(null);
    setRecModalOpen(true);
  };

  const openEditRecurringModal = (rule: RecurringTransaction) => {
    setEditingRec(rule);
    setRecTitle(rule.title);
    setRecType(rule.type);
    setRecAmount(String(rule.amount));
    setRecCategory(rule.category);
    setRecMethod(rule.paymentMethod);
    setRecFreq(rule.frequency);
    setRecStartDate(rule.startDate);
    setRecNextRunDate(rule.nextRunDate);
    setRecEndDate(rule.endDate || '');
    setRecDesc(rule.description);
    setRecIsActive(rule.isActive);
    setRecError(null);
    setRecModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !selectedBusiness) return;

    const parsedAmt = Number(formAmount);
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0 || parsedAmt > 100000000) {
      setFormError('Amount must be a valid positive number up to ₹10,00,00,000.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(formDate)) {
      setFormError('Please select a valid date.');
      return;
    }
    if (!editingTx && makeRecurring && !inlineRecTitle.trim() && !formDesc.trim()) {
      setFormError('Please provide a schedule title or description for this recurring entry.');
      return;
    }
    if (
      !editingTx &&
      makeRecurring &&
      inlineRecEndDate &&
      inlineRecEndDate < formDate
    ) {
      setFormError('End date must be on or after the start date.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      if (editingTx) {
        await updateTransaction({
          ownerUid: firebaseUser.uid,
          businessId: selectedBusiness.id,
          transactionId: editingTx.id,
          type: formType,
          amount: Number(parsedAmt.toFixed(2)),
          category: formCategory,
          paymentMethod: formMethod,
          date: formDate,
          description: formDesc,
        });
      } else if (makeRecurring) {
        const title =
          inlineRecTitle.trim() ||
          formDesc.trim() ||
          `${CATEGORY_LABELS[formCategory]} (${RECURRING_FREQUENCY_LABELS[inlineRecFreq]})`;
        await createRecurringTransaction({
          ownerUid: firebaseUser.uid,
          businessId: selectedBusiness.id,
          title,
          type: formType,
          amount: Number(parsedAmt.toFixed(2)),
          category: formCategory,
          paymentMethod: formMethod,
          frequency: inlineRecFreq,
          startDate: formDate,
          endDate: inlineRecEndDate || undefined,
          description: formDesc,
        });
        setActionMsg(
          `Scheduled ${RECURRING_FREQUENCY_LABELS[inlineRecFreq].toLowerCase()} ${formType} "${title}".`
        );
      } else {
        await addTransaction({
          ownerUid: firebaseUser.uid,
          businessId: selectedBusiness.id,
          type: formType,
          amount: Number(parsedAmt.toFixed(2)),
          category: formCategory,
          paymentMethod: formMethod,
          date: formDate,
          description: formDesc,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save transaction.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !selectedBusiness) return;

    if (!recTitle.trim()) {
      setRecError('Schedule title is required (e.g., Shop Rent or Staff Salaries).');
      return;
    }
    const parsedAmt = Number(recAmount);
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0 || parsedAmt > 100000000) {
      setRecError('Amount must be a valid positive number up to ₹10,00,00,000.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(recStartDate)) {
      setRecError('Please select a valid start date.');
      return;
    }
    if (editingRec && !/^\d{4}-\d{2}-\d{2}$/.test(recNextRunDate)) {
      setRecError('Please select a valid next scheduled date.');
      return;
    }
    if (recEndDate && recEndDate < recStartDate) {
      setRecError('End date must be on or after the start date.');
      return;
    }

    setRecSaving(true);
    setRecError(null);
    try {
      if (editingRec) {
        await updateRecurringTransaction({
          ownerUid: firebaseUser.uid,
          businessId: selectedBusiness.id,
          recurringId: editingRec.id,
          title: recTitle,
          type: recType,
          amount: Number(parsedAmt.toFixed(2)),
          category: recCategory,
          paymentMethod: recMethod,
          frequency: recFreq,
          startDate: recStartDate,
          nextRunDate: recNextRunDate,
          endDate: recEndDate || '',
          description: recDesc,
          isActive: recIsActive,
        });
        setActionMsg(`Updated recurring schedule "${recTitle.trim()}".`);
      } else {
        await createRecurringTransaction({
          ownerUid: firebaseUser.uid,
          businessId: selectedBusiness.id,
          title: recTitle,
          type: recType,
          amount: Number(parsedAmt.toFixed(2)),
          category: recCategory,
          paymentMethod: recMethod,
          frequency: recFreq,
          startDate: recStartDate,
          endDate: recEndDate || undefined,
          description: recDesc,
        });
        setActionMsg(
          `Scheduled ${RECURRING_FREQUENCY_LABELS[recFreq].toLowerCase()} ${recType} "${recTitle.trim()}".`
        );
      }
      setRecModalOpen(false);
    } catch (err) {
      setRecError(err instanceof Error ? err.message : 'Failed to save recurring schedule.');
    } finally {
      setRecSaving(false);
    }
  };

  const handleDelete = async (tx: Transaction) => {
    if (!firebaseUser || !selectedBusiness) return;
    await deleteTransaction({
      ownerUid: firebaseUser.uid,
      businessId: selectedBusiness.id,
      transactionId: tx.id,
      summaryAmount: tx.amount,
    });
    setConfirmDeleteId(null);
  };

  const handleToggleRecActive = async (rule: RecurringTransaction) => {
    if (!selectedBusiness) return;
    await toggleRecurringTransactionActive({
      businessId: selectedBusiness.id,
      recurringId: rule.id,
      isActive: !rule.isActive,
    });
    setActionMsg(
      `${rule.title} schedule ${rule.isActive ? 'paused' : 'resumed'}.`
    );
  };

  const handleTriggerRecNow = async (rule: RecurringTransaction) => {
    setTriggeringRecId(rule.id);
    try {
      const posted = await triggerRecurringOccurrenceNow(rule);
      setActionMsg(
        posted
          ? `Logged "${rule.title}" (${formatINR(rule.amount)}) for ${rule.nextRunDate} and scheduled the next occurrence.`
          : `Occurrence for ${rule.nextRunDate} was already logged; advanced schedule to next cycle.`
      );
    } finally {
      setTriggeringRecId(null);
    }
  };

  const handleDeleteRec = async (rule: RecurringTransaction) => {
    if (!firebaseUser || !selectedBusiness) return;
    await deleteRecurringTransaction({
      ownerUid: firebaseUser.uid,
      businessId: selectedBusiness.id,
      recurringId: rule.id,
      title: rule.title,
    });
    setConfirmDeleteRecId(null);
    setActionMsg(`Removed recurring schedule "${rule.title}".`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101B2B]">
            Transactions Ledger
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Record, edit, filter, and schedule recurring income and expenses automatically
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setQuickBillOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-[#101B2B] text-xs font-medium hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-[#10B981]" />
            Quick Bill (POS)
          </button>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('invoices')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-[#101B2B] text-xs font-medium hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileScan className="w-3.5 h-3.5 text-[#10B981]" />
              Scan & Verify Invoice
            </button>
          )}
          <button
            type="button"
            onClick={() => openAddRecurringModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-[#101B2B] text-xs font-medium hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Repeat className="w-3.5 h-3.5 text-[#10B981]" />
            Schedule Recurring
          </button>
          <button
            type="button"
            onClick={() => openAddModal('income')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#10B981] text-white text-xs font-medium hover:bg-emerald-600 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Income
          </button>
          <button
            type="button"
            onClick={() => openAddModal('expense')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#101B2B] text-white text-xs font-medium hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Expense
          </button>
        </div>
      </div>

      {autoLoggedCount > 0 && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-[#10B981] shrink-0" />
            <span>
              Automatically logged{' '}
              <span className="font-semibold">
                {autoLoggedCount} scheduled recurring{' '}
                {autoLoggedCount === 1 ? 'transaction' : 'transactions'}
              </span>{' '}
              due up to today.
            </span>
          </div>
          <button
            type="button"
            onClick={dismissAutoLoggedNotice}
            aria-label="Dismiss notice"
            className="p-1 rounded text-emerald-700 hover:bg-emerald-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {actionMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
            <span>{actionMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionMsg(null)}
            aria-label="Dismiss status message"
            className="p-1 rounded text-emerald-700 hover:bg-emerald-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Section Switcher: Ledger vs Recurring Schedules */}
      <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl">
        <button
          type="button"
          onClick={() => setActiveTab('ledger')}
          className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'ledger'
              ? 'bg-[#101B2B] text-white'
              : 'text-slate-600 hover:text-[#101B2B]'
          }`}
        >
          Ledger Entries ({transactions.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('recurring')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'recurring'
              ? 'bg-[#101B2B] text-white'
              : 'text-slate-600 hover:text-[#101B2B]'
          }`}
        >
          <Repeat className="w-3.5 h-3.5" />
          Recurring Schedules ({recurringTransactions.length})
        </button>
      </div>

      {activeTab === 'ledger' ? (
        <>
          {/* Filtered Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
              <div className="text-xs text-slate-500">Filtered Income</div>
              <div className="mt-1 font-mono-tabular text-xl font-bold text-emerald-700">
                {formatINR(totals.income)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
              <div className="text-xs text-slate-500">Filtered Expenses</div>
              <div className="mt-1 font-mono-tabular text-xl font-bold text-[#101B2B]">
                {formatINR(totals.expense)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
              <div className="text-xs text-slate-500">Net Cashflow ({filtered.length} entries)</div>
              <div
                className={`mt-1 font-mono-tabular text-xl font-bold ${
                  totals.net >= 0 ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {formatINR(totals.net)}
              </div>
            </div>
          </div>

          {/* Filters Toolbar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="relative lg:col-span-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search description or category..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | TransactionType)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#10B981]"
            >
              <option value="all">All Types</option>
              <option value="income">Income Only</option>
              <option value="expense">Expense Only</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#10B981]"
            >
              <option value="all">All Categories</option>
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#10B981]"
            >
              <option value="all">All Payment Methods</option>
              {Object.entries(PAYMENT_METHOD_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5">
              <input
                type="date"
                aria-label="Start date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-2 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none"
              />
              <input
                type="date"
                aria-label="End date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-2 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none"
              />
            </div>
          </div>

          {/* Ledger Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-500">Loading ledger...</div>
            ) : filtered.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-[#101B2B]">No transactions found</p>
                <p className="text-xs text-slate-500 mt-1">
                  Record your first sale or business expense to build your financial ledger.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-500">
                      <th className="py-3 px-5">Date</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Method</th>
                      <th className="py-3 px-4">Description</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filtered.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5 font-mono-tabular text-slate-600 whitespace-nowrap">
                          {tx.date}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-medium">
                          <span className={tx.type === 'income' ? 'text-emerald-700' : 'text-rose-700'}>
                            {tx.type === 'income' ? 'Income' : 'Expense'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                          {CATEGORY_LABELS[tx.category]}
                        </td>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          {PAYMENT_METHOD_LABELS[tx.paymentMethod]}
                        </td>
                        <td className="py-3 px-4 text-[#101B2B] max-w-[260px] truncate">
                          <span className="truncate">{tx.description || '—'}</span>
                          {tx.recurringId && (
                            <span className="ml-2 text-[11px] text-[#10B981] font-medium">
                              · Scheduled
                            </span>
                          )}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono-tabular font-semibold whitespace-nowrap ${
                            tx.type === 'income' ? 'text-emerald-700' : 'text-[#101B2B]'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : '-'}
                          {formatINR(tx.amount)}
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          {confirmDeleteId === tx.id ? (
                            <span className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleDelete(tx)}
                                className="text-red-600 font-semibold hover:underline cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-slate-500 hover:underline cursor-pointer"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openEditModal(tx)}
                                aria-label="Edit transaction"
                                className="p-1.5 rounded-md text-slate-500 hover:text-[#101B2B] hover:bg-slate-100 cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(tx.id)}
                                aria-label="Delete transaction"
                                className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          {/* Recurring Impact Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
              <div className="text-xs text-slate-500">Est. Monthly Recurring Income</div>
              <div className="mt-1 font-mono-tabular text-xl font-bold text-emerald-700">
                {formatINR(recurringSummary.monthlyIncome)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
              <div className="text-xs text-slate-500">Est. Monthly Fixed Expenses</div>
              <div className="mt-1 font-mono-tabular text-xl font-bold text-[#101B2B]">
                {formatINR(recurringSummary.monthlyExpense)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
              <div className="text-xs text-slate-500">Active Schedules</div>
              <div className="mt-1 font-mono-tabular text-xl font-bold text-[#101B2B]">
                {recurringSummary.activeCount} / {recurringTransactions.length}
              </div>
            </div>
          </div>

          {/* Recurring Schedules Table / Quick Templates */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#101B2B]">
                  Automated Income & Expense Schedules
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Due occurrences log automatically when you open SmartKhata AI, or click Log Now to post early
                </p>
              </div>
              <button
                type="button"
                onClick={() => openAddRecurringModal()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#10B981] text-white text-xs font-medium hover:bg-emerald-600 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                New Schedule
              </button>
            </div>

            {recurringTransactions.length === 0 ? (
              <div className="p-8 space-y-5 text-center">
                <div>
                  <Repeat className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-medium text-[#101B2B]">
                    No recurring transactions scheduled yet
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Automate monthly shop rent, salaries, software subscriptions, or client retainers.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {RECURRING_PRESETS.map((preset) => (
                    <button
                      key={preset.title}
                      type="button"
                      onClick={() => openAddRecurringModal(preset)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-[#101B2B] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#10B981]" />
                      {preset.title}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-500">
                      <th className="py-3 px-5">Schedule</th>
                      <th className="py-3 px-4">Type & Category</th>
                      <th className="py-3 px-4">Frequency</th>
                      <th className="py-3 px-4">Next Run</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {recurringTransactions.map((rule) => (
                      <tr key={rule.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5 max-w-[240px]">
                          <div className="font-semibold text-[#101B2B] truncate">
                            {rule.title}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {rule.description || PAYMENT_METHOD_LABELS[rule.paymentMethod]}
                            {rule.totalLoggedCount > 0
                              ? ` · Logged ${rule.totalLoggedCount}×`
                              : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`font-medium ${
                              rule.type === 'income' ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {rule.type === 'income' ? 'Income' : 'Expense'}
                          </span>
                          <span className="text-slate-400 mx-1">·</span>
                          <span className="text-slate-700">{CATEGORY_LABELS[rule.category]}</span>
                        </td>
                        <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                          {RECURRING_FREQUENCY_LABELS[rule.frequency]}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-mono-tabular text-[#101B2B]">
                            {rule.nextRunDate}
                          </div>
                          {rule.lastRunDate && (
                            <div className="text-[11px] text-slate-400 font-mono-tabular">
                              Last: {rule.lastRunDate}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`text-xs font-medium ${
                              rule.isActive ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          >
                            {rule.isActive ? 'Active' : 'Paused'}
                          </span>
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono-tabular font-semibold whitespace-nowrap ${
                            rule.type === 'income' ? 'text-emerald-700' : 'text-[#101B2B]'
                          }`}
                        >
                          {rule.type === 'income' ? '+' : '-'}
                          {formatINR(rule.amount)}
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          {confirmDeleteRecId === rule.id ? (
                            <span className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleDeleteRec(rule)}
                                className="text-red-600 font-semibold hover:underline cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRecId(null)}
                                className="text-slate-500 hover:underline cursor-pointer"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={triggeringRecId === rule.id}
                                onClick={() => handleTriggerRecNow(rule)}
                                title="Log next occurrence immediately"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 text-[11px] font-medium text-[#101B2B] hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                              >
                                <RefreshCw
                                  className={`w-3 h-3 text-[#10B981] ${
                                    triggeringRecId === rule.id ? 'animate-spin' : ''
                                  }`}
                                />
                                Log Now
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleRecActive(rule)}
                                title={rule.isActive ? 'Pause schedule' : 'Resume schedule'}
                                aria-label={rule.isActive ? 'Pause schedule' : 'Resume schedule'}
                                className="p-1.5 rounded-md text-slate-500 hover:text-[#101B2B] hover:bg-slate-100 cursor-pointer"
                              >
                                {rule.isActive ? (
                                  <Pause className="w-3.5 h-3.5" />
                                ) : (
                                  <Play className="w-3.5 h-3.5 text-[#10B981]" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditRecurringModal(rule)}
                                aria-label="Edit recurring schedule"
                                className="p-1.5 rounded-md text-slate-500 hover:text-[#101B2B] hover:bg-slate-100 cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRecId(rule.id)}
                                aria-label="Delete recurring schedule"
                                className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Add/Edit Transaction Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#101B2B]">
                {editingTx
                  ? 'Edit Transaction'
                  : formType === 'income'
                  ? 'Add Income'
                  : 'Add Expense'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-[#101B2B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setFormType('income');
                    setFormCategory('sales');
                  }}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    formType === 'income' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Income
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormType('expense');
                    setFormCategory('inventory');
                  }}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    formType === 'expense' ? 'bg-white text-[#101B2B] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Expense
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Amount (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="100000000"
                    required
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 font-mono-tabular focus:outline-none focus:border-[#10B981]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {makeRecurring ? 'Start Date *' : 'Date *'}
                  </label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category *
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as TransactionCategory)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#10B981]"
                  >
                    {(formType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => (
                      <option key={c} value={c}>
                        {CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Payment Method *
                  </label>
                  <select
                    value={formMethod}
                    onChange={(e) => setFormMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#10B981]"
                  >
                    {Object.entries(PAYMENT_METHOD_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Description / Notes
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="e.g., Supplier payment or monthly shop rent"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                />
              </div>

              {!editingTx && (
                <div className="pt-2 border-t border-slate-100 space-y-3">
                  <label className="flex items-center gap-2 text-xs font-medium text-[#101B2B] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={makeRecurring}
                      onChange={(e) => setMakeRecurring(e.target.checked)}
                      className="rounded border-slate-300 text-[#10B981] focus:ring-[#10B981]"
                    />
                    <Repeat className="w-3.5 h-3.5 text-[#10B981]" />
                    Make this a recurring scheduled transaction
                  </label>

                  {makeRecurring && (
                    <div className="space-y-3 pt-1">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Schedule Title *
                        </label>
                        <input
                          type="text"
                          maxLength={120}
                          value={inlineRecTitle}
                          onChange={(e) => setInlineRecTitle(e.target.value)}
                          placeholder="e.g., Monthly Office Rent"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Frequency
                          </label>
                          <select
                            value={inlineRecFreq}
                            onChange={(e) =>
                              setInlineRecFreq(e.target.value as RecurringFrequency)
                            }
                            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#10B981]"
                          >
                            {Object.entries(RECURRING_FREQUENCY_LABELS).map(([k, label]) => (
                              <option key={k} value={k}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            End Date (Optional)
                          </label>
                          <input
                            type="date"
                            value={inlineRecEndDate}
                            onChange={(e) => setInlineRecEndDate(e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#101B2B] text-white text-xs font-medium hover:bg-slate-800 cursor-pointer disabled:opacity-60"
                >
                  {saving
                    ? 'Saving...'
                    : editingTx
                    ? 'Update Entry'
                    : makeRecurring
                    ? 'Create Schedule'
                    : 'Save Transaction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add/Edit Recurring Schedule Modal */}
      {recModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#101B2B]">
                {editingRec ? 'Edit Recurring Schedule' : 'Schedule Recurring Entry'}
              </h2>
              <button
                type="button"
                onClick={() => setRecModalOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-[#101B2B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {recError && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {recError}
              </div>
            )}

            <form onSubmit={handleSaveRecurring} className="space-y-4">
              <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setRecType('income');
                    setRecCategory('sales');
                  }}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    recType === 'income' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Recurring Income
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRecType('expense');
                    setRecCategory('rent');
                  }}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    recType === 'expense' ? 'bg-white text-[#101B2B] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Recurring Expense
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Schedule Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={recTitle}
                  onChange={(e) => setRecTitle(e.target.value)}
                  placeholder="e.g., Shop Rent, Staff Salaries, Broadband"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Amount (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="100000000"
                    required
                    value={recAmount}
                    onChange={(e) => setRecAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 font-mono-tabular focus:outline-none focus:border-[#10B981]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Frequency *
                  </label>
                  <select
                    value={recFreq}
                    onChange={(e) => setRecFreq(e.target.value as RecurringFrequency)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#10B981]"
                  >
                    {Object.entries(RECURRING_FREQUENCY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category *
                  </label>
                  <select
                    value={recCategory}
                    onChange={(e) => setRecCategory(e.target.value as TransactionCategory)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#10B981]"
                  >
                    {(recType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => (
                      <option key={c} value={c}>
                        {CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Payment Method *
                  </label>
                  <select
                    value={recMethod}
                    onChange={(e) => setRecMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#10B981]"
                  >
                    {Object.entries(PAYMENT_METHOD_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Start Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={recStartDate}
                    onChange={(e) => {
                      setRecStartDate(e.target.value);
                      if (!editingRec) setRecNextRunDate(e.target.value);
                    }}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    End Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={recEndDate}
                    onChange={(e) => setRecEndDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                  />
                </div>
              </div>

              {editingRec && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Next Scheduled Run *
                    </label>
                    <input
                      type="date"
                      required
                      value={recNextRunDate}
                      onChange={(e) => setRecNextRunDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                    />
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="flex items-center gap-2 text-xs font-medium text-[#101B2B] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={recIsActive}
                        onChange={(e) => setRecIsActive(e.target.checked)}
                        className="rounded border-slate-300 text-[#10B981] focus:ring-[#10B981]"
                      />
                      Schedule Active
                    </label>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={recDesc}
                  onChange={(e) => setRecDesc(e.target.value)}
                  placeholder="e.g., Paid on the 1st of every month"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRecModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={recSaving}
                  className="px-4 py-2 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-emerald-600 cursor-pointer disabled:opacity-60"
                >
                  {recSaving
                    ? 'Saving...'
                    : editingRec
                    ? 'Update Schedule'
                    : 'Activate Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <QuickBillModal
        open={quickBillOpen}
        onClose={() => setQuickBillOpen(false)}
        onManageInventory={onNavigate ? () => onNavigate('inventory') : undefined}
      />
    </div>
  );
};
