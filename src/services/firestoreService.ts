import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { daysAgoIso, todayIso } from '../lib/formatters';
import type {
  Business,
  Customer,
  InvoiceLineItemDraft,
  PaymentMethod,
  Product,
  RecurringFrequency,
  RecurringTransaction,
  SalesPrediction,
  SubscriptionTier,
  TransactionCategory,
  TransactionType,
} from '../types';

function cleanOptional(val: string | undefined): string | undefined {
  if (!val) return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export async function ensureUserProfile(params: {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string | null;
}): Promise<void> {
  const path = `users/${params.uid}`;
  try {
    const userRef = doc(db, 'users', params.uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: params.uid,
        email: params.email.slice(0, 180),
        displayName: (params.displayName || 'Business Owner').slice(0, 100),
        subscriptionTier: 'free',
        subscriptionStatus: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (params.photoURL) {
        payload.photoURL = params.photoURL.slice(0, 500);
      }
      await setDoc(userRef, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: { displayName: string; phone?: string }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      displayName: updates.displayName.trim().slice(0, 100),
      phone: (updates.phone ?? '').trim().slice(0, 25),
      updatedAt: serverTimestamp(),
    };
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function activateSimulatedSubscription(params: {
  uid: string;
  businessId: string;
  tier: SubscriptionTier;
  priceInr: number;
}): Promise<void> {
  const userPath = `users/${params.uid}`;
  const subPath = `businesses/${params.businessId}/subscriptions`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', params.uid), {
      subscriptionTier: params.tier,
      subscriptionStatus: 'simulated',
      updatedAt: serverTimestamp(),
    });
    const subRef = doc(collection(db, 'businesses', params.businessId, 'subscriptions'));
    batch.set(subRef, {
      ownerUid: params.uid,
      businessId: params.businessId,
      tier: params.tier,
      priceInr: Math.round(params.priceInr),
      billingCycle: 'monthly',
      status: 'simulated',
      activatedAt: serverTimestamp(),
    });
    const auditRef = doc(collection(db, 'businesses', params.businessId, 'auditLogs'));
    batch.set(auditRef, {
      ownerUid: params.uid,
      businessId: params.businessId,
      action: 'SUBSCRIPTION_SIMULATED',
      entityType: 'subscription',
      entityId: subRef.id,
      summary: `Simulated prototype activation of ${params.tier.toUpperCase()} plan (₹${params.priceInr}/mo).`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${userPath} & ${subPath}`);
  }
}

export async function createBusiness(params: {
  ownerUid: string;
  name: string;
  category: string;
  gstin?: string;
  phone?: string;
  address?: string;
}): Promise<string> {
  const path = 'businesses';
  try {
    const bizRef = doc(collection(db, 'businesses'));
    const batch = writeBatch(db);
    const bizData: Record<string, unknown> = {
      ownerUid: params.ownerUid,
      name: params.name.trim().slice(0, 120),
      category: params.category.trim().slice(0, 60),
      currency: 'INR',
      isDemo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const gstin = cleanOptional(params.gstin);
    const phone = cleanOptional(params.phone);
    const address = cleanOptional(params.address);
    if (gstin) bizData.gstin = gstin.slice(0, 20);
    if (phone) bizData.phone = phone.slice(0, 25);
    if (address) bizData.address = address.slice(0, 250);

    batch.set(bizRef, bizData);

    const notifRef = doc(collection(db, 'businesses', bizRef.id, 'notifications'));
    batch.set(notifRef, {
      ownerUid: params.ownerUid,
      businessId: bizRef.id,
      type: 'system',
      title: 'Workspace Ready',
      message: `${params.name.trim()} is set up. Start by logging transactions, adding inventory, or scanning an invoice.`,
      read: false,
      createdAt: serverTimestamp(),
    });

    const auditRef = doc(collection(db, 'businesses', bizRef.id, 'auditLogs'));
    batch.set(auditRef, {
      ownerUid: params.ownerUid,
      businessId: bizRef.id,
      action: 'BUSINESS_CREATED',
      entityType: 'business',
      entityId: bizRef.id,
      summary: `Created business workspace "${params.name.trim()}".`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return bizRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateBusinessProfile(
  businessId: string,
  ownerUid: string,
  updates: {
    name: string;
    category: string;
    gstin?: string;
    phone?: string;
    address?: string;
    upiId?: string;
  }
): Promise<void> {
  const path = `businesses/${businessId}`;
  try {
    const batch = writeBatch(db);
    const payload: Record<string, unknown> = {
      name: updates.name.trim().slice(0, 120),
      category: updates.category.trim().slice(0, 60),
      gstin: (updates.gstin ?? '').trim().slice(0, 20),
      phone: (updates.phone ?? '').trim().slice(0, 25),
      address: (updates.address ?? '').trim().slice(0, 250),
      updatedAt: serverTimestamp(),
    };
    if (updates.upiId !== undefined) {
      payload.upiId = updates.upiId.trim().slice(0, 80);
    }
    batch.update(doc(db, 'businesses', businessId), payload);
    const auditRef = doc(collection(db, 'businesses', businessId, 'auditLogs'));
    batch.set(auditRef, {
      ownerUid,
      businessId,
      action: 'BUSINESS_UPDATED',
      entityType: 'business',
      entityId: businessId,
      summary: `Updated business profile details for "${updates.name.trim()}".`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateBusinessUpiId(
  businessId: string,
  ownerUid: string,
  upiId: string
): Promise<void> {
  const path = `businesses/${businessId}`;
  try {
    const cleanUpi = upiId.trim().slice(0, 80);
    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', businessId), {
      upiId: cleanUpi,
      updatedAt: serverTimestamp(),
    });
    const auditRef = doc(collection(db, 'businesses', businessId, 'auditLogs'));
    batch.set(auditRef, {
      ownerUid,
      businessId,
      action: 'UPI_UPDATED',
      entityType: 'business',
      entityId: businessId,
      summary: cleanUpi
        ? `Updated merchant UPI ID to "${cleanUpi}".`
        : 'Cleared merchant UPI ID.',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateMonthlyBudget(params: {
  businessId: string;
  ownerUid: string;
  monthlyBudgetLimit: number;
  budgetAlertPct: number;
}): Promise<void> {
  const path = `businesses/${params.businessId}`;
  try {
    const cleanLimit = Math.max(0, Math.min(100000000, Number(params.monthlyBudgetLimit)));
    const cleanPct = Math.max(1, Math.min(100, Math.round(Number(params.budgetAlertPct) || 80)));

    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', params.businessId), {
      monthlyBudgetLimit: cleanLimit,
      budgetAlertPct: cleanPct,
      updatedAt: serverTimestamp(),
    });
    const auditRef = doc(collection(db, 'businesses', params.businessId, 'auditLogs'));
    batch.set(auditRef, {
      ownerUid: params.ownerUid,
      businessId: params.businessId,
      action: cleanLimit > 0 ? 'BUDGET_UPDATED' : 'BUDGET_CLEARED',
      entityType: 'business',
      entityId: params.businessId,
      summary:
        cleanLimit > 0
          ? `Set monthly expense budget limit to ₹${cleanLimit.toLocaleString('en-IN')} (warning at ${cleanPct}%).`
          : 'Cleared monthly expense budget threshold.',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function ensureMonthlyBudgetAlert(params: {
  ownerUid: string;
  businessId: string;
  monthKey: string;
  spentAmount: number;
  budgetLimit: number;
}): Promise<void> {
  const notifId = `budget-${params.monthKey}-${Math.round(params.budgetLimit)}`;
  const path = `businesses/${params.businessId}/notifications/${notifId}`;
  try {
    const notifRef = doc(db, 'businesses', params.businessId, 'notifications', notifId);
    const existing = await getDoc(notifRef);
    if (existing.exists()) return;

    const overAmount = Math.max(0, params.spentAmount - params.budgetLimit);
    await setDoc(notifRef, {
      ownerUid: params.ownerUid,
      businessId: params.businessId,
      type: 'budget_alert',
      title: `Monthly Budget Exceeded (${params.monthKey})`,
      message: `Expenses reached ₹${params.spentAmount.toLocaleString('en-IN', { maximumFractionDigits: 0 })} against your ₹${params.budgetLimit.toLocaleString('en-IN', { maximumFractionDigits: 0 })} limit (over by ₹${overAmount.toLocaleString('en-IN', { maximumFractionDigits: 0 })}).`,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteBusinessWorkspace(businessId: string): Promise<void> {
  const path = `businesses/${businessId}`;
  try {
    await deleteDoc(doc(db, 'businesses', businessId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addTransaction(params: {
  ownerUid: string;
  businessId: string;
  type: TransactionType;
  amount: number;
  category: TransactionCategory;
  paymentMethod: PaymentMethod;
  date: string;
  description: string;
}): Promise<string> {
  const path = `businesses/${params.businessId}/transactions`;
  try {
    const txRef = doc(collection(db, 'businesses', params.businessId, 'transactions'));
    const batch = writeBatch(db);
    batch.set(txRef, {
      ownerUid: params.ownerUid,
      businessId: params.businessId,
      type: params.type,
      amount: Number(params.amount),
      category: params.category,
      paymentMethod: params.paymentMethod,
      date: params.date,
      description: params.description.trim().slice(0, 240),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const auditRef = doc(collection(db, 'businesses', params.businessId, 'auditLogs'));
    batch.set(auditRef, {
      ownerUid: params.ownerUid,
      businessId: params.businessId,
      action: params.type === 'income' ? 'INCOME_ADDED' : 'EXPENSE_ADDED',
      entityType: 'transaction',
      entityId: txRef.id,
      summary: `${params.type === 'income' ? 'Income' : 'Expense'} of ₹${Number(params.amount).toFixed(2)} (${params.category}) on ${params.date}.`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return txRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTransaction(params: {
  ownerUid: string;
  businessId: string;
  transactionId: string;
  type: TransactionType;
  amount: number;
  category: TransactionCategory;
  paymentMethod: PaymentMethod;
  date: string;
  description: string;
}): Promise<void> {
  const path = `businesses/${params.businessId}/transactions/${params.transactionId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', params.businessId, 'transactions', params.transactionId), {
      type: params.type,
      amount: Number(params.amount),
      category: params.category,
      paymentMethod: params.paymentMethod,
      date: params.date,
      description: params.description.trim().slice(0, 240),
      updatedAt: serverTimestamp(),
    });
    const auditRef = doc(collection(db, 'businesses', params.businessId, 'auditLogs'));
    batch.set(auditRef, {
      ownerUid: params.ownerUid,
      businessId: params.businessId,
      action: 'TRANSACTION_UPDATED',
      entityType: 'transaction',
      entityId: params.transactionId,
      summary: `Updated transaction to ${params.type} ₹${Number(params.amount).toFixed(2)} (${params.category}).`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTransaction(params: {
  ownerUid: string;
  businessId: string;
  transactionId: string;
  summaryAmount: number;
}): Promise<void> {
  const path = `businesses/${params.businessId}/transactions/${params.transactionId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'businesses', params.businessId, 'transactions', params.transactionId));
    const auditRef = doc(collection(db, 'businesses', params.businessId, 'auditLogs'));
    batch.set(auditRef, {
      ownerUid: params.ownerUid,
      businessId: params.businessId,
      action: 'TRANSACTION_DELETED',
      entityType: 'transaction',
      entityId: params.transactionId,
      summary: `Deleted transaction record of ₹${params.summaryAmount.toFixed(2)}.`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function computeNextRunDate(
  currentIso: string,
  frequency: RecurringFrequency
): string {
  const [yStr, mStr, dStr] = currentIso.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const month = Number(mStr) || 1;
  const day = Number(dStr) || 1;

  if (frequency === 'weekly') {
    const dt = new Date(Date.UTC(year, month - 1, day + 7));
    return dt.toISOString().slice(0, 10);
  }

  const monthsToAdd =
    frequency === 'monthly' ? 1 : frequency === 'quarterly' ? 3 : 12;
  const targetZeroMonth = month - 1 + monthsToAdd;
  const targetYear = year + Math.floor(targetZeroMonth / 12);
  const targetMonth = ((targetZeroMonth % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetYear, targetMonth + 1, 0)
  ).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfTargetMonth);
  const dt = new Date(Date.UTC(targetYear, targetMonth, clampedDay));
  return dt.toISOString().slice(0, 10);
}

export async function createRecurringTransaction(params: {
  ownerUid: string;
  businessId: string;
  title: string;
  type: TransactionType;
  amount: number;
  category: TransactionCategory;
  paymentMethod: PaymentMethod;
  frequency: RecurringFrequency;
  startDate: string;
  endDate?: string;
  description: string;
}): Promise<string> {
  const path = `businesses/${params.businessId}/recurringTransactions`;
  try {
    const recRef = doc(
      collection(db, 'businesses', params.businessId, 'recurringTransactions')
    );
    const batch = writeBatch(db);
    const payload: Record<string, unknown> = {
      ownerUid: params.ownerUid,
      businessId: params.businessId,
      title: params.title.trim().slice(0, 120),
      type: params.type,
      amount: Number(params.amount),
      category: params.category,
      paymentMethod: params.paymentMethod,
      frequency: params.frequency,
      startDate: params.startDate,
      nextRunDate: params.startDate,
      description: params.description.trim().slice(0, 240),
      isActive: true,
      totalLoggedCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const cleanEnd = cleanOptional(params.endDate);
    if (cleanEnd) {
      payload.endDate = cleanEnd.slice(0, 10);
    }

    batch.set(recRef, payload);

    const auditRef = doc(collection(db, 'businesses', params.businessId, 'auditLogs'));
    batch.set(auditRef, {
      ownerUid: params.ownerUid,
      businessId: params.businessId,
      action: 'RECURRING_CREATED',
      entityType: 'recurringTransaction',
      entityId: recRef.id,
      summary: `Scheduled ${params.frequency} ${params.type} "${params.title.trim()}" for ₹${Number(params.amount).toFixed(2)}.`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return recRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRecurringTransaction(params: {
  ownerUid: string;
  businessId: string;
  recurringId: string;
  title: string;
  type: TransactionType;
  amount: number;
  category: TransactionCategory;
  paymentMethod: PaymentMethod;
  frequency: RecurringFrequency;
  startDate: string;
  nextRunDate: string;
  endDate?: string;
  description: string;
  isActive: boolean;
}): Promise<void> {
  const path = `businesses/${params.businessId}/recurringTransactions/${params.recurringId}`;
  try {
    const cleanEnd = (params.endDate ?? '').trim().slice(0, 10);
    await updateDoc(
      doc(db, 'businesses', params.businessId, 'recurringTransactions', params.recurringId),
      {
        title: params.title.trim().slice(0, 120),
        type: params.type,
        amount: Number(params.amount),
        category: params.category,
        paymentMethod: params.paymentMethod,
        frequency: params.frequency,
        startDate: params.startDate,
        nextRunDate: params.nextRunDate,
        endDate: cleanEnd,
        description: params.description.trim().slice(0, 240),
        isActive: params.isActive,
        updatedAt: serverTimestamp(),
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleRecurringTransactionActive(params: {
  businessId: string;
  recurringId: string;
  isActive: boolean;
}): Promise<void> {
  const path = `businesses/${params.businessId}/recurringTransactions/${params.recurringId}`;
  try {
    await updateDoc(
      doc(db, 'businesses', params.businessId, 'recurringTransactions', params.recurringId),
      {
        isActive: params.isActive,
        updatedAt: serverTimestamp(),
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRecurringTransaction(params: {
  ownerUid: string;
  businessId: string;
  recurringId: string;
  title: string;
}): Promise<void> {
  const path = `businesses/${params.businessId}/recurringTransactions/${params.recurringId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(
      doc(db, 'businesses', params.businessId, 'recurringTransactions', params.recurringId)
    );
    const auditRef = doc(collection(db, 'businesses', params.businessId, 'auditLogs'));
    batch.set(auditRef, {
      ownerUid: params.ownerUid,
      businessId: params.businessId,
      action: 'RECURRING_DELETED',
      entityType: 'recurringTransaction',
      entityId: params.recurringId,
      summary: `Removed recurring schedule "${params.title}".`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function triggerRecurringOccurrenceNow(
  rule: RecurringTransaction
): Promise<boolean> {
  const path = `businesses/${rule.businessId}/recurringTransactions/${rule.id}`;
  try {
    const occurrenceDate = rule.nextRunDate;
    const txId = `rec-${rule.id}-${occurrenceDate}`;
    const txRef = doc(db, 'businesses', rule.businessId, 'transactions', txId);
    const existingSnap = await getDoc(txRef);

    const nextDate = computeNextRunDate(occurrenceDate, rule.frequency);
    const stillActive = !rule.endDate || nextDate <= rule.endDate;
    const batch = writeBatch(db);
    let posted = false;

    if (!existingSnap.exists()) {
      const descBase = rule.description.trim()
        ? `${rule.title} — ${rule.description.trim()}`
        : rule.title;
      batch.set(txRef, {
        ownerUid: rule.ownerUid,
        businessId: rule.businessId,
        type: rule.type,
        amount: Number(rule.amount),
        category: rule.category,
        paymentMethod: rule.paymentMethod,
        date: occurrenceDate,
        description: `[Auto] ${descBase}`.slice(0, 240),
        recurringId: rule.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      posted = true;
    }

    batch.update(
      doc(db, 'businesses', rule.businessId, 'recurringTransactions', rule.id),
      {
        nextRunDate: nextDate,
        lastRunDate: occurrenceDate,
        totalLoggedCount: Math.min(10000, rule.totalLoggedCount + (posted ? 1 : 0)),
        isActive: stillActive,
        updatedAt: serverTimestamp(),
      }
    );

    if (posted) {
      const auditRef = doc(collection(db, 'businesses', rule.businessId, 'auditLogs'));
      batch.set(auditRef, {
        ownerUid: rule.ownerUid,
        businessId: rule.businessId,
        action: 'RECURRING_POSTED',
        entityType: 'transaction',
        entityId: txId,
        summary: `Logged scheduled ${rule.type} "${rule.title}" (₹${rule.amount.toFixed(2)}) for ${occurrenceDate}.`,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return posted;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function processDueRecurringTransactions(params: {
  ownerUid: string;
  businessId: string;
  schedules: RecurringTransaction[];
  existingTransactionIds: Set<string>;
}): Promise<number> {
  const today = todayIso();
  const dueSchedules = params.schedules.filter(
    (s) =>
      s.isActive &&
      s.nextRunDate <= today &&
      (!s.endDate || s.nextRunDate <= s.endDate)
  );
  if (dueSchedules.length === 0) return 0;

  const path = `businesses/${params.businessId}/recurringTransactions`;
  try {
    const batch = writeBatch(db);
    let loggedCount = 0;

    for (const rule of dueSchedules) {
      let cursor = rule.nextRunDate;
      let ruleRuns = 0;
      let lastPostedDate = rule.lastRunDate || '';

      while (
        cursor <= today &&
        (!rule.endDate || cursor <= rule.endDate) &&
        ruleRuns < 12
      ) {
        const txId = `rec-${rule.id}-${cursor}`;
        if (!params.existingTransactionIds.has(txId)) {
          const txRef = doc(db, 'businesses', params.businessId, 'transactions', txId);
          const existingSnap = await getDoc(txRef);
          if (!existingSnap.exists()) {
            const descBase = rule.description.trim()
              ? `${rule.title} — ${rule.description.trim()}`
              : rule.title;
            batch.set(txRef, {
              ownerUid: params.ownerUid,
              businessId: params.businessId,
              type: rule.type,
              amount: Number(rule.amount),
              category: rule.category,
              paymentMethod: rule.paymentMethod,
              date: cursor,
              description: `[Auto] ${descBase}`.slice(0, 240),
              recurringId: rule.id,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            params.existingTransactionIds.add(txId);
            loggedCount += 1;
            ruleRuns += 1;
            lastPostedDate = cursor;
          }
        }
        cursor = computeNextRunDate(cursor, rule.frequency);
      }

      const stillActive = !rule.endDate || cursor <= rule.endDate;
      const updatePayload: Record<string, unknown> = {
        nextRunDate: cursor,
        totalLoggedCount: Math.min(10000, rule.totalLoggedCount + ruleRuns),
        isActive: stillActive,
        updatedAt: serverTimestamp(),
      };
      if (lastPostedDate) {
        updatePayload.lastRunDate = lastPostedDate;
      }
      batch.update(
        doc(db, 'businesses', params.businessId, 'recurringTransactions', rule.id),
        updatePayload
      );
    }

    if (loggedCount > 0) {
      const auditRef = doc(collection(db, 'businesses', params.businessId, 'auditLogs'));
      batch.set(auditRef, {
        ownerUid: params.ownerUid,
        businessId: params.businessId,
        action: 'RECURRING_AUTO_LOGGED',
        entityType: 'recurringTransaction',
        entityId: params.businessId,
        summary: `Automatically logged ${loggedCount} scheduled recurring ${loggedCount === 1 ? 'entry' : 'entries'} due up to ${today}.`,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return loggedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createCustomer(params: {
  ownerUid: string;
  businessId: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
}): Promise<string> {
  const path = `businesses/${params.businessId}/customers`;
  try {
    const custRef = doc(collection(db, 'businesses', params.businessId, 'customers'));
    const data: Record<string, unknown> = {
      ownerUid: params.ownerUid,
      businessId: params.businessId,
      name: params.name.trim().slice(0, 120),
      phone: params.phone.trim().slice(0, 25),
      totalCredit: 0,
      totalRepaid: 0,
      outstandingBalance: 0,
      lastActivityDate: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const email = cleanOptional(params.email);
    const address = cleanOptional(params.address);
    if (email) data.email = email.slice(0, 180);
    if (address) data.address = address.slice(0, 250);

    await setDoc(custRef, data);
    return custRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCustomer(params: {
  businessId: string;
  customerId: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
}): Promise<void> {
  const path = `businesses/${params.businessId}/customers/${params.customerId}`;
  try {
    await updateDoc(doc(db, 'businesses', params.businessId, 'customers', params.customerId), {
      name: params.name.trim().slice(0, 120),
      phone: params.phone.trim().slice(0, 25),
      email: (params.email ?? '').trim().slice(0, 180),
      address: (params.address ?? '').trim().slice(0, 250),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCustomer(params: {
  ownerUid: string;
  businessId: string;
  customerId: string;
  customerName: string;
}): Promise<void> {
  const path = `businesses/${params.businessId}/customers/${params.customerId}`;
  try {
    const entriesQuery = query(
      collection(db, 'businesses', params.businessId, 'khataEntries'),
      where('ownerUid', '==', params.ownerUid),
      where('customerId', '==', params.customerId)
    );
    const entriesSnap = await getDocs(entriesQuery);
    const batch = writeBatch(db);
    entriesSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'businesses', params.businessId, 'customers', params.customerId));
    const auditRef = doc(collection(db, 'businesses', params.businessId, 'auditLogs'));
    batch.set(auditRef, {
      ownerUid: params.ownerUid,
      businessId: params.businessId,
      action: 'CUSTOMER_DELETED',
      entityType: 'customer',
      entityId: params.customerId,
      summary: `Removed Khata customer "${params.customerName}" and ${entriesSnap.size} ledger entries.`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addKhataEntry(params: {
  ownerUid: string;
  businessId: string;
  customer: Customer;
  type: 'credit' | 'repayment';
  amount: number;
  date: string;
  paymentMethod: PaymentMethod;
  notes: string;
  recordRepaymentAsIncome?: boolean;
}): Promise<void> {
  const path = `businesses/${params.businessId}/khataEntries`;
  try {
    const amt = Number(params.amount);
    const newCredit = params.customer.totalCredit + (params.type === 'credit' ? amt : 0);
    const newRepaid = params.customer.totalRepaid + (params.type === 'repayment' ? amt : 0);
    const newOutstanding = Number((newCredit - newRepaid).toFixed(2));

    const batch = writeBatch(db);
    const entryRef = doc(collection(db, 'businesses', params.businessId, 'khataEntries'));
    batch.set(entryRef, {
      ownerUid: params.ownerUid,
      businessId: params.businessId,
      customerId: params.customer.id,
      customerName: params.customer.name,
      type: params.type,
      amount: amt,
      date: params.date,
      paymentMethod: params.paymentMethod,
      notes: params.notes.trim().slice(0, 240),
      createdAt: serverTimestamp(),
    });

    batch.update(doc(db, 'businesses', params.businessId, 'customers', params.customer.id), {
      totalCredit: Number(newCredit.toFixed(2)),
      totalRepaid: Number(newRepaid.toFixed(2)),
      outstandingBalance: newOutstanding,
      lastActivityDate: params.date,
      updatedAt: serverTimestamp(),
    });

    if (params.type === 'repayment' && params.recordRepaymentAsIncome) {
      const txRef = doc(collection(db, 'businesses', params.businessId, 'transactions'));
      batch.set(txRef, {
        ownerUid: params.ownerUid,
        businessId: params.businessId,
        type: 'income',
        amount: amt,
        category: 'sales',
        paymentMethod: params.paymentMethod,
        date: params.date,
        description: `Khata repayment from ${params.customer.name}`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const auditRef = doc(collection(db, 'businesses', params.businessId, 'auditLogs'));
    batch.set(auditRef, {
      ownerUid: params.ownerUid,
      businessId: params.businessId,
      action: params.type === 'credit' ? 'KHATA_CREDIT_GIVEN' : 'KHATA_REPAYMENT_RECEIVED',
      entityType: 'khataEntry',
      entityId: entryRef.id,
      summary: `${params.type === 'credit' ? 'Credit' : 'Repayment'} of ₹${amt.toFixed(2)} for ${params.customer.name}. New due: ₹${newOutstanding.toFixed(2)}.`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveConfirmedInvoice(params: {
  ownerUid: string;
  businessId: string;
  merchantName: string;
  invoiceNumber: string;
  invoiceDate: string;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  items: InvoiceLineItemDraft[];
  createTransaction: boolean;
  transactionType: TransactionType;
  transactionCategory: TransactionCategory;
  paymentMethod: PaymentMethod;
  scanImageDataUrl?: string;
  scanFileName?: string;
  scanMimeType?: string;
}): Promise<string> {
  const path = `businesses/${params.businessId}/invoices`;
  try {
    const batch = writeBatch(db);
    const invRef = doc(collection(db, 'businesses', params.businessId, 'invoices'));
    let txId = '';

    if (params.createTransaction) {
      const txRef = doc(collection(db, 'businesses', params.businessId, 'transactions'));
      txId = txRef.id;
      batch.set(txRef, {
        ownerUid: params.ownerUid,
        businessId: params.businessId,
        type: params.transactionType,
        amount: Number(params.totalAmount),
        category: params.transactionCategory,
        paymentMethod: params.paymentMethod,
        date: params.invoiceDate,
        description: `Invoice ${params.invoiceNumber || invRef.id.slice(0, 6)} — ${params.merchantName}`.slice(0, 240),
        invoiceId: invRef.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const invData: Record<string, unknown> = {
      ownerUid: params.ownerUid,
      businessId: params.businessId,
      merchantName: params.merchantName.trim().slice(0, 150),
      invoiceNumber: params.invoiceNumber.trim().slice(0, 80),
      invoiceDate: params.invoiceDate,
      subtotal: Number(params.subtotal),
      taxAmount: Number(params.taxAmount),
      totalAmount: Number(params.totalAmount),
      status: 'confirmed',
      itemCount: params.items.length,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (txId) {
      invData.transactionId = txId;
    }
    if (params.scanImageDataUrl && params.scanImageDataUrl.length <= 280000) {
      invData.scanImageDataUrl = params.scanImageDataUrl;
    }
    if (params.scanFileName) {
      invData.scanFileName = params.scanFileName.trim().slice(0, 160);
    }
    if (params.scanMimeType) {
      invData.scanMimeType = params.scanMimeType.trim().slice(0, 80);
    }
    batch.set(invRef, invData);

    params.items.slice(0, 100).forEach((item) => {
      const itemRef = doc(collection(db, 'businesses', params.businessId, 'invoiceItems'));
      batch.set(itemRef, {
        ownerUid: params.ownerUid,
        businessId: params.businessId,
        invoiceId: invRef.id,
        description: item.description.trim().slice(0, 200) || 'Line Item',
        quantity: Number(item.quantity) > 0 ? Number(item.quantity) : 1,
        unitPrice: Math.max(0, Number(item.unitPrice)),
        lineTotal: Math.max(0, Number(item.lineTotal)),
        createdAt: serverTimestamp(),
      });
    });

    const auditRef = doc(collection(db, 'businesses', params.businessId, 'auditLogs'));
    batch.set(auditRef, {
      ownerUid: params.ownerUid,
      businessId: params.businessId,
      action: 'INVOICE_CONFIRMED',
      entityType: 'invoice',
      entityId: invRef.id,
      summary: `Confirmed AI invoice from ${params.merchantName} totaling ₹${Number(params.totalAmount).toFixed(2)}.`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return invRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createProduct(params: {
  ownerUid: string;
  businessId: string;
  name: string;
  sku: string;
  category: string;
  purchasePrice: number;
  sellingPrice: number;
  stockQuantity: number;
  lowStockThreshold: number;
  unit: string;
}): Promise<string> {
  const path = `businesses/${params.businessId}/products`;
  try {
    const prodRef = doc(collection(db, 'businesses', params.businessId, 'products'));
    const batch = writeBatch(db);
    batch.set(prodRef, {
      ownerUid: params.ownerUid,
      businessId: params.businessId,
      name: params.name.trim().slice(0, 120),
      sku: params.sku.trim().slice(0, 60),
      category: params.category.trim().slice(0, 60),
      purchasePrice: Number(params.purchasePrice),
      sellingPrice: Number(params.sellingPrice),
      stockQuantity: Number(params.stockQuantity),
      lowStockThreshold: Number(params.lowStockThreshold),
      unit: params.unit.trim().slice(0, 20) || 'pcs',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (Number(params.stockQuantity) > 0) {
      const moveRef = doc(collection(db, 'businesses', params.businessId, 'stockMovements'));
      batch.set(moveRef, {
        ownerUid: params.ownerUid,
        businessId: params.businessId,
        productId: prodRef.id,
        productName: params.name.trim().slice(0, 120),
        type: 'in',
        quantity: Number(params.stockQuantity),
        previousStock: 0,
        newStock: Number(params.stockQuantity),
        reason: 'Opening inventory stock',
        date: todayIso(),
        createdAt: serverTimestamp(),
      });
    }

    if (Number(params.stockQuantity) <= Number(params.lowStockThreshold)) {
      const notifRef = doc(collection(db, 'businesses', params.businessId, 'notifications'));
      batch.set(notifRef, {
        ownerUid: params.ownerUid,
        businessId: params.businessId,
        type: 'low_stock',
        title: `Low Stock: ${params.name.trim()}`,
        message: `Current stock (${params.stockQuantity} ${params.unit}) is at or below reorder threshold (${params.lowStockThreshold}).`,
        read: false,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return prodRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProduct(params: {
  businessId: string;
  productId: string;
  name: string;
  sku: string;
  category: string;
  purchasePrice: number;
  sellingPrice: number;
  stockQuantity: number;
  lowStockThreshold: number;
  unit: string;
}): Promise<void> {
  const path = `businesses/${params.businessId}/products/${params.productId}`;
  try {
    await updateDoc(doc(db, 'businesses', params.businessId, 'products', params.productId), {
      name: params.name.trim().slice(0, 120),
      sku: params.sku.trim().slice(0, 60),
      category: params.category.trim().slice(0, 60),
      purchasePrice: Number(params.purchasePrice),
      sellingPrice: Number(params.sellingPrice),
      stockQuantity: Number(params.stockQuantity),
      lowStockThreshold: Number(params.lowStockThreshold),
      unit: params.unit.trim().slice(0, 20) || 'pcs',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProduct(params: {
  ownerUid: string;
  businessId: string;
  productId: string;
  productName: string;
}): Promise<void> {
  const path = `businesses/${params.businessId}/products/${params.productId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'businesses', params.businessId, 'products', params.productId));
    const auditRef = doc(collection(db, 'businesses', params.businessId, 'auditLogs'));
    batch.set(auditRef, {
      ownerUid: params.ownerUid,
      businessId: params.businessId,
      action: 'PRODUCT_DELETED',
      entityType: 'product',
      entityId: params.productId,
      summary: `Deleted inventory item "${params.productName}".`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adjustProductStock(params: {
  ownerUid: string;
  businessId: string;
  product: Product;
  type: 'in' | 'out' | 'adjustment';
  quantity: number;
  reason: string;
}): Promise<void> {
  const path = `businesses/${params.businessId}/stockMovements`;
  try {
    const qty = Number(params.quantity);
    const prev = params.product.stockQuantity;
    let next = prev;
    if (params.type === 'in') next = prev + qty;
    else if (params.type === 'out') next = Math.max(0, prev - qty);
    else next = qty;

    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', params.businessId, 'products', params.product.id), {
      stockQuantity: Number(next.toFixed(2)),
      updatedAt: serverTimestamp(),
    });

    const moveRef = doc(collection(db, 'businesses', params.businessId, 'stockMovements'));
    batch.set(moveRef, {
      ownerUid: params.ownerUid,
      businessId: params.businessId,
      productId: params.product.id,
      productName: params.product.name,
      type: params.type,
      quantity: qty,
      previousStock: prev,
      newStock: Number(next.toFixed(2)),
      reason: params.reason.trim().slice(0, 200) || 'Manual stock update',
      date: todayIso(),
      createdAt: serverTimestamp(),
    });

    if (next <= params.product.lowStockThreshold) {
      const notifRef = doc(collection(db, 'businesses', params.businessId, 'notifications'));
      batch.set(notifRef, {
        ownerUid: params.ownerUid,
        businessId: params.businessId,
        type: 'low_stock',
        title: `Low Stock Alert: ${params.product.name}`,
        message: `Stock dropped to ${next} ${params.product.unit} (Threshold: ${params.product.lowStockThreshold}).`,
        read: false,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface CounterBillLineItem {
  product: Product;
  quantity: number;
  unitPrice: number;
}

export async function createCounterBillSale(params: {
  ownerUid: string;
  businessId: string;
  items: CounterBillLineItem[];
  discount: number;
  paymentMethod: PaymentMethod;
  customer?: Customer | null;
  walkInName?: string;
  date?: string;
}): Promise<{ billId: string; totalAmount: number; subtotal: number }> {
  const path = `businesses/${params.businessId}/transactions`;
  if (params.items.length === 0) {
    throw new Error('Add at least one item to complete the bill.');
  }
  if (params.items.length > 50) {
    throw new Error('Maximum 50 distinct line items allowed per counter bill.');
  }

  const billDate = params.date || todayIso();
  const subtotal = Number(
    params.items
      .reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
      .toFixed(2)
  );
  const cleanDiscount = Math.max(0, Math.min(subtotal, Number(params.discount) || 0));
  const totalAmount = Number((subtotal - cleanDiscount).toFixed(2));

  if (!Number.isFinite(totalAmount) || totalAmount <= 0 || totalAmount > 100000000) {
    throw new Error('Net bill total must be greater than ₹0.');
  }
  if (params.paymentMethod === 'credit' && !params.customer) {
    throw new Error('Select a Digital Khata customer for credit (Udhar) billing.');
  }

  for (const item of params.items) {
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
      throw new Error(`Invalid quantity for ${item.product.name}.`);
    }
    if (item.quantity > item.product.stockQuantity) {
      throw new Error(
        `Insufficient stock for ${item.product.name} (${item.product.stockQuantity} ${item.product.unit} available).`
      );
    }
  }

  try {
    const batch = writeBatch(db);
    const itemsPreview = params.items
      .map((i) => `${i.product.name} x${i.quantity}`)
      .join(', ');
    const customerTag = params.customer
      ? params.customer.name
      : params.walkInName?.trim()
      ? params.walkInName.trim()
      : '';

    let billId = '';

    if (params.paymentMethod === 'credit' && params.customer) {
      const cust = params.customer;
      const newCredit = Number((cust.totalCredit + totalAmount).toFixed(2));
      const newOutstanding = Number((newCredit - cust.totalRepaid).toFixed(2));

      const entryRef = doc(collection(db, 'businesses', params.businessId, 'khataEntries'));
      billId = entryRef.id;
      batch.set(entryRef, {
        ownerUid: params.ownerUid,
        businessId: params.businessId,
        customerId: cust.id,
        customerName: cust.name,
        type: 'credit',
        amount: totalAmount,
        date: billDate,
        paymentMethod: 'credit',
        notes: `Counter Bill: ${itemsPreview}`.slice(0, 240),
        createdAt: serverTimestamp(),
      });

      batch.update(doc(db, 'businesses', params.businessId, 'customers', cust.id), {
        totalCredit: newCredit,
        totalRepaid: cust.totalRepaid,
        outstandingBalance: newOutstanding,
        lastActivityDate: billDate,
        updatedAt: serverTimestamp(),
      });
    } else {
      const txRef = doc(collection(db, 'businesses', params.businessId, 'transactions'));
      billId = txRef.id;
      const descPrefix = customerTag ? `Counter Bill (${customerTag}): ` : 'Counter Bill: ';
      batch.set(txRef, {
        ownerUid: params.ownerUid,
        businessId: params.businessId,
        type: 'income',
        amount: totalAmount,
        category: 'sales',
        paymentMethod: params.paymentMethod,
        date: billDate,
        description: `${descPrefix}${itemsPreview}`.slice(0, 240),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Deduct stock and log stock movements atomically
    params.items.forEach((item) => {
      const prev = item.product.stockQuantity;
      const next = Number(Math.max(0, prev - item.quantity).toFixed(2));

      batch.update(doc(db, 'businesses', params.businessId, 'products', item.product.id), {
        stockQuantity: next,
        updatedAt: serverTimestamp(),
      });

      const moveRef = doc(collection(db, 'businesses', params.businessId, 'stockMovements'));
      batch.set(moveRef, {
        ownerUid: params.ownerUid,
        businessId: params.businessId,
        productId: item.product.id,
        productName: item.product.name,
        type: 'out',
        quantity: Number(item.quantity),
        previousStock: prev,
        newStock: next,
        reason: customerTag
          ? `Counter sale to ${customerTag}`.slice(0, 200)
          : 'Counter Bill Sale',
        date: billDate,
        createdAt: serverTimestamp(),
      });

      if (prev > item.product.lowStockThreshold && next <= item.product.lowStockThreshold) {
        const notifRef = doc(collection(db, 'businesses', params.businessId, 'notifications'));
        batch.set(notifRef, {
          ownerUid: params.ownerUid,
          businessId: params.businessId,
          type: 'low_stock',
          title: `Low Stock Alert: ${item.product.name}`,
          message: `Stock dropped to ${next} ${item.product.unit} after counter sale (Threshold: ${item.product.lowStockThreshold}).`,
          read: false,
          createdAt: serverTimestamp(),
        });
      }
    });

    const auditRef = doc(collection(db, 'businesses', params.businessId, 'auditLogs'));
    batch.set(auditRef, {
      ownerUid: params.ownerUid,
      businessId: params.businessId,
      action: params.paymentMethod === 'credit' ? 'COUNTER_KHATA_SALE' : 'COUNTER_SALE_COMPLETED',
      entityType: params.paymentMethod === 'credit' ? 'khataEntry' : 'transaction',
      entityId: billId,
      summary: `Counter bill of ₹${totalAmount.toFixed(2)} (${params.items.length} SKU${params.items.length > 1 ? 's' : ''}) via ${params.paymentMethod}${customerTag ? ` for ${customerTag}` : ''}.`.slice(0, 300),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { billId, totalAmount, subtotal };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveSalesPrediction(params: {
  ownerUid: string;
  businessId: string;
  prediction: Omit<SalesPrediction, 'id' | 'ownerUid' | 'businessId' | 'createdAt'>;
}): Promise<string> {
  const path = `businesses/${params.businessId}/salesPredictions`;
  try {
    const ref = doc(collection(db, 'businesses', params.businessId, 'salesPredictions'));
    await setDoc(ref, {
      ownerUid: params.ownerUid,
      businessId: params.businessId,
      horizonDays: params.prediction.horizonDays,
      modelName: params.prediction.modelName.slice(0, 100),
      r2Score: Number(params.prediction.r2Score),
      mae: Number(params.prediction.mae),
      historicalDays: Math.round(params.prediction.historicalDays),
      predictedTotal: Number(params.prediction.predictedTotal),
      forecastPoints: params.prediction.forecastPoints.slice(0, 31),
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(
  businessId: string,
  notificationId: string
): Promise<void> {
  const path = `businesses/${businessId}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'businesses', businessId, 'notifications', notificationId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(
  businessId: string,
  notificationIds: string[]
): Promise<void> {
  if (notificationIds.length === 0) return;
  const path = `businesses/${businessId}/notifications`;
  try {
    const batch = writeBatch(db);
    notificationIds.forEach((id) => {
      batch.update(doc(db, 'businesses', businessId, 'notifications', id), { read: true });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function seedDemoBusiness(ownerUid: string): Promise<string> {
  const path = 'businesses';
  try {
    const bizRef = doc(collection(db, 'businesses'));
    const bizId = bizRef.id;
    const batch = writeBatch(db);

    batch.set(bizRef, {
      ownerUid,
      name: 'Shree Laxmi General & Kirana Mart (Demo)',
      category: 'Retail & Kirana',
      gstin: '27AABCU9603R1ZM',
      currency: 'INR',
      phone: '+91 98201 44512',
      address: 'Shop 14, MG Market Road, Pune, Maharashtra',
      isDemo: true,
      monthlyBudgetLimit: 140000,
      budgetAlertPct: 80,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 32 days of realistic Indian retail income & expense transactions
    const dailyBaseSales = [
      9200, 10450, 8800, 11200, 12600, 15800, 16400,
      9600, 10100, 11400, 10800, 13200, 16900, 17500,
      10300, 11500, 12100, 11900, 14100, 17800, 18200,
      11200, 12400, 13100, 12700, 14900, 18600, 19400,
      12100, 13400, 14200, 15100,
    ];
    dailyBaseSales.forEach((amount, idx) => {
      const daysBack = dailyBaseSales.length - 1 - idx;
      const dateStr = daysAgoIso(daysBack);
      const txRef = doc(collection(db, 'businesses', bizId, 'transactions'));
      batch.set(txRef, {
        ownerUid,
        businessId: bizId,
        type: 'income',
        amount,
        category: 'sales',
        paymentMethod: idx % 3 === 0 ? 'upi' : idx % 3 === 1 ? 'cash' : 'card',
        date: dateStr,
        description: `Counter & UPI daily retail sales (${dateStr})`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const expenses: Array<{
      daysBack: number;
      amount: number;
      category: TransactionCategory;
      method: PaymentMethod;
      desc: string;
    }> = [
      { daysBack: 28, amount: 24000, category: 'rent', method: 'bank_transfer', desc: 'Monthly shop rent — MG Market' },
      { daysBack: 25, amount: 38500, category: 'inventory', method: 'bank_transfer', desc: 'Wholesale FMCG & grains restock (Metro Cash)' },
      { daysBack: 20, amount: 4200, category: 'electricity', method: 'upi', desc: 'MSEDCL commercial electricity bill' },
      { daysBack: 15, amount: 32000, category: 'salaries', method: 'bank_transfer', desc: 'Staff payroll (2 billing & stock assistants)' },
      { daysBack: 12, amount: 29400, category: 'inventory', method: 'upi', desc: 'Edible oil & dairy distributor bill' },
      { daysBack: 7, amount: 3600, category: 'transportation', method: 'cash', desc: 'Tempo delivery & market loading charges' },
      { daysBack: 3, amount: 21500, category: 'inventory', method: 'bank_transfer', desc: 'Beverages & packaged snacks replenishment' },
      { daysBack: 1, amount: 1850, category: 'other_expense', method: 'upi', desc: 'POS thermal rolls & carry bags' },
    ];

    expenses.forEach((exp) => {
      const txRef = doc(collection(db, 'businesses', bizId, 'transactions'));
      batch.set(txRef, {
        ownerUid,
        businessId: bizId,
        type: 'expense',
        amount: exp.amount,
        category: exp.category,
        paymentMethod: exp.method,
        date: daysAgoIso(exp.daysBack),
        description: exp.desc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    // Khata Customers + Entries
    const demoCustomers = [
      {
        name: 'Rajesh Sharma (Hotel Annapurna)',
        phone: '+91 98230 11220',
        email: 'annapurna.kitchen@example.com',
        address: 'Lane 4, Shivaji Nagar',
        credit: 28500,
        repaid: 12000,
        daysBack: 2,
      },
      {
        name: 'Meena Kulkarni (Tiffin Services)',
        phone: '+91 97654 33891',
        email: '',
        address: 'Tilak Road, Pune',
        credit: 14200,
        repaid: 14200,
        daysBack: 5,
      },
      {
        name: 'Suresh Patil (Patil Hostel Mess)',
        phone: '+91 99221 77410',
        email: '',
        address: 'FC Road Annex',
        credit: 41000,
        repaid: 18500,
        daysBack: 1,
      },
      {
        name: 'Anjali Deshmukh',
        phone: '+91 98901 65432',
        email: '',
        address: 'Deccan Gymkhana',
        credit: 6400,
        repaid: 2000,
        daysBack: 4,
      },
    ];

    demoCustomers.forEach((c) => {
      const custRef = doc(collection(db, 'businesses', bizId, 'customers'));
      const custData: Record<string, unknown> = {
        ownerUid,
        businessId: bizId,
        name: c.name,
        phone: c.phone,
        address: c.address,
        totalCredit: c.credit,
        totalRepaid: c.repaid,
        outstandingBalance: c.credit - c.repaid,
        lastActivityDate: daysAgoIso(c.daysBack),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (c.email) custData.email = c.email;
      batch.set(custRef, custData);

      const creditRef = doc(collection(db, 'businesses', bizId, 'khataEntries'));
      batch.set(creditRef, {
        ownerUid,
        businessId: bizId,
        customerId: custRef.id,
        customerName: c.name,
        type: 'credit',
        amount: c.credit,
        date: daysAgoIso(c.daysBack + 6),
        paymentMethod: 'credit',
        notes: 'Monthly bulk grocery & staples supply on Khata',
        createdAt: serverTimestamp(),
      });

      const repayRef = doc(collection(db, 'businesses', bizId, 'khataEntries'));
      batch.set(repayRef, {
        ownerUid,
        businessId: bizId,
        customerId: custRef.id,
        customerName: c.name,
        type: 'repayment',
        amount: c.repaid,
        date: daysAgoIso(c.daysBack),
        paymentMethod: 'upi',
        notes: 'Part settlement via GPay / PhonePe UPI',
        createdAt: serverTimestamp(),
      });
    });

    // Inventory Products + Stock Movements
    const demoProducts = [
      { name: 'Fortune Sunlite Refined Oil (1L)', sku: 'OIL-FOR-1L', category: 'Edible Oils', buy: 122, sell: 145, stock: 64, min: 20, unit: 'pouches' },
      { name: 'India Gate Basmati Rice (5kg)', sku: 'RIC-IG-5K', category: 'Grains & Staples', buy: 460, sell: 540, stock: 8, min: 15, unit: 'bags' },
      { name: 'Tata Salt Iodized (1kg)', sku: 'SLT-TAT-1K', category: 'Essentials', buy: 22, sell: 28, stock: 120, min: 30, unit: 'packs' },
      { name: 'Aashirvaad Shudh Chakki Atta (10kg)', sku: 'FLR-ASH-10K', category: 'Grains & Staples', buy: 385, sell: 445, stock: 6, min: 12, unit: 'bags' },
      { name: 'Amul Taaza Toned Milk (1L)', sku: 'DRY-AML-1L', category: 'Dairy', buy: 62, sell: 72, stock: 34, min: 15, unit: 'cartons' },
      { name: 'Tata Tea Gold (500g)', sku: 'BEV-TTG-500', category: 'Beverages', buy: 235, sell: 285, stock: 24, min: 10, unit: 'packs' },
      { name: 'Surf Excel Quick Wash (1kg)', sku: 'HPC-SRF-1K', category: 'Home Care', buy: 178, sell: 215, stock: 19, min: 10, unit: 'packs' },
      { name: 'Parle-G Family Pack (800g)', sku: 'SNK-PRL-800', category: 'Snacks', buy: 76, sell: 95, stock: 5, min: 12, unit: 'packs' },
    ];

    demoProducts.forEach((p) => {
      const prodRef = doc(collection(db, 'businesses', bizId, 'products'));
      batch.set(prodRef, {
        ownerUid,
        businessId: bizId,
        name: p.name,
        sku: p.sku,
        category: p.category,
        purchasePrice: p.buy,
        sellingPrice: p.sell,
        stockQuantity: p.stock,
        lowStockThreshold: p.min,
        unit: p.unit,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const moveRef = doc(collection(db, 'businesses', bizId, 'stockMovements'));
      batch.set(moveRef, {
        ownerUid,
        businessId: bizId,
        productId: prodRef.id,
        productName: p.name,
        type: 'in',
        quantity: p.stock,
        previousStock: 0,
        newStock: p.stock,
        reason: 'Demo opening inventory batch',
        date: daysAgoIso(14),
        createdAt: serverTimestamp(),
      });
    });

    // Sample Confirmed Invoice
    const invRef = doc(collection(db, 'businesses', bizId, 'invoices'));
    batch.set(invRef, {
      ownerUid,
      businessId: bizId,
      merchantName: 'Metro Wholesale Distributors Pvt Ltd',
      invoiceNumber: 'MWD-2026-8841',
      invoiceDate: daysAgoIso(3),
      subtotal: 18220.34,
      taxAmount: 3279.66,
      totalAmount: 21500,
      status: 'confirmed',
      itemCount: 2,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const item1 = doc(collection(db, 'businesses', bizId, 'invoiceItems'));
    batch.set(item1, {
      ownerUid,
      businessId: bizId,
      invoiceId: invRef.id,
      description: 'Tata Tea Gold 500g (Case of 30)',
      quantity: 30,
      unitPrice: 235,
      lineTotal: 7050,
      createdAt: serverTimestamp(),
    });

    const item2 = doc(collection(db, 'businesses', bizId, 'invoiceItems'));
    batch.set(item2, {
      ownerUid,
      businessId: bizId,
      invoiceId: invRef.id,
      description: 'Fortune Sunlite Oil 1L (Carton of 91)',
      quantity: 91,
      unitPrice: 122.75,
      lineTotal: 11170.34,
      createdAt: serverTimestamp(),
    });

    // Initial Alerts
    const n1 = doc(collection(db, 'businesses', bizId, 'notifications'));
    batch.set(n1, {
      ownerUid,
      businessId: bizId,
      type: 'low_stock',
      title: '3 Products Below Reorder Level',
      message: 'India Gate Basmati Rice, Aashirvaad Atta, and Parle-G Family Pack need restocking.',
      read: false,
      createdAt: serverTimestamp(),
    });

    const n2 = doc(collection(db, 'businesses', bizId, 'notifications'));
    batch.set(n2, {
      ownerUid,
      businessId: bizId,
      type: 'khata_reminder',
      title: 'Pending Khata Collection: ₹43,400',
      message: '3 customers have active credit balances. Review Digital Khata to send payment reminders.',
      read: false,
      createdAt: serverTimestamp(),
    });

    const auditRef = doc(collection(db, 'businesses', bizId, 'auditLogs'));
    batch.set(auditRef, {
      ownerUid,
      businessId: bizId,
      action: 'DEMO_WORKSPACE_CREATED',
      entityType: 'business',
      entityId: bizId,
      summary: 'Initialized isolated Demo Workspace with 32 days of sample retail records.',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return bizId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export type BusinessTyped = Business;
