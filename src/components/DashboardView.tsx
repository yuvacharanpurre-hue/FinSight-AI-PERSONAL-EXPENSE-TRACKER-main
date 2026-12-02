import React, { useState } from 'react';
import {
  ArrowUpRight,
  Camera,
  Edit2,
  Loader2,
  Mic,
  MicOff,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import {
  ActivePage,
  Budget,
  CategoryStats,
  CurrencyCode,
  Expense,
  MonthlyStats,
} from '../types';
import { formatDisplayDate, formatMoney, getCategoryColor } from '../utils/format';

interface DashboardViewProps {
  currency: CurrencyCode;
  stats: MonthlyStats | null;
  categoryStats: CategoryStats | null;
  recentExpenses: Expense[];
  budget: Budget | null;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onOpenAddModal: () => void;
  onOpenEditModal: (expense: Expense) => void;
  onOpenReceiptModal: () => void;
  onDeleteExpense: (id: string) => Promise<void>;
  onNavigate: (page: ActivePage) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface SpeechRecognitionAlternative {
  transcript: string;
}
interface SpeechRecognitionResult {
  0: SpeechRecognitionAlternative;
}
interface SpeechRecognitionEvent {
  results: ArrayLike<SpeechRecognitionResult>;
}
interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

export function DashboardView({
  currency,
  stats,
  categoryStats,
  recentExpenses,
  budget,
  loading,
  onRefresh,
  onOpenAddModal,
  onOpenEditModal,
  onOpenReceiptModal,
  onDeleteExpense,
  onNavigate,
  showToast,
}: DashboardViewProps) {
  const [nlText, setNlText] = useState('');
  const [nlLoading, setNlLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [trendMode, setTrendMode] = useState<'monthly' | 'daily'>('monthly');

  const handleSmartLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nlText.trim() || nlLoading) return;
    setNlLoading(true);
    try {
      const res = await api.smartAddExpense(nlText.trim(), 'ai-text');
      setNlText('');
      await onRefresh();
      showToast(
        `Logged ${formatMoney(res.expense.amount, currency)} in ${res.expense.category} (${res.expense.description}).`,
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not parse expense.',
        'error'
      );
    } finally {
      setNlLoading(false);
    }
  };

  const handleVoiceInput = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Voice recognition is not supported in this browser. Type your expense instead.', 'info');
      return;
    }

    if (listening) return;
    const recognition = new SpeechRec();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    setListening(true);

    recognition.onresult = async (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      setListening(false);
      if (transcript.trim()) {
        setNlText(transcript);
        setNlLoading(true);
        try {
          const res = await api.smartAddExpense(transcript.trim(), 'voice');
          setNlText('');
          await onRefresh();
          showToast(
            `Voice logged: ${formatMoney(res.expense.amount, currency)} · ${res.expense.category}`,
            'success'
          );
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Failed to parse voice expense.', 'error');
        } finally {
          setNlLoading(false);
        }
      }
    };

    recognition.onerror = () => {
      setListening(false);
      showToast('Could not capture voice input. Please try typing your expense.', 'error');
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognition.start();
  };

  const monthlyBudget = budget?.monthlyBudget ?? stats?.monthlyBudget ?? 0;
  const spent = stats?.totalSpent ?? 0;
  const budgetPct = monthlyBudget > 0 ? Math.min(100, Math.round((spent / monthlyBudget) * 100)) : 0;
  const isOverBudget = monthlyBudget > 0 && spent > monthlyBudget;
  const isWarningBudget =
    monthlyBudget > 0 && !isOverBudget && budgetPct >= (budget?.alertThreshold ?? 80);

  const chartData =
    trendMode === 'monthly'
      ? (stats?.monthlySeries || []).map((m) => ({
          label: m.month,
          spent: m.spent,
          savings: m.savings,
        }))
      : (stats?.dailySeries || []).map((d) => ({
          label: d.label,
          spent: d.spent,
          savings: 0,
        }));

  const breakdown = categoryStats?.breakdown || [];

  return (
    <div className="space-y-6">
      {/* Quick Natural Language & Voice Entry Bar */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <form onSubmit={handleSmartLog} className="flex-1 flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={nlText}
                onChange={(e) => setNlText(e.target.value)}
                placeholder='Quick AI log: e.g. "Spent 350 on biryani today" or "Uber ride 240 yesterday"'
                aria-label="Natural language expense entry"
                className="w-full pl-3.5 pr-11 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              />
              <button
                type="button"
                onClick={handleVoiceInput}
                title="Voice expense entry"
                aria-label="Voice expense entry"
                className={`absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md transition-colors ${
                  listening
                    ? 'bg-red-100 dark:bg-red-950 text-red-600 dark:text-red-400'
                    : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="submit"
              disabled={nlLoading || !nlText.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              {nlLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>{nlLoading ? 'Parsing...' : 'Smart Log'}</span>
            </button>
          </form>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenReceiptModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Scan Receipt</span>
            </button>
            <button
              type="button"
              onClick={onOpenAddModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Manual Entry</span>
            </button>
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Spent This Month
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {loading ? '—' : formatMoney(stats?.totalSpent ?? 0, currency)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {stats?.transactionCountThisMonth ?? 0} transactions · All-time{' '}
            {formatMoney(stats?.totalSpentAllTime ?? 0, currency)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Budget Remaining
          </p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              isOverBudget
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {loading ? '—' : formatMoney(stats?.budgetRemaining ?? 0, currency)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Cap {formatMoney(monthlyBudget, currency)} · {stats?.budgetUsedPercent ?? 0}% used
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Estimated Monthly Savings
          </p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              (stats?.savings ?? 0) >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {loading ? '—' : formatMoney(stats?.savings ?? 0, currency)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Monthly income {formatMoney(stats?.totalIncome ?? 0, currency)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Next-Month Forecast
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {loading ? '—' : formatMoney(stats?.predictedNextMonth ?? 0, currency)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Linear trend across recent months
          </p>
        </div>
      </section>

      {/* Budget Progress Bar */}
      {monthlyBudget > 0 && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-medium text-slate-800 dark:text-slate-200">
                Monthly Budget Utilization
              </span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span
                className={`font-medium ${
                  isOverBudget
                    ? 'text-red-600 dark:text-red-400'
                    : isWarningBudget
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {isOverBudget
                  ? 'Exceeded budget limit'
                  : isWarningBudget
                  ? 'Approaching budget threshold'
                  : 'On track'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('budget')}
              className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
            >
              <span>Manage Budget</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isOverBudget
                  ? 'bg-red-600'
                  : isWarningBudget
                  ? 'bg-amber-500'
                  : 'bg-emerald-600'
              }`}
              style={{ width: `${Math.min(100, budgetPct)}%` }}
            />
          </div>
        </section>
      )}

      {/* Main Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Spending Trend Chart */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Spending & Savings Trajectory
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {trendMode === 'monthly'
                  ? '6-month comparison of spending vs net savings'
                  : 'Daily expenses across the last 14 days'}
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
              <button
                type="button"
                onClick={() => setTrendMode('monthly')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  trendMode === 'monthly'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setTrendMode('daily')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  trendMode === 'daily'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                14 Days
              </button>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="spentGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="savingsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                  </linearGradient>
                </defs>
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
                  width={56}
                />
                <Tooltip
                  formatter={(value) => formatMoney(Number(value), currency)}
                  contentStyle={{
                    borderRadius: '0.75rem',
                    border: '1px solid rgba(148,163,184,0.25)',
                    backgroundColor: '#0f172a',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="spent"
                  name="Spent"
                  stroke="#059669"
                  strokeWidth={2}
                  fill="url(#spentGrad)"
                />
                {trendMode === 'monthly' && (
                  <Area
                    type="monotone"
                    dataKey="savings"
                    name="Savings"
                    stroke="#2563eb"
                    strokeWidth={2}
                    fill="url(#savingsGrad)"
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top Categories Donut */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Top Categories This Month
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Share of monthly expenditure
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap"
            >
              Full Analytics
            </button>
          </div>

          {breakdown.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No expenses recorded this month yet.
              </p>
              <button
                type="button"
                onClick={onOpenAddModal}
                className="mt-3 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
              >
                Log First Expense
              </button>
            </div>
          ) : (
            <div className="flex-1 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-4">
              <div className="w-44 h-44 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={breakdown}
                      dataKey="amount"
                      nameKey="category"
                      innerRadius={46}
                      outerRadius={72}
                      paddingAngle={2}
                    >
                      {breakdown.map((entry, idx) => (
                        <Cell
                          key={entry.category}
                          fill={getCategoryColor(entry.category, idx)}
                        />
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
              </div>

              <div className="flex-1 w-full space-y-2.5">
                {breakdown.slice(0, 5).map((item, idx) => (
                  <div key={item.category} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: getCategoryColor(item.category, idx) }}
                      />
                      <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                        {item.category}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 font-mono tabular-nums shrink-0">
                      <span className="text-slate-500 dark:text-slate-400">
                        {item.percentage}%
                      </span>
                      <span className="font-medium text-slate-900 dark:text-white">
                        {formatMoney(item.amount, currency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Recent Transactions Ledger */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Recent Transactions
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Latest entries across manual, natural language, and receipt scans
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('expenses')}
            className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap"
          >
            View All Ledger
          </button>
        </div>

        {recentExpenses.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Your transaction ledger is empty. Try typing &ldquo;Spent 350 on lunch today&rdquo; above or click Manual Entry.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {recentExpenses.slice(0, 7).map((exp) => (
              <div
                key={exp.id}
                className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {exp.description}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    <span>{exp.category}</span>
                    {exp.merchant && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{exp.merchant}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatDisplayDate(exp.date)}</span>
                    {exp.source && exp.source !== 'manual' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {exp.source === 'ai-receipt'
                            ? 'Receipt Scan'
                            : exp.source === 'voice'
                            ? 'Voice Entry'
                            : 'AI Entry'}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatMoney(exp.amount, currency)}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onOpenEditModal(exp)}
                      aria-label={`Edit ${exp.description}`}
                      className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteExpense(exp.id)}
                      aria-label={`Delete ${exp.description}`}
                      className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
