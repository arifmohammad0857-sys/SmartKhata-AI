import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Edit2,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { QuickBillModal } from '../components/QuickBillModal';
import { useAuth } from '../context/AuthContext';
import { useBusinessData } from '../context/BusinessDataContext';
import { formatINR } from '../lib/formatters';
import {
  adjustProductStock,
  createProduct,
  deleteProduct,
  updateProduct,
} from '../services/firestoreService';
import { Product } from '../types';

export const InventoryView: React.FC = () => {
  const { firebaseUser, selectedBusiness } = useAuth();
  const { products, stockMovements, loading } = useBusinessData();

  const [tab, setTab] = useState<'products' | 'movements'>('products');
  const [search, setSearch] = useState('');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [quickBillOpen, setQuickBillOpen] = useState(false);

  // Add / Edit Product Modal
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [editingProd, setEditingProd] = useState<Product | null>(null);
  const [pName, setPName] = useState('');
  const [pSku, setPSku] = useState('');
  const [pCat, setPCat] = useState('General');
  const [pBuy, setPBuy] = useState('');
  const [pSell, setPSell] = useState('');
  const [pStock, setPStock] = useState('');
  const [pThreshold, setPThreshold] = useState('10');
  const [pUnit, setPUnit] = useState('pcs');
  const [prodError, setProdError] = useState<string | null>(null);
  const [savingProd, setSavingProd] = useState(false);

  // Stock Movement Modal
  const [stockModalProd, setStockModalProd] = useState<Product | null>(null);
  const [moveType, setMoveType] = useState<'in' | 'out' | 'adjustment'>('in');
  const [moveQty, setMoveQty] = useState('');
  const [moveReason, setMoveReason] = useState('');
  const [moveError, setMoveError] = useState<string | null>(null);
  const [savingMove, setSavingMove] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const valuation = useMemo(() => {
    let costValue = 0;
    let retailValue = 0;
    let lowStockCount = 0;
    products.forEach((p) => {
      costValue += p.purchasePrice * p.stockQuantity;
      retailValue += p.sellingPrice * p.stockQuantity;
      if (p.stockQuantity <= p.lowStockThreshold) lowStockCount += 1;
    });
    return {
      costValue,
      retailValue,
      potentialMargin: retailValue - costValue,
      lowStockCount,
    };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (onlyLowStock && p.stockQuantity > p.lowStockThreshold) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.sku.toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [products, search, onlyLowStock]);

  const openAddProduct = () => {
    setEditingProd(null);
    setPName('');
    setPSku('');
    setPCat('General');
    setPBuy('');
    setPSell('');
    setPStock('0');
    setPThreshold('10');
    setPUnit('pcs');
    setProdError(null);
    setProdModalOpen(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingProd(p);
    setPName(p.name);
    setPSku(p.sku);
    setPCat(p.category);
    setPBuy(String(p.purchasePrice));
    setPSell(String(p.sellingPrice));
    setPStock(String(p.stockQuantity));
    setPThreshold(String(p.lowStockThreshold));
    setPUnit(p.unit);
    setProdError(null);
    setProdModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !selectedBusiness) return;

    const buy = Number(pBuy);
    const sell = Number(pSell);
    const stock = Number(pStock);
    const threshold = Number(pThreshold);

    if (!pName.trim() || !pSku.trim()) {
      setProdError('Product name and SKU are required.');
      return;
    }
    if ([buy, sell, stock, threshold].some((n) => !Number.isFinite(n) || n < 0)) {
      setProdError('Prices, stock, and threshold must be valid non-negative numbers.');
      return;
    }

    setSavingProd(true);
    setProdError(null);
    try {
      if (editingProd) {
        await updateProduct({
          businessId: selectedBusiness.id,
          productId: editingProd.id,
          name: pName,
          sku: pSku,
          category: pCat,
          purchasePrice: buy,
          sellingPrice: sell,
          stockQuantity: stock,
          lowStockThreshold: threshold,
          unit: pUnit,
        });
      } else {
        await createProduct({
          ownerUid: firebaseUser.uid,
          businessId: selectedBusiness.id,
          name: pName,
          sku: pSku,
          category: pCat,
          purchasePrice: buy,
          sellingPrice: sell,
          stockQuantity: stock,
          lowStockThreshold: threshold,
          unit: pUnit,
        });
      }
      setProdModalOpen(false);
    } catch (err) {
      setProdError(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSavingProd(false);
    }
  };

  const handleSaveMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !selectedBusiness || !stockModalProd) return;

    const qty = Number(moveQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      setMoveError('Quantity must be greater than zero.');
      return;
    }

    setSavingMove(true);
    setMoveError(null);
    try {
      await adjustProductStock({
        ownerUid: firebaseUser.uid,
        businessId: selectedBusiness.id,
        product: stockModalProd,
        type: moveType,
        quantity: qty,
        reason: moveReason,
      });
      setStockModalProd(null);
      setMoveQty('');
      setMoveReason('');
    } catch (err) {
      setMoveError(err instanceof Error ? err.message : 'Failed to update stock.');
    } finally {
      setSavingMove(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101B2B]">
            Inventory Management
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage SKUs, cost & retail valuation, low-stock alerts, and stock movements
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setQuickBillOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-[#101B2B] text-xs font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-[#10B981]" />
            Quick Bill
          </button>
          <button
            type="button"
            onClick={openAddProduct}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#101B2B] text-white text-xs font-medium hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Product SKU
          </button>
        </div>
      </div>

      {/* Valuation Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
          <div className="text-xs text-slate-500">Inventory Cost Valuation</div>
          <div className="mt-1 font-mono-tabular text-xl font-bold text-[#101B2B]">
            {formatINR(valuation.costValue)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
          <div className="text-xs text-slate-500">Potential Retail Value</div>
          <div className="mt-1 font-mono-tabular text-xl font-bold text-emerald-700">
            {formatINR(valuation.retailValue)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
          <div className="text-xs text-slate-500">Gross Stock Margin</div>
          <div className="mt-1 font-mono-tabular text-xl font-bold text-[#101B2B]">
            {formatINR(valuation.potentialMargin)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
          <div className="text-xs text-slate-500">Low-Stock SKUs</div>
          <div className="mt-1 font-mono-tabular text-xl font-bold text-amber-700">
            {valuation.lowStockCount} / {products.length}
          </div>
        </div>
      </div>

      {/* Tabs & Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('products')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              tab === 'products' ? 'bg-white text-[#101B2B] shadow-xs' : 'text-slate-600'
            }`}
          >
            Products ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('movements')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              tab === 'movements' ? 'bg-white text-[#101B2B] shadow-xs' : 'text-slate-600'
            }`}
          >
            Stock Movements ({stockMovements.length})
          </button>
        </div>

        {tab === 'products' && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU, product, category..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981]"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyLowStock}
                onChange={(e) => setOnlyLowStock(e.target.checked)}
              />
              Low-stock only
            </label>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading inventory...</div>
        ) : tab === 'products' ? (
          filteredProducts.length === 0 ? (
            <div className="p-10 text-center">
              <Package className="w-7 h-7 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-[#101B2B]">No products found</p>
              <p className="text-xs text-slate-500 mt-1">
                Add SKUs to track inventory valuation and automatic low-stock alerts.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-500">
                    <th className="py-3 px-5">Product & SKU</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Purchase</th>
                    <th className="py-3 px-4 text-right">Selling</th>
                    <th className="py-3 px-4 text-right">Unit Margin</th>
                    <th className="py-3 px-4 text-right">Stock</th>
                    <th className="py-3 px-4 text-right">Cost Value</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredProducts.map((p) => {
                    const isLow = p.stockQuantity <= p.lowStockThreshold;
                    const unitProfit = p.sellingPrice - p.purchasePrice;
                    const marginPct =
                      p.purchasePrice > 0
                        ? (unitProfit / p.purchasePrice) * 100
                        : p.sellingPrice > 0
                        ? 100
                        : 0;
                    const suggestedRestock = Math.max(
                      10,
                      Math.ceil(p.lowStockThreshold * 2 - p.stockQuantity)
                    );
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5">
                          <div className="font-semibold text-[#101B2B]">{p.name}</div>
                          <div className="text-[11px] text-slate-500 font-mono-tabular">
                            {p.sku}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600">{p.category}</td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-slate-600">
                          {formatINR(p.purchasePrice)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular font-medium text-[#101B2B]">
                          {formatINR(p.sellingPrice)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular">
                          <span
                            className={`font-semibold ${
                              unitProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                            }`}
                          >
                            {unitProfit >= 0 ? '+' : ''}
                            {formatINR(unitProfit)}
                          </span>
                          <div className="text-[10px] text-slate-500">
                            {marginPct.toFixed(1)}% markup
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              isLow ? 'text-amber-700' : 'text-emerald-700'
                            }`}
                          >
                            {isLow && <AlertTriangle className="w-3.5 h-3.5" />}
                            {p.stockQuantity} {p.unit}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-[#101B2B]">
                          {formatINR(p.purchasePrice * p.stockQuantity)}
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          {confirmDeleteId === p.id ? (
                            <span className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!firebaseUser || !selectedBusiness) return;
                                  await deleteProduct({
                                    ownerUid: firebaseUser.uid,
                                    businessId: selectedBusiness.id,
                                    productId: p.id,
                                    productName: p.name,
                                  });
                                  setConfirmDeleteId(null);
                                }}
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
                            <span className="inline-flex items-center gap-1.5">
                              {isLow && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setStockModalProd(p);
                                    setMoveType('in');
                                    setMoveQty(String(suggestedRestock));
                                    setMoveReason('Low-stock counter restock');
                                    setMoveError(null);
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
                                >
                                  <Plus className="w-3 h-3" />
                                  Restock
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setStockModalProd(p);
                                  setMoveType('in');
                                  setMoveQty('');
                                  setMoveReason('');
                                  setMoveError(null);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 text-[11px] font-medium text-[#101B2B] hover:bg-slate-50 cursor-pointer"
                              >
                                <ArrowUpDown className="w-3 h-3" />
                                Stock
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditProduct(p)}
                                aria-label="Edit product"
                                className="p-1.5 rounded-md text-slate-500 hover:text-[#101B2B] hover:bg-slate-100 cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(p.id)}
                                aria-label="Delete product"
                                className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : stockMovements.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No stock movements recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-500">
                  <th className="py-3 px-5">Date</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Movement</th>
                  <th className="py-3 px-4 text-right">Qty</th>
                  <th className="py-3 px-4 text-right">Before → After</th>
                  <th className="py-3 px-5">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {stockMovements.map((m) => (
                  <tr key={m.id}>
                    <td className="py-3 px-5 font-mono-tabular text-slate-600">{m.date}</td>
                    <td className="py-3 px-4 font-medium text-[#101B2B]">{m.productName}</td>
                    <td className="py-3 px-4">
                      <span
                        className={
                          m.type === 'in'
                            ? 'text-emerald-700 font-medium'
                            : m.type === 'out'
                            ? 'text-rose-700 font-medium'
                            : 'text-slate-700 font-medium'
                        }
                      >
                        {m.type === 'in' ? 'Stock In' : m.type === 'out' ? 'Stock Out' : 'Adjusted'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular">{m.quantity}</td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-slate-600">
                      {m.previousStock} → {m.newStock}
                    </td>
                    <td className="py-3 px-5 text-slate-600">{m.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Product Modal */}
      {prodModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#101B2B]">
                {editingProd ? 'Edit Product SKU' : 'Add Product SKU'}
              </h2>
              <button
                type="button"
                onClick={() => setProdModalOpen(false)}
                className="p-1 text-slate-400 hover:text-[#101B2B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {prodError && (
              <div className="mb-3 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {prodError}
              </div>
            )}
            <form onSubmit={handleSaveProduct} className="space-y-3.5">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    SKU Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={pSku}
                    onChange={(e) => setPSku(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 font-mono-tabular"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category *
                  </label>
                  <input
                    type="text"
                    required
                    value={pCat}
                    onChange={(e) => setPCat(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Unit (pcs, kg, bags) *
                  </label>
                  <input
                    type="text"
                    required
                    value={pUnit}
                    onChange={(e) => setPUnit(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Purchase (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={pBuy}
                    onChange={(e) => setPBuy(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Selling (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={pSell}
                    onChange={(e) => setPSell(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Stock Qty *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={pStock}
                    onChange={(e) => setPStock(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Alert At *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={pThreshold}
                    onChange={(e) => setPThreshold(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 font-mono-tabular"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setProdModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProd}
                  className="px-4 py-2 rounded-lg bg-[#101B2B] text-white text-xs font-medium hover:bg-slate-800 cursor-pointer disabled:opacity-60"
                >
                  {savingProd ? 'Saving...' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {stockModalProd && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#101B2B]">
                Update Stock — {stockModalProd.name}
              </h2>
              <button
                type="button"
                onClick={() => setStockModalProd(null)}
                className="p-1 text-slate-400 hover:text-[#101B2B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Current Stock: <span className="font-mono-tabular font-semibold text-[#101B2B]">{stockModalProd.stockQuantity} {stockModalProd.unit}</span>
            </p>
            {moveError && (
              <div className="mb-3 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {moveError}
              </div>
            )}
            <form onSubmit={handleSaveMovement} className="space-y-3.5">
              <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
                {(['in', 'out', 'adjustment'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setMoveType(t)}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                      moveType === t ? 'bg-white text-[#101B2B] shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {t === 'in' ? 'Stock In (+)' : t === 'out' ? 'Stock Out (-)' : 'Set Exact'}
                  </button>
                ))}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {moveType === 'adjustment' ? 'New Exact Quantity *' : 'Quantity *'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={moveQty}
                  onChange={(e) => setMoveQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Reason
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={moveReason}
                  onChange={(e) => setMoveReason(e.target.value)}
                  placeholder="e.g., Supplier restock or counter sale"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setStockModalProd(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingMove}
                  className="px-4 py-2 rounded-lg bg-[#10B981] text-white text-xs font-medium hover:bg-emerald-600 cursor-pointer disabled:opacity-60"
                >
                  {savingMove ? 'Updating...' : 'Apply Movement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <QuickBillModal open={quickBillOpen} onClose={() => setQuickBillOpen(false)} />
    </div>
  );
};
