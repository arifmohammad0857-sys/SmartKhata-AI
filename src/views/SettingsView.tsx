import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, Languages, Shield, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBusinessData } from '../context/BusinessDataContext';
import { useI18n } from '../context/I18nContext';
import { SUPPORTED_LANGUAGES } from '../i18n/translations';
import {
  deleteBusinessWorkspace,
  updateBusinessProfile,
  updateUserProfile,
} from '../services/firestoreService';

export const SettingsView: React.FC = () => {
  const { firebaseUser, userProfile, selectedBusiness, setSelectedBusinessId } = useAuth();
  const { auditLogs } = useBusinessData();
  const { language, setLanguage, dict } = useI18n();

  const [displayName, setDisplayName] = useState(userProfile?.displayName || '');
  const [userPhone, setUserPhone] = useState(userProfile?.phone || '');
  const [savingUser, setSavingUser] = useState(false);

  const [bizName, setBizName] = useState(selectedBusiness?.name || '');
  const [bizCategory, setBizCategory] = useState(selectedBusiness?.category || '');
  const [bizGstin, setBizGstin] = useState(selectedBusiness?.gstin || '');
  const [bizPhone, setBizPhone] = useState(selectedBusiness?.phone || '');
  const [bizAddress, setBizAddress] = useState(selectedBusiness?.address || '');
  const [bizUpiId, setBizUpiId] = useState(selectedBusiness?.upiId || '');
  const [savingBiz, setSavingBiz] = useState(false);
  const [confirmDeleteBiz, setConfirmDeleteBiz] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(userProfile?.displayName || '');
    setUserPhone(userProfile?.phone || '');
  }, [userProfile]);

  useEffect(() => {
    setBizName(selectedBusiness?.name || '');
    setBizCategory(selectedBusiness?.category || '');
    setBizGstin(selectedBusiness?.gstin || '');
    setBizPhone(selectedBusiness?.phone || '');
    setBizAddress(selectedBusiness?.address || '');
    setBizUpiId(selectedBusiness?.upiId || '');
    setConfirmDeleteBiz(false);
  }, [selectedBusiness]);

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    if (!displayName.trim()) {
      setError('Display name cannot be empty.');
      return;
    }
    setSavingUser(true);
    setError(null);
    setNotice(null);
    try {
      await updateUserProfile(firebaseUser.uid, { displayName, phone: userPhone });
      setNotice('User profile updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user profile.');
    } finally {
      setSavingUser(false);
    }
  };

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !selectedBusiness) return;
    if (!bizName.trim()) {
      setError('Business name cannot be empty.');
      return;
    }
    setSavingBiz(true);
    setError(null);
    setNotice(null);
    try {
      await updateBusinessProfile(selectedBusiness.id, firebaseUser.uid, {
        name: bizName,
        category: bizCategory,
        gstin: bizGstin,
        phone: bizPhone,
        address: bizAddress,
        upiId: bizUpiId,
      });
      setNotice('Business workspace profile updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update business profile.');
    } finally {
      setSavingBiz(false);
    }
  };

  const handleDeleteBusiness = async () => {
    if (!selectedBusiness) return;
    try {
      await deleteBusinessWorkspace(selectedBusiness.id);
      setSelectedBusinessId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete business workspace.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#101B2B]">
          Settings & Security Audit Log
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Manage your user account, active business profile, display language, and review financial audit logs
        </p>
      </div>

      {/* Display Language Selection */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <Languages className="w-4 h-4 text-[#10B981] shrink-0" />
            <div>
              <h2 className="font-display text-base font-semibold text-[#101B2B]">
                {dict.settingsLanguage.title}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">{dict.settingsLanguage.subtitle}</p>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
          {SUPPORTED_LANGUAGES.map((opt) => {
            const active = opt.code === language;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => setLanguage(opt.code)}
                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[#10B981] bg-emerald-50/70 text-[#101B2B]'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{opt.nativeLabel}</div>
                  <div className="text-[11px] text-slate-500 truncate">{opt.englishLabel}</div>
                </div>
                {active && <Check className="w-4 h-4 text-[#10B981] shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* User Profile */}
        <form
          onSubmit={handleSaveUser}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <h2 className="font-display text-base font-semibold text-[#101B2B]">
            User Account Profile
          </h2>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Email Address
            </label>
            <input
              type="email"
              disabled
              value={firebaseUser?.email || ''}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50 text-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Full Name *
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Personal Phone
            </label>
            <input
              type="tel"
              maxLength={25}
              value={userPhone}
              onChange={(e) => setUserPhone(e.target.value)}
              placeholder="+91 98..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
            />
          </div>
          <button
            type="submit"
            disabled={savingUser}
            className="px-4 py-2 rounded-lg bg-[#101B2B] text-white text-xs font-medium hover:bg-slate-800 cursor-pointer disabled:opacity-60"
          >
            {savingUser ? 'Saving...' : 'Save User Profile'}
          </button>
        </form>

        {/* Business Profile */}
        {selectedBusiness && (
          <form
            onSubmit={handleSaveBusiness}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#101B2B]">
                Business Workspace Profile
              </h2>
              <span className="text-xs text-slate-500">
                {selectedBusiness.isDemo ? 'Demo Workspace' : 'Live Workspace'}
              </span>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Business Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={bizName}
                  onChange={(e) => setBizName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Category *
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={bizCategory}
                  onChange={(e) => setBizCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                />
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  GSTIN
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={bizGstin}
                  onChange={(e) => setBizGstin(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Business Phone
                </label>
                <input
                  type="tel"
                  maxLength={25}
                  value={bizPhone}
                  onChange={(e) => setBizPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Address
              </label>
              <input
                type="text"
                maxLength={250}
                value={bizAddress}
                onChange={(e) => setBizAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Merchant UPI ID (VPA) for Khata QR Payments
              </label>
              <input
                type="text"
                maxLength={80}
                value={bizUpiId}
                onChange={(e) => setBizUpiId(e.target.value.trim())}
                placeholder="e.g., yourstore@okaxis or 9876543210@ybl"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 font-mono-tabular"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="submit"
                disabled={savingBiz}
                className="px-4 py-2 rounded-lg bg-[#10B981] text-white text-xs font-medium hover:bg-emerald-600 cursor-pointer disabled:opacity-60"
              >
                {savingBiz ? 'Saving...' : 'Save Business Profile'}
              </button>

              {confirmDeleteBiz ? (
                <div className="inline-flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={handleDeleteBusiness}
                    className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-medium cursor-pointer"
                  >
                    Confirm Delete Workspace
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteBiz(false)}
                    className="text-slate-600 hover:underline cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteBiz(true)}
                  className="inline-flex items-center gap-1.5 text-xs text-red-600 hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Workspace
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      {/* Immutable Audit Log */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#10B981]" />
          <div>
            <h2 className="font-display text-base font-semibold text-[#101B2B]">
              Financial Audit Trail ({auditLogs.length})
            </h2>
            <p className="text-xs text-slate-500">
              Append-only log of key financial, Khata, inventory, and workspace mutations
            </p>
          </div>
        </div>
        {auditLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No audit events recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto text-xs">
            {auditLogs.slice(0, 50).map((log) => (
              <div key={log.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono-tabular font-semibold text-[#101B2B]">
                    {log.action}
                  </span>
                  <span className="text-slate-500"> · {log.entityType}</span>
                  <div className="text-slate-600 mt-0.5">{log.summary}</div>
                </div>
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  {log.entityId.slice(0, 10)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
