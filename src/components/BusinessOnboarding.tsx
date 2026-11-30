import React, { useState } from 'react';
import { ArrowRight, Building2, Database, LogOut, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { createBusiness, seedDemoBusiness } from '../services/firestoreService';
import { Logo } from './Logo';

const BUSINESS_CATEGORIES = [
  'Retail & Kirana',
  'Wholesale & Distribution',
  'Pharmacy & Healthcare',
  'Apparel & Textiles',
  'Electronics & Hardware',
  'Food & Beverage',
  'Services & Consulting',
  'Manufacturing & Trading',
];

interface BusinessOnboardingProps {
  onCancel?: () => void;
  isModal?: boolean;
}

export const BusinessOnboarding: React.FC<BusinessOnboardingProps> = ({
  onCancel,
  isModal = false,
}) => {
  const { firebaseUser, setSelectedBusinessId, logout } = useAuth();
  const [name, setName] = useState('');
  const [category, setCategory] = useState(BUSINESS_CATEGORIES[0]);
  const [gstin, setGstin] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    if (!name.trim()) {
      setError('Business name is required.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const bizId = await createBusiness({
        ownerUid: firebaseUser.uid,
        name,
        category,
        gstin,
        phone,
        address,
      });
      setSelectedBusinessId(bizId);
      onCancel?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create business workspace.');
    } finally {
      setBusy(false);
    }
  };

  const handleLaunchDemo = async () => {
    if (!firebaseUser) return;
    setError(null);
    setDemoBusy(true);
    try {
      const bizId = await seedDemoBusiness(firebaseUser.uid);
      setSelectedBusinessId(bizId);
      onCancel?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to seed demo workspace.');
    } finally {
      setDemoBusy(false);
    }
  };

  const content = (
    <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl p-7 sm:p-8">
      <div className="flex items-center justify-between gap-4">
        <Logo variant="dark" />
        {!isModal ? (
          <button
            type="button"
            onClick={() => logout()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#101B2B] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        ) : (
          <button
            type="button"
            onClick={onCancel}
            className="text-xs font-medium text-slate-500 hover:text-[#101B2B] cursor-pointer"
          >
            Cancel
          </button>
        )}
      </div>

      <div className="mt-6">
        <h1 className="font-display text-2xl font-bold text-[#101B2B]">
          Set up your business ledger
        </h1>
        <p className="text-sm text-slate-600 mt-1.5">
          Create a real business workspace starting from zero, or launch an isolated demo workspace for presentation and testing.
        </p>
      </div>

      {error && (
        <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleCreate} className="mt-6 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Business Name *
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Vardhman Traders"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Industry Category *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#10B981]"
            >
              {BUSINESS_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              GSTIN (Optional)
            </label>
            <input
              type="text"
              maxLength={20}
              value={gstin}
              onChange={(e) => setGstin(e.target.value.toUpperCase())}
              placeholder="27AABCU9603R1ZM"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981] font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Business Phone (Optional)
            </label>
            <input
              type="tel"
              maxLength={25}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Shop / Office Address (Optional)
          </label>
          <input
            type="text"
            maxLength={250}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Street, Area, City, State"
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
          />
        </div>

        <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <button
            type="submit"
            disabled={busy || demoBusy}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#101B2B] text-white text-sm font-medium hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Building2 className="w-4 h-4" />
            {busy ? 'Creating Workspace...' : 'Create Clean Business'}
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={busy || demoBusy}
            onClick={handleLaunchDemo}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm font-medium hover:bg-emerald-100 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Database className="w-4 h-4 text-[#10B981]" />
            {demoBusy ? 'Loading Demo Records...' : 'Launch Demo Business (Sample Data)'}
          </button>
        </div>
      </form>

      <div className="mt-6 pt-5 border-t border-slate-100 flex items-start gap-2.5 text-xs text-slate-500">
        <Sparkles className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
        <span>
          Demo workspaces are clearly labeled and stored separately from your real business books. You can switch or delete workspaces anytime.
        </span>
      </div>
    </div>
  );

  if (isModal) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto">
        {content}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-6">
      {content}
    </div>
  );
};
