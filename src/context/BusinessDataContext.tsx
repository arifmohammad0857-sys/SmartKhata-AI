import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { todayIso } from '../lib/formatters';
import { processDueRecurringTransactions } from '../services/firestoreService';
import { useAuth } from './AuthContext';
import type {
  AppNotification,
  AuditLog,
  Customer,
  Invoice,
  InvoiceItem,
  KhataEntry,
  Product,
  RecurringTransaction,
  SalesPrediction,
  StockMovement,
  SubscriptionRecord,
  Transaction,
} from '../types';

interface BusinessDataContextValue {
  loading: boolean;
  transactions: Transaction[];
  recurringTransactions: RecurringTransaction[];
  autoLoggedCount: number;
  dismissAutoLoggedNotice: () => void;
  customers: Customer[];
  khataEntries: KhataEntry[];
  invoices: Invoice[];
  invoiceItems: InvoiceItem[];
  products: Product[];
  stockMovements: StockMovement[];
  salesPredictions: SalesPrediction[];
  subscriptions: SubscriptionRecord[];
  notifications: AppNotification[];
  auditLogs: AuditLog[];
}

const BusinessDataContext = createContext<BusinessDataContextValue | null>(null);

export const BusinessDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { firebaseUser, selectedBusinessId } = useAuth();
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [recurringTransactions, setRecurringTransactions] = useState<RecurringTransaction[]>([]);
  const [autoLoggedCount, setAutoLoggedCount] = useState(0);
  const [txReady, setTxReady] = useState(false);
  const [recReady, setRecReady] = useState(false);
  const processingRecurringRef = useRef(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [khataEntries, setKhataEntries] = useState<KhataEntry[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [invoiceItems, setInvoiceItems] = useState<InvoiceItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [salesPredictions, setSalesPredictions] = useState<SalesPrediction[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified || !selectedBusinessId) {
      setTransactions([]);
      setRecurringTransactions([]);
      setAutoLoggedCount(0);
      setTxReady(false);
      setRecReady(false);
      setCustomers([]);
      setKhataEntries([]);
      setInvoices([]);
      setInvoiceItems([]);
      setProducts([]);
      setStockMovements([]);
      setSalesPredictions([]);
      setSubscriptions([]);
      setNotifications([]);
      setAuditLogs([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setTxReady(false);
    setRecReady(false);
    const uid = firebaseUser.uid;
    const bizId = selectedBusinessId;
    let initialLoaded = 0;
    const markLoaded = () => {
      initialLoaded += 1;
      if (initialLoaded >= 4) setLoading(false);
    };

    const listen = <T extends { id: string }>(
      subcol: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      sortFn?: (a: T, b: T) => number,
      countTowardsReady = false,
      onInitial?: () => void
    ) => {
      const path = `businesses/${bizId}/${subcol}`;
      const q = query(collection(db, 'businesses', bizId, subcol), where('ownerUid', '==', uid));
      let initialized = false;
      return onSnapshot(
        q,
        (snap) => {
          const items = snap.docs.map(
            (d) =>
              ({
                id: d.id,
                ...(d.data() as Omit<T, 'id'>),
              }) as T
          );
          if (sortFn) items.sort(sortFn);
          setter(items);
          if (!initialized) {
            initialized = true;
            if (onInitial) onInitial();
          }
          if (countTowardsReady) markLoaded();
        },
        (error) => handleFirestoreError(error, OperationType.LIST, path)
      );
    };

    const tsSeconds = (v: unknown): number => {
      if (v && typeof v === 'object' && 'seconds' in v) {
        return Number((v as { seconds: number }).seconds);
      }
      return 0;
    };

    const unsubs = [
      listen<Transaction>(
        'transactions',
        setTransactions,
        (a, b) => b.date.localeCompare(a.date) || tsSeconds(b.createdAt) - tsSeconds(a.createdAt),
        true,
        () => setTxReady(true)
      ),
      listen<RecurringTransaction>(
        'recurringTransactions',
        setRecurringTransactions,
        (a, b) =>
          Number(b.isActive) - Number(a.isActive) ||
          a.nextRunDate.localeCompare(b.nextRunDate),
        false,
        () => setRecReady(true)
      ),
      listen<Customer>(
        'customers',
        setCustomers,
        (a, b) => b.outstandingBalance - a.outstandingBalance || a.name.localeCompare(b.name),
        true
      ),
      listen<KhataEntry>(
        'khataEntries',
        setKhataEntries,
        (a, b) => b.date.localeCompare(a.date) || tsSeconds(b.createdAt) - tsSeconds(a.createdAt)
      ),
      listen<Invoice>(
        'invoices',
        setInvoices,
        (a, b) => b.invoiceDate.localeCompare(a.invoiceDate) || tsSeconds(b.createdAt) - tsSeconds(a.createdAt)
      ),
      listen<InvoiceItem>('invoiceItems', setInvoiceItems),
      listen<Product>(
        'products',
        setProducts,
        (a, b) => a.name.localeCompare(b.name),
        true
      ),
      listen<StockMovement>(
        'stockMovements',
        setStockMovements,
        (a, b) => b.date.localeCompare(a.date) || tsSeconds(b.createdAt) - tsSeconds(a.createdAt)
      ),
      listen<SalesPrediction>(
        'salesPredictions',
        setSalesPredictions,
        (a, b) => tsSeconds(b.createdAt) - tsSeconds(a.createdAt)
      ),
      listen<SubscriptionRecord>(
        'subscriptions',
        setSubscriptions,
        (a, b) => tsSeconds(b.activatedAt) - tsSeconds(a.activatedAt)
      ),
      listen<AppNotification>(
        'notifications',
        setNotifications,
        (a, b) => tsSeconds(b.createdAt) - tsSeconds(a.createdAt),
        true
      ),
      listen<AuditLog>(
        'auditLogs',
        setAuditLogs,
        (a, b) => tsSeconds(b.createdAt) - tsSeconds(a.createdAt)
      ),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [firebaseUser, selectedBusinessId]);

  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified || !selectedBusinessId) return;
    if (!txReady || !recReady || processingRecurringRef.current) return;

    const today = todayIso();
    const hasDue = recurringTransactions.some(
      (s) =>
        s.isActive &&
        s.nextRunDate <= today &&
        (!s.endDate || s.nextRunDate <= s.endDate)
    );
    if (!hasDue) return;

    processingRecurringRef.current = true;
    const existingIds = new Set(transactions.map((t) => t.id));
    void processDueRecurringTransactions({
      ownerUid: firebaseUser.uid,
      businessId: selectedBusinessId,
      schedules: recurringTransactions,
      existingTransactionIds: existingIds,
    })
      .then((count) => {
        if (count > 0) {
          setAutoLoggedCount((prev) => prev + count);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        processingRecurringRef.current = false;
      });
  }, [firebaseUser, selectedBusinessId, txReady, recReady, recurringTransactions, transactions]);

  return (
    <BusinessDataContext.Provider
      value={{
        loading,
        transactions,
        recurringTransactions,
        autoLoggedCount,
        dismissAutoLoggedNotice: () => setAutoLoggedCount(0),
        customers,
        khataEntries,
        invoices,
        invoiceItems,
        products,
        stockMovements,
        salesPredictions,
        subscriptions,
        notifications,
        auditLogs,
      }}
    >
      {children}
    </BusinessDataContext.Provider>
  );
};

export function useBusinessData(): BusinessDataContextValue {
  const ctx = useContext(BusinessDataContext);
  if (!ctx) {
    throw new Error('useBusinessData must be used within BusinessDataProvider');
  }
  return ctx;
}
