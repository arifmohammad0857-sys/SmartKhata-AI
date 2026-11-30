import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit2,
  MessageSquare,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBusinessData } from '../context/BusinessDataContext';
import { formatINR, todayIso } from '../lib/formatters';
import {
  addKhataEntry,
  createCustomer,
  deleteCustomer,
  updateCustomer,
} from '../services/firestoreService';
import { Customer, PAYMENT_METHOD_LABELS, PaymentMethod } from '../types';

export const DigitalKhataView: React.FC = () => {
  const { firebaseUser, selectedBusiness } = useAuth();
  const { customers, khataEntries, loading } = useBusinessData();

  const [search, setSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Customer Modal
  const [custModalOpen, setCustModalOpen] = useState(false);
  const [editingCust, setEditingCust] = useState<Customer | null>(null);
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [custError, setCustError] = useState<string | null>(null);
  const [savingCust, setSavingCust] = useState(false);

  // Credit / Repayment Entry Modal
  const [entryModalType, setEntryModalType] = useState<'credit' | 'repayment' | null>(null);
  const [entryAmount, setEntryAmount] = useState('');
  const [entryDate, setEntryDate] = useState(todayIso());
  const [entryMethod, setEntryMethod] = useState<PaymentMethod>('upi');
  const [entryNotes, setEntryNotes] = useState('');
  const [recordAsIncome, setRecordAsIncome] = useState(true);
  const [entryError, setEntryError] = useState<string | null>(null);
  const [savingEntry, setSavingEntry] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    );
  }, [customers, search]);

  const activeCustomer = useMemo(() => {
    if (selectedCustomerId) {
      const found = customers.find((c) => c.id === selectedCustomerId);
      if (found) return found;
    }
    return filteredCustomers[0] ?? null;
  }, [customers, filteredCustomers, selectedCustomerId]);

  const customerStatement = useMemo(() => {
    if (!activeCustomer) return [];
    const entries = khataEntries.filter((e) => e.customerId === activeCustomer.id);
    // Calculate derived balance chronologically
    const asc = [...entries].sort((a, b) => a.date.localeCompare(b.date));
    let running = 0;
    const withBalance = asc.map((e) => {
      running += e.type === 'credit' ? e.amount : -e.amount;
      return { ...e, runningBalance: Number(running.toFixed(2)) };
    });
    return withBalance.reverse();
  }, [activeCustomer, khataEntries]);

  const totals = useMemo(() => {
    const totalReceivable = customers.reduce(
      (s, c) => s + Math.max(0, c.outstandingBalance),
      0
    );
    const totalCredit = customers.reduce((s, c) => s + c.totalCredit, 0);
    const totalRepaid = customers.reduce((s, c) => s + c.totalRepaid, 0);
    return { totalReceivable, totalCredit, totalRepaid };
  }, [customers]);

  const openAddCustomer = () => {
    setEditingCust(null);
    setCName('');
    setCPhone('');
    setCEmail('');
    setCAddress('');
    setCustError(null);
    setCustModalOpen(true);
  };

  const openEditCustomer = (c: Customer) => {
    setEditingCust(c);
    setCName(c.name);
    setCPhone(c.phone);
    setCEmail(c.email || '');
    setCAddress(c.address || '');
    setCustError(null);
    setCustModalOpen(true);
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !selectedBusiness) return;
    if (!cName.trim()) {
      setCustError('Customer name is required.');
      return;
    }
    setSavingCust(true);
    setCustError(null);
    try {
      if (editingCust) {
        await updateCustomer({
          businessId: selectedBusiness.id,
          customerId: editingCust.id,
          name: cName,
          phone: cPhone,
          email: cEmail,
          address: cAddress,
        });
      } else {
        const newId = await createCustomer({
          ownerUid: firebaseUser.uid,
          businessId: selectedBusiness.id,
          name: cName,
          phone: cPhone,
          email: cEmail,
          address: cAddress,
        });
        setSelectedCustomerId(newId);
      }
      setCustModalOpen(false);
    } catch (err) {
      setCustError(err instanceof Error ? err.message : 'Failed to save customer.');
    } finally {
      setSavingCust(false);
    }
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !selectedBusiness || !activeCustomer || !entryModalType) return;

    const amt = Number(entryAmount);
    if (!Number.isFinite(amt) || amt <= 0 || amt > 100000000) {
      setEntryError('Please enter a valid positive amount.');
      return;
    }

    setSavingEntry(true);
    setEntryError(null);
    try {
      await addKhataEntry({
        ownerUid: firebaseUser.uid,
        businessId: selectedBusiness.id,
        customer: activeCustomer,
        type: entryModalType,
        amount: Number(amt.toFixed(2)),
        date: entryDate,
        paymentMethod: entryModalType === 'credit' ? 'credit' : entryMethod,
        notes: entryNotes,
        recordRepaymentAsIncome: entryModalType === 'repayment' && recordAsIncome,
      });
      setEntryModalType(null);
      setEntryAmount('');
      setEntryNotes('');
    } catch (err) {
      setEntryError(err instanceof Error ? err.message : 'Failed to save Khata entry.');
    } finally {
      setSavingEntry(false);
    }
  };

  const handleCopyReminder = async (c: Customer) => {
    const bizName = selectedBusiness?.name || 'SmartKhata AI Merchant';
    const message = `Namaste ${c.name}, a gentle payment reminder from ${bizName}. Your current Khata balance due is ${formatINR(c.outstandingBalance)}. Please settle via UPI or cash at your convenience. Thank you!`;
    try {
      await navigator.clipboard.writeText(message);
      setCopiedId(c.id);
      setTimeout(() => setCopiedId(null), 2500);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101B2B]">
            Digital Khata
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Track customer credit, record repayments, view running statements, and send reminders
          </p>
        </div>
        <button
          type="button"
          onClick={openAddCustomer}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#101B2B] text-white text-xs font-medium hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
        >
          <UserPlus className="w-3.5 h-3.5" />
          Add Customer
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
          <div className="text-xs text-slate-500">Outstanding Receivables</div>
          <div className="mt-1 font-mono-tabular text-xl font-bold text-amber-700">
            {formatINR(totals.totalReceivable)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
          <div className="text-xs text-slate-500">Total Credit Extended</div>
          <div className="mt-1 font-mono-tabular text-xl font-bold text-[#101B2B]">
            {formatINR(totals.totalCredit)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
          <div className="text-xs text-slate-500">Total Repayments Collected</div>
          <div className="mt-1 font-mono-tabular text-xl font-bold text-emerald-700">
            {formatINR(totals.totalRepaid)}
          </div>
        </div>
      </div>

      {/* Main Split View: Customer Directory + Customer Statement */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Customer List */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="p-4 border-b border-slate-100">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer by name or phone..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
              />
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500">Loading customers...</div>
          ) : filteredCustomers.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-[#101B2B]">No customers found</p>
              <p className="text-xs text-slate-500 mt-1">
                Add your first customer to start managing Udhar / Khata balances.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {filteredCustomers.map((c) => {
                const isSelected = activeCustomer?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCustomerId(c.id)}
                    className={`w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected ? 'bg-slate-100/90' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#101B2B] truncate">
                        {c.name}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {c.phone || 'No phone'} {c.lastActivityDate ? `· ${c.lastActivityDate}` : ''}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`font-mono-tabular text-sm font-bold ${
                          c.outstandingBalance > 0 ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatINR(c.outstandingBalance)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {c.outstandingBalance > 0 ? 'You will get' : 'Settled'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Customer Statement */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          {!activeCustomer ? (
            <div className="p-12 text-center text-xs text-slate-500">
              Select a customer from the left to inspect their Khata statement or record payments.
            </div>
          ) : (
            <>
              <div className="p-5 border-b border-slate-100 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#101B2B]">
                      {activeCustomer.name}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {activeCustomer.phone || 'No phone'}
                      {activeCustomer.address ? ` · ${activeCustomer.address}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditCustomer(activeCustomer)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                      aria-label="Edit customer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    {confirmDeleteId === activeCustomer.id ? (
                      <div className="inline-flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={async () => {
                            if (!firebaseUser || !selectedBusiness) return;
                            await deleteCustomer({
                              ownerUid: firebaseUser.uid,
                              businessId: selectedBusiness.id,
                              customerId: activeCustomer.id,
                              customerName: activeCustomer.name,
                            });
                            setConfirmDeleteId(null);
                            setSelectedCustomerId(null);
                          }}
                          className="text-red-600 font-semibold hover:underline cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-slate-500 hover:underline cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(activeCustomer.id)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        aria-label="Delete customer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div>
                    <span className="text-xs text-slate-500">Current Balance Due: </span>
                    <span
                      className={`font-mono-tabular text-lg font-bold ${
                        activeCustomer.outstandingBalance > 0 ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatINR(activeCustomer.outstandingBalance)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEntryModalType('credit');
                        setEntryAmount('');
                        setEntryDate(todayIso());
                        setEntryNotes('');
                        setEntryError(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#101B2B] text-white text-xs font-medium hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Give Credit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEntryModalType('repayment');
                        setEntryAmount('');
                        setEntryDate(todayIso());
                        setEntryMethod('upi');
                        setEntryNotes('');
                        setEntryError(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#10B981] text-white text-xs font-medium hover:bg-emerald-600 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Record Repayment
                    </button>
                    {activeCustomer.outstandingBalance > 0 && (
                      <button
                        type="button"
                        onClick={() => handleCopyReminder(activeCustomer)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        {copiedId === activeCustomer.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#10B981]" />
                            Reminder Copied
                          </>
                        ) : (
                          <>
                            <MessageSquare className="w-3.5 h-3.5 text-[#10B981]" />
                            Copy Reminder
                            <Copy className="w-3 h-3 text-slate-400" />
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Statement Table */}
              <div className="flex-1 overflow-x-auto">
                {customerStatement.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No credit or repayment entries recorded for {activeCustomer.name} yet.
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-500">
                        <th className="py-2.5 px-5">Date</th>
                        <th className="py-2.5 px-4">Entry</th>
                        <th className="py-2.5 px-4">Notes</th>
                        <th className="py-2.5 px-4 text-right">Amount</th>
                        <th className="py-2.5 px-5 text-right">Running Due</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {customerStatement.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-5 font-mono-tabular text-slate-600 whitespace-nowrap">
                            {row.date}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap font-medium">
                            <span
                              className={
                                row.type === 'credit' ? 'text-amber-700' : 'text-emerald-700'
                              }
                            >
                              {row.type === 'credit'
                                ? 'Credit Given'
                                : `Repaid (${PAYMENT_METHOD_LABELS[row.paymentMethod]})`}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-600 max-w-[200px] truncate">
                            {row.notes || '—'}
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-mono-tabular font-semibold whitespace-nowrap ${
                              row.type === 'credit' ? 'text-amber-700' : 'text-emerald-700'
                            }`}
                          >
                            {row.type === 'credit' ? '+' : '-'}
                            {formatINR(row.amount)}
                          </td>
                          <td className="py-3 px-5 text-right font-mono-tabular text-[#101B2B] whitespace-nowrap">
                            {formatINR(row.runningBalance)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add/Edit Customer Modal */}
      {custModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#101B2B]">
                {editingCust ? 'Edit Customer' : 'Add Khata Customer'}
              </h2>
              <button
                type="button"
                onClick={() => setCustModalOpen(false)}
                className="p-1 text-slate-400 hover:text-[#101B2B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {custError && (
              <div className="mb-3 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {custError}
              </div>
            )}
            <form onSubmit={handleSaveCustomer} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Customer / Shop Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  maxLength={25}
                  value={cPhone}
                  onChange={(e) => setCPhone(e.target.value)}
                  placeholder="+91 98..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email (Optional)
                </label>
                <input
                  type="email"
                  maxLength={180}
                  value={cEmail}
                  onChange={(e) => setCEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Address (Optional)
                </label>
                <input
                  type="text"
                  maxLength={250}
                  value={cAddress}
                  onChange={(e) => setCAddress(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCustModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCust}
                  className="px-4 py-2 rounded-lg bg-[#101B2B] text-white text-xs font-medium hover:bg-slate-800 cursor-pointer disabled:opacity-60"
                >
                  {savingCust ? 'Saving...' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Credit / Repayment Entry Modal */}
      {entryModalType && activeCustomer && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#101B2B]">
                {entryModalType === 'credit'
                  ? `Give Credit — ${activeCustomer.name}`
                  : `Record Repayment — ${activeCustomer.name}`}
              </h2>
              <button
                type="button"
                onClick={() => setEntryModalType(null)}
                className="p-1 text-slate-400 hover:text-[#101B2B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {entryError && (
              <div className="mb-3 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {entryError}
              </div>
            )}
            <form onSubmit={handleSaveEntry} className="space-y-3.5">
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
                    value={entryAmount}
                    onChange={(e) => setEntryAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 font-mono-tabular focus:outline-none focus:border-[#10B981]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                  />
                </div>
              </div>

              {entryModalType === 'repayment' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Payment Method
                    </label>
                    <select
                      value={entryMethod}
                      onChange={(e) => setEntryMethod(e.target.value as PaymentMethod)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="upi">UPI</option>
                      <option value="cash">Cash</option>
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="card">Card</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recordAsIncome}
                      onChange={(e) => setRecordAsIncome(e.target.checked)}
                    />
                    Also log this repayment in the Transactions income ledger
                  </label>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Notes / Bill Reference
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={entryNotes}
                  onChange={(e) => setEntryNotes(e.target.value)}
                  placeholder="e.g., Grocery supply or GPay settlement"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEntryModalType(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEntry}
                  className={`px-4 py-2 rounded-lg text-white text-xs font-medium cursor-pointer disabled:opacity-60 ${
                    entryModalType === 'credit'
                      ? 'bg-[#101B2B] hover:bg-slate-800'
                      : 'bg-[#10B981] hover:bg-emerald-600'
                  }`}
                >
                  {savingEntry ? 'Saving...' : 'Save Khata Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
