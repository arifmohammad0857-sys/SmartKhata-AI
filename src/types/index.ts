export type NavSection =
  | 'dashboard'
  | 'transactions'
  | 'invoices'
  | 'khata'
  | 'inventory'
  | 'forecast'
  | 'assistant'
  | 'reports'
  | 'subscription'
  | 'settings';

export type SubscriptionTier = 'free' | 'starter' | 'professional' | 'business';

export type TransactionType = 'income' | 'expense';

export type TransactionCategory =
  | 'sales'
  | 'rent'
  | 'salaries'
  | 'inventory'
  | 'electricity'
  | 'transportation'
  | 'other_income'
  | 'other_expense';

export type PaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'card' | 'credit';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  photoURL?: string;
  subscriptionTier: SubscriptionTier;
  subscriptionStatus: 'active' | 'simulated';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Business {
  id: string;
  ownerUid: string;
  name: string;
  category: string;
  gstin?: string;
  currency: 'INR';
  phone?: string;
  address?: string;
  upiId?: string;
  isDemo: boolean;
  monthlyBudgetLimit?: number;
  budgetAlertPct?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Transaction {
  id: string;
  ownerUid: string;
  businessId: string;
  type: TransactionType;
  amount: number;
  category: TransactionCategory;
  paymentMethod: PaymentMethod;
  date: string; // YYYY-MM-DD
  description: string;
  invoiceId?: string;
  recurringId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type RecurringFrequency = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export const RECURRING_FREQUENCY_LABELS: Record<RecurringFrequency, string> = {
  weekly: 'Weekly',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  yearly: 'Yearly',
};

export interface RecurringTransaction {
  id: string;
  ownerUid: string;
  businessId: string;
  title: string;
  type: TransactionType;
  amount: number;
  category: TransactionCategory;
  paymentMethod: PaymentMethod;
  frequency: RecurringFrequency;
  startDate: string; // YYYY-MM-DD
  nextRunDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  description: string;
  isActive: boolean;
  lastRunDate?: string; // YYYY-MM-DD
  totalLoggedCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Customer {
  id: string;
  ownerUid: string;
  businessId: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  totalCredit: number;
  totalRepaid: number;
  outstandingBalance: number;
  lastActivityDate?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface KhataEntry {
  id: string;
  ownerUid: string;
  businessId: string;
  customerId: string;
  customerName: string;
  type: 'credit' | 'repayment';
  amount: number;
  date: string;
  paymentMethod: PaymentMethod;
  notes: string;
  createdAt?: unknown;
}

export interface InvoiceLineItemDraft {
  description: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Invoice {
  id: string;
  ownerUid: string;
  businessId: string;
  merchantName: string;
  invoiceNumber: string;
  invoiceDate: string;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  status: 'confirmed' | 'draft';
  transactionId?: string;
  itemCount: number;
  scanImageDataUrl?: string;
  scanFileName?: string;
  scanMimeType?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InvoiceItem {
  id: string;
  ownerUid: string;
  businessId: string;
  invoiceId: string;
  description: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  createdAt?: unknown;
}

export interface Product {
  id: string;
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
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StockMovement {
  id: string;
  ownerUid: string;
  businessId: string;
  productId: string;
  productName: string;
  type: 'in' | 'out' | 'adjustment';
  quantity: number;
  previousStock: number;
  newStock: number;
  reason: string;
  date: string;
  createdAt?: unknown;
}

export interface ForecastPoint {
  date: string;
  predicted: number;
  lowerBound: number;
  upperBound: number;
}

export interface SalesPrediction {
  id: string;
  ownerUid: string;
  businessId: string;
  horizonDays: number;
  modelName: string;
  r2Score: number;
  mae: number;
  historicalDays: number;
  predictedTotal: number;
  forecastPoints: ForecastPoint[];
  createdAt?: unknown;
}

export interface SubscriptionRecord {
  id: string;
  ownerUid: string;
  businessId: string;
  tier: SubscriptionTier;
  priceInr: number;
  billingCycle: 'monthly';
  status: 'active' | 'simulated';
  activatedAt?: unknown;
}

export interface AppNotification {
  id: string;
  ownerUid: string;
  businessId: string;
  type: 'low_stock' | 'khata_reminder' | 'forecast' | 'budget_alert' | 'system';
  title: string;
  message: string;
  read: boolean;
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  ownerUid: string;
  businessId: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt?: unknown;
}

export const CATEGORY_LABELS: Record<TransactionCategory, string> = {
  sales: 'Sales Revenue',
  rent: 'Shop / Office Rent',
  salaries: 'Staff Salaries',
  inventory: 'Inventory Purchase',
  electricity: 'Electricity & Utilities',
  transportation: 'Transportation & Freight',
  other_income: 'Other Income',
  other_expense: 'Other Expenses',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  upi: 'UPI',
  bank_transfer: 'Bank Transfer',
  card: 'Card',
  credit: 'Credit (Khata)',
};

export interface PlanDefinition {
  tier: SubscriptionTier;
  name: string;
  audience: string;
  priceInr: number;
  txLimit: string;
  aiScans: string;
  businesses: string;
  mlForecast: string;
  reports: string;
  highlights: string[];
}

export const SUBSCRIPTION_PLANS: PlanDefinition[] = [
  {
    tier: 'free',
    name: 'Free',
    audience: 'For micro-merchants starting digital books',
    priceInr: 0,
    txLimit: '100 transactions / mo',
    aiScans: '5 AI invoice scans / mo',
    businesses: '1 business workspace',
    mlForecast: '7-day basic trend',
    reports: 'CSV exports',
    highlights: [
      'Income & expense ledger',
      'Digital Khata for up to 25 customers',
      'Inventory tracking & low-stock alerts',
    ],
  },
  {
    tier: 'starter',
    name: 'Starter',
    audience: 'For growing kirana & retail shops',
    priceInr: 99,
    txLimit: '1,000 transactions / mo',
    aiScans: '30 AI invoice scans / mo',
    businesses: '2 business workspaces',
    mlForecast: '14-day Ridge ML forecast',
    reports: 'CSV + Excel (.xlsx)',
    highlights: [
      'Unlimited Khata customers & WhatsApp reminders',
      'Gemini AI Business Assistant',
      'Automated stock movement audit log',
    ],
  },
  {
    tier: 'professional',
    name: 'Professional',
    audience: 'For multi-counter retail & wholesalers',
    priceInr: 249,
    txLimit: 'Unlimited transactions',
    aiScans: '150 AI invoice scans / mo',
    businesses: '5 business workspaces',
    mlForecast: '30-day seasonal ML forecast',
    reports: 'PDF + CSV + Excel',
    highlights: [
      'Priority Gemini multimodal invoice OCR',
      'Full P&L, Credit & Valuation PDF reports',
      'Confidence-band revenue forecasting',
    ],
  },
  {
    tier: 'business',
    name: 'Business',
    audience: 'For established distributors & chains',
    priceInr: 499,
    txLimit: 'Unlimited transactions',
    aiScans: 'Unlimited AI invoice scans',
    businesses: 'Unlimited workspaces',
    mlForecast: '30-day ML + custom horizons',
    reports: 'All exports + Audit pack',
    highlights: [
      'GSTIN-ready multi-business consolidation',
      'Full immutable financial audit trail',
      'Dedicated advisory insights & priority support',
    ],
  },
];
