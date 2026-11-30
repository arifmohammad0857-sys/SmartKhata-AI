import React, { useMemo, useState } from 'react';
import { AlertCircle, BarChart3, Loader2, Play, TrendingUp } from 'lucide-react';
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useBusinessData } from '../context/BusinessDataContext';
import { formatCompactINR, formatINR } from '../lib/formatters';
import { saveSalesPrediction } from '../services/firestoreService';
import type { ForecastPoint, NavSection } from '../types';

interface ForecastResult {
  status: 'ok' | 'insufficient_data';
  message?: string;
  currentDays?: number;
  minRequiredDays?: number;
  modelName?: string;
  horizonDays?: number;
  historicalDays?: number;
  r2Score?: number;
  mae?: number;
  avgDailyHistorical?: number;
  avgDailyPredicted?: number;
  projectedGrowthPct?: number;
  predictedTotal?: number;
  historicalSeries?: Array<{ date: string; actual: number; fitted: number }>;
  forecastPoints?: ForecastPoint[];
}

export const SalesPredictionView: React.FC<{ onNavigate: (s: NavSection) => void }> = ({
  onNavigate,
}) => {
  const { firebaseUser, selectedBusiness, getIdToken } = useAuth();
  const { transactions, salesPredictions } = useBusinessData();

  const [horizonDays, setHorizonDays] = useState<7 | 14 | 30>(14);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ForecastResult | null>(null);

  const incomeTx = useMemo(
    () => transactions.filter((t) => t.type === 'income'),
    [transactions]
  );

  const distinctSalesDays = useMemo(() => {
    const dates = new Set(incomeTx.map((t) => t.date));
    return dates.size;
  }, [incomeTx]);

  const monthlySummary = useMemo(() => {
    const byMonth: Record<string, number> = {};
    incomeTx.forEach((t) => {
      const m = t.date.slice(0, 7);
      byMonth[m] = (byMonth[m] || 0) + t.amount;
    });
    return Object.entries(byMonth)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, total]) => ({ month, total }));
  }, [incomeTx]);

  const handleRunForecast = async () => {
    if (!firebaseUser || !selectedBusiness) return;
    setRunning(true);
    setError(null);
    try {
      const token = await getIdToken();
      const resp = await fetch('/api/ml/predict-sales', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          dailySales: incomeTx.map((t) => ({ date: t.date, amount: t.amount })),
          horizonDays,
        }),
      });
      const data: ForecastResult = await resp.json();
      if (!resp.ok) {
        throw new Error((data as any).error || 'Failed to run sales prediction.');
      }
      setResult(data);

      if (data.status === 'ok' && data.forecastPoints && data.modelName) {
        await saveSalesPrediction({
          ownerUid: firebaseUser.uid,
          businessId: selectedBusiness.id,
          prediction: {
            horizonDays: data.horizonDays || horizonDays,
            modelName: data.modelName,
            r2Score: data.r2Score ?? 0,
            mae: data.mae ?? 0,
            historicalDays: data.historicalDays ?? distinctSalesDays,
            predictedTotal: data.predictedTotal ?? 0,
            forecastPoints: data.forecastPoints,
          },
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to execute ML prediction.');
    } finally {
      setRunning(false);
    }
  };

  const chartData = useMemo(() => {
    if (!result || result.status !== 'ok') return [];
    const hist = (result.historicalSeries || []).map((h) => ({
      date: h.date,
      actual: h.actual,
      predicted: h.fitted,
    }));
    const fut = (result.forecastPoints || []).map((f) => ({
      date: f.date,
      actual: null as number | null,
      predicted: f.predicted,
      upper: f.upperBound,
      lower: f.lowerBound,
    }));
    return [...hist, ...fut];
  }, [result]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101B2B]">
            AI Sales Forecasting (Python ML)
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Time-series Ridge regression trained directly on your historical income ledger
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
            {([7, 14, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setHorizonDays(d)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  horizonDays === d ? 'bg-[#101B2B] text-white' : 'text-slate-600'
                }`}
              >
                {d} Days
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={running}
            onClick={handleRunForecast}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#10B981] text-white text-xs font-medium hover:bg-emerald-600 cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {running ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Training Model...
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                Run Forecast
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Insufficient Historical Data State (Never fake predictions!) */}
      {(distinctSalesDays < 7 || result?.status === 'insufficient_data') && (
        <div className="bg-white border border-amber-200 rounded-xl p-6 flex flex-col sm:flex-row items-start gap-4">
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h2 className="font-display text-base font-semibold text-[#101B2B]">
              Insufficient Historical Data for Forecasting
            </h2>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              {result?.message ||
                `Your workspace currently has ${distinctSalesDays} day(s) of recorded sales transactions. At least 7 distinct days of historical sales records are required to train a statistically valid regression model without fabricating figures.`}
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('transactions')}
                className="px-4 py-2 rounded-lg bg-[#101B2B] text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
              >
                Add Sales Transactions
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Forecast Results */}
      {result?.status === 'ok' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs text-slate-500">
                Predicted Revenue ({result.horizonDays}d)
              </div>
              <div className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#10B981]">
                {formatINR(result.predictedTotal ?? 0)}
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono-tabular">
                Avg {formatINR(result.avgDailyPredicted ?? 0)} / day
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs text-slate-500">Projected Daily Trend</div>
              <div
                className={`mt-1.5 font-mono-tabular text-2xl font-bold ${
                  (result.projectedGrowthPct ?? 0) >= 0 ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {(result.projectedGrowthPct ?? 0) >= 0 ? '+' : ''}
                {(result.projectedGrowthPct ?? 0).toFixed(1)}%
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono-tabular">
                vs {formatINR(result.avgDailyHistorical ?? 0)}/day historical
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs text-slate-500">Model Fit (R² Score)</div>
              <div className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#101B2B]">
                {(result.r2Score ?? 0).toFixed(3)}
              </div>
              <div className="mt-1 text-xs text-slate-500 truncate">
                {result.historicalDays} active sales days
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs text-slate-500">Mean Absolute Error (MAE)</div>
              <div className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#101B2B]">
                {formatINR(result.mae ?? 0)}
              </div>
              <div className="mt-1 text-xs text-slate-500 truncate">
                {result.modelName}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[#101B2B]">
                  Actual vs Predicted Daily Sales
                </h2>
                <p className="text-xs text-slate-500">
                  Historical actuals alongside model trend & {result.horizonDays}-day forward projection
                </p>
              </div>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 10, right: 14, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => formatCompactINR(Number(v))}
                  />
                  <Tooltip
                    formatter={(val: unknown) => formatINR(Number(val))}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="actual"
                    name="Actual Sales"
                    stroke="#101B2B"
                    strokeWidth={2}
                    dot={{ r: 2.5 }}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="predicted"
                    name="Predicted Sales"
                    stroke="#10B981"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}

      {/* Monthly Sales Trends + Saved Forecasts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <BarChart3 className="w-4 h-4 text-[#10B981]" />
            <h2 className="font-display text-base font-semibold text-[#101B2B]">
              Monthly Historical Sales
            </h2>
          </div>
          {monthlySummary.length === 0 ? (
            <p className="text-xs text-slate-500">No income transactions recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {monthlySummary.map((m) => (
                <div
                  key={m.month}
                  className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0 text-xs"
                >
                  <span className="font-mono-tabular font-medium text-slate-700">{m.month}</span>
                  <span className="font-mono-tabular font-semibold text-[#101B2B]">
                    {formatINR(m.total)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="w-4 h-4 text-[#101B2B]" />
            <h2 className="font-display text-base font-semibold text-[#101B2B]">
              Saved Forecast Runs ({salesPredictions.length})
            </h2>
          </div>
          {salesPredictions.length === 0 ? (
            <p className="text-xs text-slate-500">
              Click Run Forecast above to generate and persist a forecast snapshot.
            </p>
          ) : (
            <div className="space-y-2.5">
              {salesPredictions.slice(0, 6).map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0 text-xs"
                >
                  <div>
                    <div className="font-medium text-[#101B2B]">
                      {p.horizonDays}-Day Horizon · {p.historicalDays} training days
                    </div>
                    <div className="text-[11px] text-slate-500">
                      R² {p.r2Score.toFixed(2)} · MAE {formatINR(p.mae, false)}
                    </div>
                  </div>
                  <div className="font-mono-tabular font-semibold text-[#10B981]">
                    {formatINR(p.predictedTotal)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
