import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import { CategoryStats, CurrencyCode, MonthlyStats } from '../types';
import { formatMoney, getCategoryColor } from '../utils/format';

interface AnalyticsViewProps {
  currency: CurrencyCode;
  monthlyStats: MonthlyStats | null;
  refreshTrigger: number;
}

export function AnalyticsView({
  currency,
  monthlyStats,
  refreshTrigger,
}: AnalyticsViewProps) {
  const [scope, setScope] = useState<'month' | 'all'>('month');
  const [catStats, setCatStats] = useState<CategoryStats | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getCategoryStats(scope)
      .then((res) => {
        if (active) setCatStats(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [scope, refreshTrigger]);

  const breakdown = catStats?.breakdown || [];
  const monthlySeries = monthlyStats?.monthlySeries || [];
  const dailySeries = monthlyStats?.dailySeries || [];
  const weeklySeries = monthlyStats?.weeklySeries || [];

  return (
    <div className="space-y-6">
      {/* Row 1: Category Distribution Pie + Table */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Category Distribution
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Total {formatMoney(catStats?.total ?? 0, currency)}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setScope('month')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  scope === 'month'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                This Month
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  scope === 'all'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                All Time
              </button>
            </div>
          </div>

          <div className="h-64">
            {breakdown.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                No expense data available for this period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={breakdown}
                    dataKey="amount"
                    nameKey="category"
                    innerRadius={56}
                    outerRadius={92}
                    paddingAngle={2}
                  >
                    {breakdown.map((entry, idx) => (
                      <Cell key={entry.category} fill={getCategoryColor(entry.category, idx)} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val) => formatMoney(Number(val), currency)}
                    contentStyle={{
                      borderRadius: '0.75rem',
                      border: '1px solid rgba(148,163,184,0.25)',
                      backgroundColor: '#0f172a',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-1">
            Category Breakdown Ledger
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Ranked by total spend and share
          </p>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
            {breakdown.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">No categories logged yet.</p>
            ) : (
              breakdown.map((item, idx) => (
                <div key={item.category} className="py-2.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: getCategoryColor(item.category, idx) }}
                    />
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                      {item.category}
                    </span>
                    <span className="text-xs text-slate-400 font-mono tabular-nums">
                      ({item.count})
                    </span>
                  </div>
                  <div className="flex items-center gap-4 font-mono text-xs tabular-nums shrink-0">
                    <span className="text-slate-500 dark:text-slate-400 w-12 text-right">
                      {item.percentage}%
                    </span>
                    <span className="text-sm font-semibold text-slate-900 dark:text-white w-24 text-right">
                      {formatMoney(item.amount, currency)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Row 2: Monthly Bar Chart (Spent vs Savings) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Monthly Expenses vs Savings
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              6-month comparison against monthly income
            </p>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Predicted Next Month:{' '}
            <span className="font-semibold text-slate-900 dark:text-white">
              {formatMoney(monthlyStats?.predictedNextMonth ?? 0, currency)}
            </span>
          </div>
        </div>

        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 11, fill: '#94a3b8' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#94a3b8' }}
                axisLine={false}
                tickLine={false}
                width={58}
              />
              <Tooltip
                formatter={(val) => formatMoney(Number(val), currency)}
                contentStyle={{
                  borderRadius: '0.75rem',
                  border: '1px solid rgba(148,163,184,0.25)',
                  backgroundColor: '#0f172a',
                  color: '#f8fafc',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="spent" name="Expenses" fill="#059669" radius={[4, 4, 0, 0]} />
              <Bar dataKey="savings" name="Savings" fill="#2563eb" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Row 3: Daily Trend Line + Weekly Analysis */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Daily Spending Trend (Last 14 Days)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Spot daily spikes and no-spend streaks
          </p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                />
                <Tooltip
                  formatter={(val) => formatMoney(Number(val), currency)}
                  contentStyle={{
                    borderRadius: '0.75rem',
                    border: '1px solid rgba(148,163,184,0.25)',
                    backgroundColor: '#0f172a',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="spent"
                  name="Daily Spend"
                  stroke="#7c3aed"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#7c3aed' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Weekly Spending Velocity
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
              Rolling 7-day expenditure blocks
            </p>
            <div className="space-y-3.5">
              {weeklySeries.map((w) => {
                const maxWeek = Math.max(1, ...weeklySeries.map((x) => x.spent));
                const pct = Math.round((w.spent / maxWeek) * 100);
                return (
                  <div key={w.week} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {w.week}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatMoney(w.spent, currency)}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-600"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            Forecast uses least-squares linear regression across your active monthly spend totals.
          </div>
        </div>
      </section>
    </div>
  );
}
