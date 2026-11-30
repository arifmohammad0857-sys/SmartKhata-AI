import React, { useState } from 'react';
import { Check, Info } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBusinessData } from '../context/BusinessDataContext';
import { activateSimulatedSubscription } from '../services/firestoreService';
import { PlanDefinition, SUBSCRIPTION_PLANS } from '../types';

export const SubscriptionView: React.FC = () => {
  const { firebaseUser, userProfile, selectedBusiness } = useAuth();
  const { subscriptions } = useBusinessData();
  const [busyTier, setBusyTier] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const currentTier = userProfile?.subscriptionTier ?? 'free';

  const handleSelectPlan = async (plan: PlanDefinition) => {
    if (!firebaseUser || !selectedBusiness) return;
    setBusyTier(plan.tier);
    setNotice(null);
    setError(null);
    try {
      await activateSimulatedSubscription({
        uid: firebaseUser.uid,
        businessId: selectedBusiness.id,
        tier: plan.tier,
        priceInr: plan.priceInr,
      });
      setNotice(
        `Prototype Simulation: Switched active plan to ${plan.name} (₹${plan.priceInr}/month). No real payment was charged.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update subscription plan.');
    } finally {
      setBusyTier(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#101B2B]">
          Subscription & Plan Management
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Transparent INR monthly pricing for Indian MSMEs and retailers
        </p>
      </div>

      {/* Explicit Prototype Disclosure Banner */}
      <div className="p-4 rounded-xl bg-slate-100 border border-slate-200 flex items-start gap-3 text-xs text-slate-700">
        <Info className="w-4 h-4 text-[#101B2B] shrink-0 mt-0.5" />
        <span>
          <span className="font-semibold text-[#101B2B]">Simulated Prototype Billing:</span> Selecting a plan updates your workspace tier in the database for demonstration purposes only. No real payment gateway charge occurs.
        </span>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* 4 Pricing Tier Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {SUBSCRIPTION_PLANS.map((plan) => {
          const isActive = currentTier === plan.tier;
          const isPro = plan.tier === 'professional';
          return (
            <div
              key={plan.tier}
              className={`bg-white rounded-xl p-6 flex flex-col justify-between border ${
                isActive
                  ? 'border-[#10B981] ring-1 ring-[#10B981]'
                  : isPro
                  ? 'border-[#101B2B]'
                  : 'border-slate-200'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-[#101B2B]">
                    {plan.name}
                  </h2>
                  {isActive && (
                    <span className="text-xs font-semibold text-[#10B981]">Current Plan</span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-1">{plan.audience}</p>

                <div className="mt-5 pb-5 border-b border-slate-100">
                  <span className="font-mono-tabular text-3xl font-bold text-[#101B2B]">
                    ₹{plan.priceInr}
                  </span>
                  <span className="text-xs text-slate-500"> / month</span>
                </div>

                <div className="mt-4 space-y-2 text-xs text-slate-700">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Ledger Volume</span>
                    <span className="font-medium text-[#101B2B]">{plan.txLimit}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">AI OCR</span>
                    <span className="font-medium text-[#101B2B]">{plan.aiScans}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Workspaces</span>
                    <span className="font-medium text-[#101B2B]">{plan.businesses}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Forecasting</span>
                    <span className="font-medium text-[#101B2B]">{plan.mlForecast}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Exports</span>
                    <span className="font-medium text-[#101B2B]">{plan.reports}</span>
                  </div>
                </div>

                <ul className="mt-5 space-y-2 text-xs text-slate-600">
                  {plan.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={isActive || busyTier !== null}
                onClick={() => handleSelectPlan(plan)}
                className={`mt-6 w-full py-2.5 px-4 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-slate-100 text-slate-500 cursor-default'
                    : isPro
                    ? 'bg-[#10B981] text-white hover:bg-emerald-600'
                    : 'bg-[#101B2B] text-white hover:bg-slate-800'
                }`}
              >
                {busyTier === plan.tier
                  ? 'Activating...'
                  : isActive
                  ? 'Active Plan'
                  : `Simulate ${plan.name} Activation`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Activation History */}
      {subscriptions.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="font-display text-base font-semibold text-[#101B2B]">
              Plan Activation History
            </h2>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {subscriptions.map((sub) => (
              <div key={sub.id} className="px-5 py-3 flex items-center justify-between">
                <div>
                  <span className="font-semibold text-[#101B2B] capitalize">{sub.tier} Plan</span>
                  <span className="text-slate-500"> · {sub.billingCycle} · {sub.status}</span>
                </div>
                <span className="font-mono-tabular font-medium text-[#101B2B]">
                  ₹{sub.priceInr}/mo
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
