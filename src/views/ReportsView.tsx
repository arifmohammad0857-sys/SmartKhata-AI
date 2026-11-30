import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBusinessData } from '../context/BusinessDataContext';
import {
  exportReportPDF,
  exportToCSV,
  exportToExcel,
  formatINR,
} from '../lib/formatters';
import { CATEGORY_LABELS, PAYMENT_METHOD_LABELS } from '../types';

type ReportKind =
  | 'pnl'
  | 'monthly_revenue'
  | 'expense'
  | 'customer_credit'
  | 'inventory'
  | 'sales_prediction';

const REPORT_TABS: Array<{ id: ReportKind; label: string }> = [
  { id: 'pnl', label: 'Profit & Loss' },
  { id: 'monthly_revenue', label: 'Monthly Revenue' },
  { id: 'expense', label: 'Expense Report' },
  { id: 'customer_credit', label: 'Customer Credit' },
  { id: 'inventory', label: 'Inventory Valuation' },
  { id: 'sales_prediction', label: 'Sales Prediction' },
];

export const ReportsView: React.FC = () => {
  const { selectedBusiness } = useAuth();
  const { transactions, customers, products, salesPredictions } = useBusinessData();
  const [activeReport, setActiveReport] = useState<ReportKind>('pnl');

  const bizName = selectedBusiness?.name || 'SmartKhata AI Business';

  const reportData = useMemo(() => {
    if (activeReport === 'pnl') {
      const totalIncome = transactions
        .filter((t) => t.type === 'income')
        .reduce((s, t) => s + t.amount, 0);
      const totalExpenses = transactions
        .filter((t) => t.type === 'expense')
        .reduce((s, t) => s + t.amount, 0);
      const netProfit = totalIncome - totalExpenses;

      const byCat: Record<string, { type: string; total: number; count: number }> = {};
      transactions.forEach((t) => {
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
      const rows = Object.entries(byCat).map(([k, v]) => {
        const cat = k.split(':')[1] as keyof typeof CATEGORY_LABELS;
        return [CATEGORY_LABELS[cat] || cat, v.type, v.count, Number(v.total.toFixed(2))];
      });

      return {
        title: 'Profit & Loss Statement',
        subtitle: 'Category-wise income, operating expenses, and net profit summary.',
        headers,
        rows,
        summary: [
          { label: 'Total Income', value: formatINR(totalIncome) },
          { label: 'Total Expenses', value: formatINR(totalExpenses) },
          { label: 'Net Profit / Loss', value: formatINR(netProfit) },
        ],
      };
    }

    if (activeReport === 'monthly_revenue') {
      const byMonth: Record<string, { income: number; expense: number; count: number }> = {};
      transactions.forEach((t) => {
        const m = t.date.slice(0, 7);
        if (!byMonth[m]) byMonth[m] = { income: 0, expense: 0, count: 0 };
        if (t.type === 'income') byMonth[m].income += t.amount;
        else byMonth[m].expense += t.amount;
        byMonth[m].count += 1;
      });
      const sorted = Object.entries(byMonth).sort(([a], [b]) => b.localeCompare(a));
      return {
        title: 'Monthly Revenue & Cashflow Report',
        subtitle: 'Month-by-month revenue, expenses, and net cashflow.',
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
          {
            label: 'Cumulative Revenue',
            value: formatINR(sorted.reduce((s, [, v]) => s + v.income, 0)),
          },
        ],
      };
    }

    if (activeReport === 'expense') {
      const expTx = transactions.filter((t) => t.type === 'expense');
      const totalExp = expTx.reduce((s, t) => s + t.amount, 0);
      return {
        title: 'Detailed Expense Report',
        subtitle: 'Itemized business expenses with payment methods and categories.',
        headers: ['Date', 'Category', 'Method', 'Description', 'Amount (INR)'],
        rows: expTx.map((t) => [
          t.date,
          CATEGORY_LABELS[t.category],
          PAYMENT_METHOD_LABELS[t.paymentMethod],
          t.description || '—',
          Number(t.amount.toFixed(2)),
        ]),
        summary: [
          { label: 'Total Expense Entries', value: String(expTx.length) },
          { label: 'Total Expenses', value: formatINR(totalExp) },
        ],
      };
    }

    if (activeReport === 'customer_credit') {
      const totalDue = customers.reduce((s, c) => s + Math.max(0, c.outstandingBalance), 0);
      return {
        title: 'Digital Khata Customer Credit Report',
        subtitle: 'Customer credit extended, repayments collected, and outstanding balances.',
        headers: ['Customer', 'Phone', 'Credit Given (INR)', 'Repaid (INR)', 'Outstanding Due (INR)'],
        rows: customers.map((c) => [
          c.name,
          c.phone || '—',
          Number(c.totalCredit.toFixed(2)),
          Number(c.totalRepaid.toFixed(2)),
          Number(c.outstandingBalance.toFixed(2)),
        ]),
        summary: [
          { label: 'Total Customers', value: String(customers.length) },
          { label: 'Total Receivable', value: formatINR(totalDue) },
        ],
      };
    }

    if (activeReport === 'inventory') {
      const costVal = products.reduce((s, p) => s + p.purchasePrice * p.stockQuantity, 0);
      const retailVal = products.reduce((s, p) => s + p.sellingPrice * p.stockQuantity, 0);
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
    };
  }, [activeReport, transactions, customers, products, salesPredictions]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101B2B]">
            Reports & Exports
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Generate audit-ready financial statements and download as PDF, CSV, or Excel (.xlsx)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={reportData.rows.length === 0}
            onClick={() =>
              exportReportPDF(
                `smartkhata-${activeReport}.pdf`,
                reportData.title,
                bizName,
                reportData.subtitle,
                reportData.headers,
                reportData.rows,
                reportData.summary
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#101B2B] text-white text-xs font-medium hover:bg-slate-800 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            disabled={reportData.rows.length === 0}
            onClick={() =>
              exportToCSV(
                `smartkhata-${activeReport}.csv`,
                reportData.headers,
                reportData.rows
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-[#101B2B] text-xs font-medium hover:bg-slate-50 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            disabled={reportData.rows.length === 0}
            onClick={() =>
              exportToExcel(
                `smartkhata-${activeReport}.xlsx`,
                reportData.title,
                reportData.headers,
                reportData.rows
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#10B981] text-white text-xs font-medium hover:bg-emerald-600 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Excel
          </button>
        </div>
      </div>

      {/* Report Selector Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveReport(t.id)}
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
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="font-display text-base font-semibold text-[#101B2B]">
            {reportData.title}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{reportData.subtitle}</p>
        </div>
        {reportData.rows.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No records available yet for this report.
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
                {reportData.rows.map((row, rIdx) => (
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
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
