import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Copy,
  FileDown,
  Minus,
  Package,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBusinessData } from '../context/BusinessDataContext';
import { exportReportPDF, formatINR, todayIso } from '../lib/formatters';
import { createCounterBillSale } from '../services/firestoreService';
import { PaymentMethod, Product } from '../types';

interface QuickBillModalProps {
  open: boolean;
  onClose: () => void;
  onManageInventory?: () => void;
}

interface CartRow {
  product: Product;
  quantity: number;
  unitPrice: number;
}

interface CompletedReceipt {
  billId: string;
  date: string;
  items: CartRow[];
  subtotal: number;
  discount: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  customerLabel: string;
}

const BILL_METHODS: Array<{ id: PaymentMethod; label: string }> = [
  { id: 'cash', label: 'Cash' },
  { id: 'upi', label: 'UPI' },
  { id: 'card', label: 'Card' },
  { id: 'bank_transfer', label: 'Bank' },
  { id: 'credit', label: 'Khata (Udhar)' },
];

export const QuickBillModal: React.FC<QuickBillModalProps> = ({
  open,
  onClose,
  onManageInventory,
}) => {
  const { firebaseUser, selectedBusiness } = useAuth();
  const { products, customers } = useBusinessData();

  const [skuSearch, setSkuSearch] = useState('');
  const [cart, setCart] = useState<CartRow[]>([]);
  const [discountInput, setDiscountInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [walkInName, setWalkInName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [upiQrUrl, setUpiQrUrl] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<CompletedReceipt | null>(null);
  const [copiedReceipt, setCopiedReceipt] = useState(false);

  const filteredProducts = useMemo(() => {
    const q = skuSearch.trim().toLowerCase();
    return products
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        if (a.stockQuantity > 0 && b.stockQuantity <= 0) return -1;
        if (a.stockQuantity <= 0 && b.stockQuantity > 0) return 1;
        return a.name.localeCompare(b.name);
      });
  }, [products, skuSearch]);

  const subtotal = useMemo(() => {
    return Number(
      cart.reduce((sum, r) => sum + r.quantity * r.unitPrice, 0).toFixed(2)
    );
  }, [cart]);

  const parsedDiscount = Math.max(0, Math.min(subtotal, Number(discountInput) || 0));
  const netTotal = Number((subtotal - parsedDiscount).toFixed(2));

  useEffect(() => {
    let cancelled = false;
    if (
      !open ||
      receipt ||
      paymentMethod !== 'upi' ||
      !selectedBusiness?.upiId ||
      netTotal <= 0
    ) {
      setUpiQrUrl(null);
      return;
    }

    const query = new URLSearchParams({
      pa: selectedBusiness.upiId.trim(),
      pn: selectedBusiness.name.slice(0, 50) || 'SmartKhata Merchant',
      am: netTotal.toFixed(2),
      cu: 'INR',
      tn: `Counter Bill (${cart.length} items)`,
    });
    const uri = `upi://pay?${query.toString()}`;

    QRCode.toDataURL(uri, {
      width: 180,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#101B2B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setUpiQrUrl(url);
      })
      .catch(() => {
        if (!cancelled) setUpiQrUrl(null);
      });

    return () => {
      cancelled = true;
    };
  }, [open, receipt, paymentMethod, selectedBusiness?.upiId, selectedBusiness?.name, netTotal, cart.length]);

  if (!open) return null;

  const resetForNewBill = () => {
    setCart([]);
    setDiscountInput('');
    setWalkInName('');
    setSelectedCustomerId('');
    setPaymentMethod('cash');
    setError(null);
    setReceipt(null);
    setCopiedReceipt(false);
  };

  const addToCart = (product: Product) => {
    setError(null);
    if (product.stockQuantity <= 0) {
      setError(`${product.name} is out of stock.`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((r) => r.product.id === product.id);
      if (existing) {
        if (existing.quantity + 1 > product.stockQuantity) {
          setError(`Only ${product.stockQuantity} ${product.unit} available for ${product.name}.`);
          return prev;
        }
        return prev.map((r) =>
          r.product.id === product.id ? { ...r, quantity: r.quantity + 1 } : r
        );
      }
      return [...prev, { product, quantity: 1, unitPrice: product.sellingPrice }];
    });
  };

  const updateCartQty = (productId: string, nextQty: number) => {
    setError(null);
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((r) => r.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((r) => {
        if (r.product.id !== productId) return r;
        const clamped = Math.min(nextQty, r.product.stockQuantity);
        if (nextQty > r.product.stockQuantity) {
          setError(`Max available stock is ${r.product.stockQuantity} ${r.product.unit}.`);
        }
        return { ...r, quantity: clamped };
      })
    );
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !selectedBusiness) return;
    if (cart.length === 0) {
      setError('Add at least one item from inventory to bill.');
      return;
    }
    const selectedCustomer =
      paymentMethod === 'credit'
        ? customers.find((c) => c.id === selectedCustomerId) ?? null
        : null;

    if (paymentMethod === 'credit' && !selectedCustomer) {
      setError('Select a Khata customer for Udhar billing.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const billDate = todayIso();
      const res = await createCounterBillSale({
        ownerUid: firebaseUser.uid,
        businessId: selectedBusiness.id,
        items: cart,
        discount: parsedDiscount,
        paymentMethod,
        customer: selectedCustomer,
        walkInName,
        date: billDate,
      });

      setReceipt({
        billId: res.billId,
        date: billDate,
        items: cart,
        subtotal: res.subtotal,
        discount: parsedDiscount,
        totalAmount: res.totalAmount,
        paymentMethod,
        customerLabel: selectedCustomer
          ? `${selectedCustomer.name} (Khata)`
          : walkInName.trim() || 'Walk-in Customer',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete counter bill.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadPdfReceipt = () => {
    if (!receipt) return;
    const bizName = selectedBusiness?.name || 'SmartKhata Merchant';
    const headers = ['Item', 'Qty', 'Rate (INR)', 'Line Total (INR)'];
    const rows: (string | number)[][] = receipt.items.map((item) => [
      item.product.name,
      `${item.quantity} ${item.product.unit}`,
      item.unitPrice,
      Number((item.quantity * item.unitPrice).toFixed(2)),
    ]);
    if (receipt.discount > 0) {
      rows.push(['Discount', '-', '-', -receipt.discount]);
    }
    exportReportPDF(
      `bill-${receipt.date}-${receipt.billId.slice(0, 6)}.pdf`,
      'COUNTER SALE BILL',
      bizName,
      `Bill ID: ${receipt.billId.slice(0, 10).toUpperCase()}  |  Customer: ${receipt.customerLabel}`,
      headers,
      rows,
      [
        { label: 'Bill Date', value: receipt.date },
        { label: 'Payment Method', value: receipt.paymentMethod.toUpperCase() },
        { label: 'Net Payable', value: formatINR(receipt.totalAmount) },
      ],
      ['NET TOTAL', '', '', receipt.totalAmount]
    );
  };

  const handleCopyWhatsappReceipt = async () => {
    if (!receipt) return;
    const bizName = selectedBusiness?.name || 'Our Store';
    const lines = receipt.items.map(
      (i) => `• ${i.product.name} (${i.quantity} ${i.product.unit} × ${formatINR(i.unitPrice)}) = ${formatINR(i.quantity * i.unitPrice)}`
    );
    const msg = [
      `*${bizName} — Bill Receipt*`,
      `Date: ${receipt.date} | Customer: ${receipt.customerLabel}`,
      ...lines,
      receipt.discount > 0 ? `Discount: -${formatINR(receipt.discount)}` : '',
      `*Total: ${formatINR(receipt.totalAmount)}* (${receipt.paymentMethod === 'credit' ? 'Added to Khata' : `Paid via ${receipt.paymentMethod.toUpperCase()}`})`,
      'Thank you for shopping with us!',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(msg);
      setCopiedReceipt(true);
      setTimeout(() => setCopiedReceipt(false), 2500);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-white border border-slate-200 rounded-xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#101B2B] text-[#10B981] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#101B2B]">
                Quick Counter Bill
              </h2>
              <p className="text-xs text-slate-500">
                Bill items in seconds — auto-deducts stock and logs to Sales or Khata
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Quick Counter Bill"
            className="p-1.5 rounded-lg text-slate-400 hover:text-[#101B2B] hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {receipt ? (
          <div className="p-6 overflow-y-auto flex-1 flex flex-col items-center justify-center text-center">
            <div className="w-full max-w-md space-y-5">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-[#10B981] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-[#101B2B]">
                  {receipt.paymentMethod === 'credit'
                    ? 'Khata Bill Recorded & Stock Updated'
                    : 'Counter Sale Completed & Stock Updated'}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {receipt.customerLabel} · {receipt.date} · {receipt.items.length} item(s)
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-left space-y-2 text-xs">
                {receipt.items.map((item) => (
                  <div
                    key={item.product.id}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="text-slate-700 truncate">
                      {item.product.name} × {item.quantity}
                    </span>
                    <span className="font-mono-tabular font-medium text-[#101B2B] shrink-0">
                      {formatINR(item.quantity * item.unitPrice)}
                    </span>
                  </div>
                ))}
                {receipt.discount > 0 && (
                  <div className="flex items-center justify-between text-rose-700 pt-1 border-t border-slate-200">
                    <span>Discount</span>
                    <span className="font-mono-tabular">-{formatINR(receipt.discount)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-sm font-bold text-[#101B2B]">
                  <span>Net Total ({receipt.paymentMethod.toUpperCase()})</span>
                  <span className="font-mono-tabular">{formatINR(receipt.totalAmount)}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadPdfReceipt}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#101B2B] text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  Download Bill (PDF)
                </button>
                <button
                  type="button"
                  onClick={handleCopyWhatsappReceipt}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-[#101B2B] text-xs font-medium hover:bg-slate-50 cursor-pointer"
                >
                  {copiedReceipt ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#10B981]" />
                      WhatsApp Bill Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#10B981]" />
                      Copy WhatsApp Bill
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={resetForNewBill}
                  className="text-xs font-semibold text-[#10B981] hover:underline cursor-pointer"
                >
                  Start New Counter Bill
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetForNewBill();
                    onClose();
                  }}
                  className="text-xs text-slate-500 hover:underline cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleCheckout}
            className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden"
          >
            {/* Left Catalog Column */}
            <div className="lg:col-span-7 border-b lg:border-b-0 lg:border-r border-slate-100 flex flex-col min-h-0">
              <div className="p-4 border-b border-slate-100">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={skuSearch}
                    onChange={(e) => setSkuSearch(e.target.value)}
                    placeholder="Search inventory items by name, SKU, or category..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4">
                {products.length === 0 ? (
                  <div className="py-12 text-center space-y-2">
                    <Package className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-sm font-medium text-[#101B2B]">
                      No products in inventory yet
                    </p>
                    <p className="text-xs text-slate-500">
                      Add SKUs in Inventory to unlock instant counter billing and auto stock deduction.
                    </p>
                    {onManageInventory && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onManageInventory();
                        }}
                        className="mt-2 px-4 py-2 rounded-lg bg-[#101B2B] text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
                      >
                        Go to Inventory
                      </button>
                    )}
                  </div>
                ) : filteredProducts.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    No inventory items match "{skuSearch}".
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {filteredProducts.map((p) => {
                      const inCart = cart.find((c) => c.product.id === p.id);
                      const outOfStock = p.stockQuantity <= 0;
                      const lowStock = p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={outOfStock}
                          onClick={() => addToCart(p)}
                          className={`text-left p-3 rounded-xl border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            inCart
                              ? 'border-[#10B981] bg-emerald-50/40'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[#101B2B] truncate">
                                {p.name}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {p.sku} ·{' '}
                                <span
                                  className={
                                    outOfStock
                                      ? 'text-rose-600 font-medium'
                                      : lowStock
                                      ? 'text-amber-700 font-medium'
                                      : ''
                                  }
                                >
                                  {p.stockQuantity} {p.unit} left
                                </span>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono-tabular text-xs font-bold text-[#101B2B]">
                                {formatINR(p.sellingPrice)}
                              </div>
                              {inCart && (
                                <div className="text-[11px] font-semibold text-[#10B981]">
                                  × {inCart.quantity} in bill
                                </div>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right Bill Cart & Payment Column */}
            <div className="lg:col-span-5 flex flex-col min-h-0 bg-slate-50/60">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#101B2B]">
                  Current Bill ({cart.length} {cart.length === 1 ? 'item' : 'items'})
                </span>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCart([])}
                    className="text-[11px] text-slate-500 hover:text-rose-600 cursor-pointer"
                  >
                    Clear items
                  </button>
                )}
              </div>

              {error && (
                <div className="mx-4 mt-3 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {error}
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {cart.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    Tap products on the left to build a quick counter bill.
                  </div>
                ) : (
                  cart.map((row) => (
                    <div
                      key={row.product.id}
                      className="bg-white border border-slate-200 rounded-lg p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#101B2B] truncate">
                            {row.product.name}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono-tabular">
                            {formatINR(row.unitPrice)} / {row.product.unit}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => updateCartQty(row.product.id, 0)}
                          aria-label={`Remove ${row.product.name}`}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50">
                          <button
                            type="button"
                            onClick={() => updateCartQty(row.product.id, row.quantity - 1)}
                            className="p-1.5 text-slate-600 hover:text-[#101B2B] cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={row.product.stockQuantity}
                            value={row.quantity}
                            onChange={(e) =>
                              updateCartQty(row.product.id, Math.max(1, Number(e.target.value) || 1))
                            }
                            className="w-12 text-center text-xs font-mono-tabular font-semibold bg-transparent focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => updateCartQty(row.product.id, row.quantity + 1)}
                            className="p-1.5 text-slate-600 hover:text-[#101B2B] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="font-mono-tabular text-xs font-bold text-[#101B2B]">
                          {formatINR(row.quantity * row.unitPrice)}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Checkout Controls */}
              <div className="p-4 bg-white border-t border-slate-200 space-y-3 shrink-0">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Discount (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={subtotal}
                      step="1"
                      value={discountInput}
                      onChange={(e) => setDiscountInput(e.target.value)}
                      placeholder="0"
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Customer (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      disabled={paymentMethod === 'credit'}
                      value={walkInName}
                      onChange={(e) => setWalkInName(e.target.value)}
                      placeholder="Walk-in name"
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981] disabled:bg-slate-50"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Payment Mode
                  </label>
                  <div className="grid grid-cols-5 gap-1">
                    {BILL_METHODS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMethod(m.id)}
                        className={`px-1.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap truncate ${
                          paymentMethod === m.id
                            ? 'bg-[#101B2B] text-white border-[#101B2B]'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {paymentMethod === 'credit' && (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Select Khata Customer *
                    </label>
                    <select
                      required
                      value={selectedCustomerId}
                      onChange={(e) => setSelectedCustomerId(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#10B981]"
                    >
                      <option value="">Choose customer for Udhar...</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} (Due: {formatINR(c.outstandingBalance, false)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {paymentMethod === 'upi' && netTotal > 0 && (
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-3">
                    {upiQrUrl ? (
                      <img
                        src={upiQrUrl}
                        alt="Counter UPI Payment QR"
                        className="w-16 h-16 rounded-md bg-white border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-md bg-white border border-slate-200 flex items-center justify-center shrink-0">
                        <QrCode className="w-5 h-5 text-slate-400" />
                      </div>
                    )}
                    <div className="min-w-0 text-[11px] text-slate-600">
                      {selectedBusiness?.upiId ? (
                        <>
                          <div className="font-semibold text-[#101B2B] truncate">
                            Scan to Pay {formatINR(netTotal)}
                          </div>
                          <div className="font-mono-tabular text-slate-500 truncate">
                            UPI: {selectedBusiness.upiId}
                          </div>
                        </>
                      ) : (
                        <div>
                          Save your Merchant UPI ID in Settings or Digital Khata to show live counter QR codes here.
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-1">
                  <div>
                    <div className="text-[11px] text-slate-500">Net Payable</div>
                    <div className="font-mono-tabular text-xl font-bold text-[#101B2B]">
                      {formatINR(netTotal)}
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting || cart.length === 0 || netTotal <= 0}
                    className="px-4 py-2.5 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-emerald-600 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    {submitting
                      ? 'Completing...'
                      : paymentMethod === 'credit'
                      ? 'Bill to Khata'
                      : 'Complete Sale'}
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
