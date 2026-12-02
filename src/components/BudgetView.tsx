import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Save } from 'lucide-react';
import { api } from '../services/api';
import { Budget, CategoryStats, CurrencyCode } from '../types';
import { formatMoney, getCurrencySymbol } from '../utils/format';

interface BudgetViewProps {
  currency: CurrencyCode;
  categories: string[];
  budget: Budget | null;
  categoryStats: CategoryStats | null;
  monthlySpent: number;
  onSaved: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function BudgetView({
  currency,
  categories,
  budget,
  categoryStats,
  monthlySpent,
  onSaved,
  showToast,
}: BudgetViewProps) {
  const [monthlyIncome, setMonthlyIncome] = useState(String(budget?.monthlyIncome ?? 65000));
  const [monthlyBudget, setMonthlyBudget] = useState(String(budget?.monthlyBudget ?? 35000));
  const [alertThreshold, setAlertThreshold] = useState(String(budget?.alertThreshold ?? 80));
  const [catBudgets, setCatBudgets] = useState<Record<string, number>>(
    budget?.categoryBudgets || {}
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!budget) return;
    setMonthlyIncome(String(budget.monthlyIncome));
    setMonthlyBudget(String(budget.monthlyBudget));
    setAlertThreshold(String(budget.alertThreshold));
    setCatBudgets(budget.categoryBudgets || {});
  }, [budget]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateBudget({
        monthlyIncome: Number(monthlyIncome) || 0,
        monthlyBudget: Number(monthlyBudget) || 0,
        alertThreshold: Math.min(100, Math.max(10, Number(alertThreshold) || 80)),
        categoryBudgets: catBudgets,
      });
      await onSaved();
      showToast('Budget targets updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save budget.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const budgetCap = Number(monthlyBudget) || 0;
  const remaining = budgetCap - monthlySpent;
  const pct = budgetCap > 0 ? Math.round((monthlySpent / budgetCap) * 100) : 0;
  const isOver = budgetCap > 0 && monthlySpent > budgetCap;
  const isWarn = budgetCap > 0 && !isOver && pct >= (Number(alertThreshold) || 80);

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Overall Monthly Summary */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Monthly Budget Configuration
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Set your income baseline, monthly spending cap, and alert threshold.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-medium whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Budget'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="b-income" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Monthly Income ({getCurrencySymbol(currency)})
            </label>
            <input
              id="b-income"
              type="number"
              min="0"
              value={monthlyIncome}
              onChange={(e) => setMonthlyIncome(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="b-cap" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Monthly Budget Cap ({getCurrencySymbol(currency)})
            </label>
            <input
              id="b-cap"
              type="number"
              min="0"
              value={monthlyBudget}
              onChange={(e) => setMonthlyBudget(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="b-alert" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Warning Alert Threshold (%)
            </label>
            <input
              id="b-alert"
              type="number"
              min="10"
              max="100"
              value={alertThreshold}
              onChange={(e) => setAlertThreshold(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm tabular-nums"
            />
          </div>
        </div>

        {/* Progress Track */}
        <div className="pt-2 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              {isOver || isWarn ? (
                <AlertCircle
                  className={`w-4 h-4 ${
                    isOver ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'
                  }`}
                />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              )}
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {isOver
                  ? `Exceeded by ${formatMoney(Math.abs(remaining), currency)}`
                  : `${formatMoney(remaining, currency)} remaining`}
              </span>
            </div>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {formatMoney(monthlySpent, currency)} / {formatMoney(budgetCap, currency)} ({pct}%)
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isOver ? 'bg-red-600' : isWarn ? 'bg-amber-500' : 'bg-emerald-600'
              }`}
              style={{ width: `${Math.min(100, pct)}%` }}
            />
          </div>
        </div>
      </section>

      {/* Category Budgets Grid */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Category Limits & Live Tracking
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Track monthly spending against each category allocation
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {categories.map((cat) => {
            const spent = categoryStats?.categories?.[cat] || 0;
            const limit = catBudgets[cat] ?? 0;
            const catPct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
            const catOver = limit > 0 && spent > limit;

            return (
              <div
                key={cat}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {cat}
                  </span>
                  <div className="flex items-center gap-2">
                    <label htmlFor={`cat-cap-${cat}`} className="text-xs text-slate-500">
                      Cap:
                    </label>
                    <input
                      id={`cat-cap-${cat}`}
                      type="number"
                      min="0"
                      value={limit}
                      onChange={(e) =>
                        setCatBudgets((prev) => ({
                          ...prev,
                          [cat]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-28 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs tabular-nums text-right"
                    />
                  </div>
                </div>

                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      catOver ? 'bg-red-600' : 'bg-emerald-600'
                    }`}
                    style={{ width: `${Math.min(100, catPct)}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                  <span
                    className={
                      catOver
                        ? 'text-red-600 dark:text-red-400 font-medium'
                        : 'text-slate-600 dark:text-slate-400'
                    }
                  >
                    Spent: {formatMoney(spent, currency)}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {limit > 0
                      ? catOver
                        ? `Over by ${formatMoney(spent - limit, currency)}`
                        : `${formatMoney(limit - spent, currency)} left`
                      : 'No limit set'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </form>
  );
}
