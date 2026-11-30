import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Search,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBusinessData } from '../context/BusinessDataContext';
import {
  daysAgoIso,
  exportReportPDF,
  exportToCSV,
  exportToExcel,
  formatINR,
  startOfMonthIso,
  todayIso,
} from '../lib/formatters';
import { CATEGORY_LABELS, PAYMENT_METHOD_LABELS } from '../types';

type ReportKind =
  | 'pnl'
  | 'monthly_revenue'
  | 'expense'
  | 'customer_credit'
  | 'inventory'
  | 'sales_prediction';

type PeriodPreset = 'all' | 'this_month' | 'last_30' | 'last_90' | 'custom';

const REPORT_TABS: Array<{ id: ReportKind; label: string }> = [
  { id: 'pnl', label: 'Profit & Loss' },
  { id: 'monthly_revenue', label: 'Monthly Revenue' },
  { id: 'expense', label: 'Expense Report' },
  { id: 'customer_credit', label: 'Customer Credit' },
  { id: 'inventory', label: 'Inventory Valuation' },
  { id: 'sales_prediction', label: 'Sales Prediction' },
];

const PERIOD_OPTIONS: Array<{ id: PeriodPreset; label: string }> = [
  { id: 'all', label: 'All Time' },
  { id: 'this_month', label: 'This Month' },
  { id: 'last_30', label: 'Last 30 Days' },
  { id: 'last_90', label: 'Last 90 Days' },
  { id: 'custom', label: 'Custom Range' },
];

export const ReportsView: React.FC = () => {
  const { selectedBusiness } = useAuth();
  const { transactions, customers, products, salesPredictions } = useBusinessData();
  const [activeReport, setActiveReport] = useState<ReportKind>('pnl');
  const [period, setPeriod] = useState<PeriodPreset>('all');
  const [customFrom, setCustomFrom] = useState(() => startOfMonthIso(0));
  const [customTo, setCustomTo] = useState(() => todayIso());
  const [searchQuery, setSearchQuery] = useState('');
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const bizName = selectedBusiness?.name || 'SmartKhata AI Business';
  const isDateScopedReport =
    activeReport === 'pnl' ||
    activeReport === 'monthly_revenue' ||
    activeReport === 'expense';

  const dateBounds = useMemo(() => {
    const today = todayIso();
    if (period === 'this_month') {
      return { from: startOfMonthIso(0), to: today, label: `This Month (${startOfMonthIso(0)} to ${today})` };
    }
    if (period === 'last_30') {
      const from = daysAgoIso(30);
      return { from, to: today, label: `Last 30 Days (${from} to ${today})` };
    }
    if (period === 'last_90') {
      const from = daysAgoIso(90);
      return { from, to: today, label: `Last 90 Days (${from} to ${today})` };
    }
    if (period === 'custom') {
      return { from: customFrom, to: customTo, label: `${customFrom || 'Start'} to ${customTo || 'End'}` };
    }
    return { from: '', to: '', label: 'All Recorded Dates' };
  }, [period, customFrom, customTo]);

  const scopedTransactions = useMemo(() => {
    if (!dateBounds.from && !dateBounds.to) return transactions;
    return transactions.filter((t) => {
      if (dateBounds.from && t.date < dateBounds.from) return false;
      if (dateBounds.to && t.date > dateBounds.to) return false;
      return true;
    });
  }, [transactions, dateBounds]);

  const reportData = useMemo<{
    title: string;
    subtitle: string;
    headers: string[];
    rows: (string | number)[][];
    summary: Array<{ label: string; value: string }>;
    totalsRow?: (string | number)[];
  }>(() => {
    if (activeReport === 'pnl') {
      const totalIncome = scopedTransactions
        .filter((t) => t.type === 'income')
        .reduce((s, t) => s + t.amount, 0);
      const totalExpenses = scopedTransactions
        .filter((t) => t.type === 'expense')
        .reduce((s, t) => s + t.amount, 0);
      const netProfit = totalIncome - totalExpenses;

      const byCat: Record<string, { type: string; total: number; count: number }> = {};
      scopedTransactions.forEach((t) => {
        const key = `${t.type}:${t.category}`;
        if (!byCat[key]) {
          byCat[key] = {
            type: t.type === 'income' ? 'Income' : 'Expense',
            total: 0,
            count: 0,
          };
        }
        byCat[key].total += t.amount;
        byCat[key].count += 1;
      });

      const headers = ['Category', 'Type', 'Entries', 'Amount (INR)'];
      const rows = Object.entries(byCat)
        .sort(([, a], [, b]) => a.type.localeCompare(b.type) || b.total - a.total)
        .map(([k, v]) => {
          const cat = k.split(':')[1] as keyof typeof CATEGORY_LABELS;
          return [CATEGORY_LABELS[cat] || cat, v.type, v.count, Number(v.total.toFixed(2))];
        });

      return {
        title: 'Profit & Loss Statement',
        subtitle: `Category-wise income, operating expenses, and net profit · ${dateBounds.label}.`,
        headers,
        rows,
        summary: [
          { label: 'Total Income', value: formatINR(totalIncome) },
          { label: 'Total Expenses', value: formatINR(totalExpenses) },
          { label: 'Net Profit / Loss', value: formatINR(netProfit) },
        ],
        totalsRow:
          rows.length > 0
            ? [
                'Net Profit / Loss',
                netProfit >= 0 ? 'Surplus' : 'Deficit',
                scopedTransactions.length,
                Number(netProfit.toFixed(2)),
              ]
            : undefined,
      };
    }

    if (activeReport === 'monthly_revenue') {
      const byMonth: Record<string, { income: number; expense: number; count: number }> = {};
      scopedTransactions.forEach((t) => {
        const m = t.date.slice(0, 7);
        if (!byMonth[m]) byMonth[m] = { income: 0, expense: 0, count: 0 };
        if (t.type === 'income') byMonth[m].income += t.amount;
        else byMonth[m].expense += t.amount;
        byMonth[m].count += 1;
      });
      const sorted = Object.entries(byMonth).sort(([a], [b]) => b.localeCompare(a));
      const totalIncome = sorted.reduce((s, [, v]) => s + v.income, 0);
      const totalExpense = sorted.reduce((s, [, v]) => s + v.expense, 0);
      const totalCount = sorted.reduce((s, [, v]) => s + v.count, 0);

      return {
        title: 'Monthly Revenue & Cashflow Report',
        subtitle: `Month-by-month revenue, expenses, and net cashflow · ${dateBounds.label}.`,
        headers: ['Month', 'Transactions', 'Revenue (INR)', 'Expenses (INR)', 'Net (INR)'],
        rows: sorted.map(([m, v]) => [
          m,
          v.count,
          Number(v.income.toFixed(2)),
          Number(v.expense.toFixed(2)),
          Number((v.income - v.expense).toFixed(2)),
        ]),
        summary: [
          { label: 'Months Covered', value: String(sorted.length) },
          { label: 'Cumulative Revenue', value: formatINR(totalIncome) },
          { label: 'Cumulative Net', value: formatINR(totalIncome - totalExpense) },
        ],
        totalsRow:
          sorted.length > 0
            ? [
                'Total',
                totalCount,
                Number(totalIncome.toFixed(2)),
                Number(totalExpense.toFixed(2)),
                Number((totalIncome - totalExpense).toFixed(2)),
              ]
            : undefined,
      };
    }

    if (activeReport === 'expense') {
      const expTx = scopedTransactions.filter((t) => t.type === 'expense');
      const totalExp = expTx.reduce((s, t) => s + t.amount, 0);
      return {
        title: 'Detailed Expense Report',
        subtitle: `Itemized business expenses with payment methods and categories · ${dateBounds.label}.`,
        headers: ['Date', 'Category', 'Method', 'Description', 'Amount (INR)'],
        rows: expTx.map((t) => [
          t.date,
          CATEGORY_LABELS[t.category],
          PAYMENT_METHOD_LABELS[t.paymentMethod],
          t.description || '-',
          Number(t.amount.toFixed(2)),
        ]),
        summary: [
          { label: 'Total Expense Entries', value: String(expTx.length) },
          { label: 'Total Expenses', value: formatINR(totalExp) },
        ],
        totalsRow:
          expTx.length > 0
            ? ['Total', `${expTx.length} entries`, '-', '-', Number(totalExp.toFixed(2))]
            : undefined,
      };
    }

    if (activeReport === 'customer_credit') {
      const totalCredit = customers.reduce((s, c) => s + c.totalCredit, 0);
      const totalRepaid = customers.reduce((s, c) => s + c.totalRepaid, 0);
      const totalDue = customers.reduce((s, c) => s + Math.max(0, c.outstandingBalance), 0);
      return {
        title: 'Digital Khata Customer Credit Report',
        subtitle: 'Customer credit extended, repayments collected, and outstanding balances.',
        headers: ['Customer', 'Phone', 'Credit Given (INR)', 'Repaid (INR)', 'Outstanding Due (INR)'],
        rows: customers.map((c) => [
          c.name,
          c.phone || '-',
          Number(c.totalCredit.toFixed(2)),
          Number(c.totalRepaid.toFixed(2)),
          Number(c.outstandingBalance.toFixed(2)),
        ]),
        summary: [
          { label: 'Total Customers', value: String(customers.length) },
          { label: 'Total Collected', value: formatINR(totalRepaid) },
          { label: 'Total Receivable', value: formatINR(totalDue) },
        ],
        totalsRow:
          customers.length > 0
            ? [
                'Total',
                `${customers.length} customers`,
                Number(totalCredit.toFixed(2)),
                Number(totalRepaid.toFixed(2)),
                Number(totalDue.toFixed(2)),
              ]
            : undefined,
      };
    }

    if (activeReport === 'inventory') {
      const costVal = products.reduce((s, p) => s + p.purchasePrice * p.stockQuantity, 0);
      const retailVal = products.reduce((s, p) => s + p.sellingPrice * p.stockQuantity, 0);
      const lowStockCount = products.filter((p) => p.stockQuantity <= p.lowStockThreshold).length;
      return {
        title: 'Inventory Valuation Report',
        subtitle: 'SKU stock quantities, purchase valuation, retail valuation, and reorder flags.',
        headers: ['SKU', 'Product', 'Stock', 'Purchase (INR)', 'Selling (INR)', 'Cost Valuation (INR)', 'Status'],
        rows: products.map((p) => [
          p.sku,
          p.name,
          `${p.stockQuantity} ${p.unit}`,
          Number(p.purchasePrice.toFixed(2)),
          Number(p.sellingPrice.toFixed(2)),
          Number((p.purchasePrice * p.stockQuantity).toFixed(2)),
          p.stockQuantity <= p.lowStockThreshold ? 'Low Stock' : 'Healthy',
        ]),
        summary: [
          { label: 'Total SKUs', value: String(products.length) },
          { label: 'Cost Valuation', value: formatINR(costVal) },
          { label: 'Retail Valuation', value: formatINR(retailVal) },
        ],
        totalsRow:
          products.length > 0
            ? [
                'Total',
                `${products.length} SKUs`,
                '-',
                '-',
                '-',
                Number(costVal.toFixed(2)),
                lowStockCount > 0 ? `${lowStockCount} Low` : 'All Healthy',
              ]
            : undefined,
      };
    }

    const latest = salesPredictions[0];
    return {
      title: 'ML Sales Prediction Report',
      subtitle: latest
        ? `${latest.modelName} · Horizon ${latest.horizonDays} days`
        : 'No ML forecast runs saved yet.',
      headers: ['Forecast Date', 'Predicted Revenue (INR)', 'Lower Bound (INR)', 'Upper Bound (INR)'],
      rows: latest
        ? latest.forecastPoints.map((pt) => [
            pt.date,
            Number(pt.predicted.toFixed(2)),
            Number(pt.lowerBound.toFixed(2)),
            Number(pt.upperBound.toFixed(2)),
          ])
        : [],
      summary: latest
        ? [
            { label: 'Predicted Total', value: formatINR(latest.predictedTotal) },
            { label: 'R² Score', value: latest.r2Score.toFixed(3) },
            { label: 'MAE', value: formatINR(latest.mae) },
          ]
        : [],
      totalsRow: latest
        ? [
            'Total Forecast',
            Number(latest.predictedTotal.toFixed(2)),
            '-',
            '-',
          ]
        : undefined,
    };
  }, [activeReport, scopedTransactions, customers, products, salesPredictions, dateBounds.label]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return reportData.rows;
    return reportData.rows.filter((row) =>
      row.some((cell) => String(cell).toLowerCase().includes(q))
    );
  }, [reportData.rows, searchQuery]);

  const activeTotalsRow = searchQuery.trim() ? undefined : reportData.totalsRow;

  const notifyExport = (message: string) => {
    setExportError(null);
    setExportStatus(message);
    setTimeout(() => {
      setExportStatus((prev) => (prev === message ? null : prev));
    }, 4500);
  };

  const handleExportPDF = () => {
    if (filteredRows.length === 0) return;
    try {
      const filename = `smartkhata-${activeReport}-${todayIso()}.pdf`;
      exportReportPDF(
        filename,
        reportData.title,
        bizName,
        searchQuery.trim()
          ? `${reportData.subtitle} (Filtered by "${searchQuery.trim()}")`
          : reportData.subtitle,
        reportData.headers,
        filteredRows,
        reportData.summary,
        activeTotalsRow
      );
      notifyExport(`Exported "${reportData.title}" as PDF (${filename}).`);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Unable to generate PDF export.');
    }
  };

  const handleExportCSV = () => {
    if (filteredRows.length === 0) return;
    try {
      const filename = `smartkhata-${activeReport}-${todayIso()}.csv`;
      const csvRows = activeTotalsRow
        ? [...filteredRows, activeTotalsRow]
        : filteredRows;
      exportToCSV(filename, reportData.headers, csvRows);
      notifyExport(`Exported "${reportData.title}" as CSV (${filename}).`);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Unable to generate CSV export.');
    }
  };

  const handleExportExcel = () => {
    if (filteredRows.length === 0) return;
    try {
      const filename = `smartkhata-${activeReport}-${todayIso()}.xlsx`;
      const excelRows = activeTotalsRow
        ? [...filteredRows, activeTotalsRow]
        : filteredRows;
      exportToExcel(filename, reportData.title, reportData.headers, excelRows);
      notifyExport(`Exported "${reportData.title}" as Excel (${filename}).`);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Unable to generate Excel export.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101B2B]">
            Reports & Exports
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Generate audit-ready financial statements and export tables as PDF, CSV, or Excel (.xlsx)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filteredRows.length === 0}
            onClick={handleExportPDF}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#101B2B] text-white text-xs font-medium hover:bg-slate-800 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            disabled={filteredRows.length === 0}
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-[#101B2B] text-xs font-medium hover:bg-slate-50 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            disabled={filteredRows.length === 0}
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#10B981] text-white text-xs font-medium hover:bg-emerald-600 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Excel
          </button>
        </div>
      </div>

      {exportError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {exportError}
        </div>
      )}
      {exportStatus && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
          <span>{exportStatus}</span>
        </div>
      )}

      {/* Report Selector Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setActiveReport(t.id);
              setSearchQuery('');
            }}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              activeReport === t.id
                ? 'bg-[#101B2B] text-white'
                : 'text-slate-600 hover:text-[#101B2B]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Date Range Filter Bar (for transaction-based reports) */}
      {isDateScopedReport && (
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  period === opt.id
                    ? 'bg-white text-[#101B2B] shadow-xs'
                    : 'text-slate-600 hover:text-[#101B2B]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {period === 'custom' ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="text-slate-500">From</label>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-[#101B2B]"
              />
              <label className="text-slate-500">To</label>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-[#101B2B]"
              />
            </div>
          ) : (
            <div className="text-xs text-slate-500">
              Showing: <span className="font-medium text-[#101B2B]">{dateBounds.label}</span>
            </div>
          )}
        </div>
      )}

      {/* Summary Cards */}
      {reportData.summary.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {reportData.summary.map((s) => (
            <div key={s.label} className="bg-white border border-slate-200 rounded-xl px-5 py-4">
              <div className="text-xs text-slate-500">{s.label}</div>
              <div className="mt-1 font-mono-tabular text-xl font-bold text-[#101B2B]">
                {s.value}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Report Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#101B2B]">
              {reportData.title}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{reportData.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {reportData.rows.length > 0 && (
              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter table rows..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs text-[#101B2B] focus:outline-none focus:ring-2 focus:ring-[#10B981]/30 focus:border-[#10B981]"
                />
              </div>
            )}
            <button
              type="button"
              disabled={filteredRows.length === 0}
              onClick={handleExportPDF}
              title="Download this table as PDF"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-[#101B2B] hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              <FileText className="w-3.5 h-3.5 text-[#101B2B]" />
              PDF
            </button>
            <button
              type="button"
              disabled={filteredRows.length === 0}
              onClick={handleExportCSV}
              title="Download this table as CSV"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-[#101B2B] hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-[#10B981]" />
              CSV
            </button>
          </div>
        </div>

        {reportData.rows.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No records available yet for this report.
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No report rows match &ldquo;{searchQuery}&rdquo;.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-500">
                  {reportData.headers.map((h) => (
                    <th key={h} className="py-3 px-5 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredRows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50/70">
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className={`py-3 px-5 whitespace-nowrap ${
                          typeof cell === 'number' ? 'font-mono-tabular text-[#101B2B]' : 'text-slate-700'
                        }`}
                      >
                        {typeof cell === 'number' &&
                        reportData.headers[cIdx]?.includes('(INR)')
                          ? formatINR(cell)
                          : String(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {activeTotalsRow && (
                <tfoot>
                  <tr className="border-t border-slate-200 bg-slate-50 text-xs font-semibold text-[#101B2B]">
                    {activeTotalsRow.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className={`py-3 px-5 whitespace-nowrap ${
                          typeof cell === 'number' ? 'font-mono-tabular' : ''
                        }`}
                      >
                        {typeof cell === 'number' &&
                        reportData.headers[cIdx]?.includes('(INR)')
                          ? formatINR(cell)
                          : String(cell)}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
