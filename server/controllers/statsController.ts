import { NextFunction, Response } from 'express';
import { getBudgetByUser, getExpensesByUser, upsertBudget } from '../config/db.js';
import { AppError, AuthenticatedRequest } from '../middleware/authMiddleware.js';

function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7); // YYYY-MM
}

function getMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
}

function linearRegressionPredict(values: number[]): number {
  if (values.length === 0) return 0;
  if (values.length === 1) return Math.round(values[0]);
  const n = values.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return Math.round(sumY / n);
  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  const predicted = intercept + slope * n;
  return Math.max(0, Math.round(predicted));
}

export function getMonthlyStats(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  try {
    if (!req.user) throw new AppError('Unauthorized.', 401);

    const expenses = getExpensesByUser(req.user.id);
    const budget = getBudgetByUser(req.user.id);
    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const totalSpentAllTime = Math.round(expenses.reduce((s, e) => s + e.amount, 0) * 100) / 100;
    const currentMonthExpenses = expenses.filter((e) => getMonthKey(e.date) === currentMonthKey);
    const monthlySpent =
      Math.round(currentMonthExpenses.reduce((s, e) => s + e.amount, 0) * 100) / 100;

    const totalIncome = budget.monthlyIncome;
    const savings = Math.round((totalIncome - monthlySpent) * 100) / 100;
    const budgetRemaining = Math.round((budget.monthlyBudget - monthlySpent) * 100) / 100;
    const budgetUsedPercent =
      budget.monthlyBudget > 0 ? Math.round((monthlySpent / budget.monthlyBudget) * 1000) / 10 : 0;

    // Build last 6 months series
    const monthlySeries: Array<{
      monthKey: string;
      month: string;
      spent: number;
      savings: number;
      budget: number;
    }> = [];

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const spent = expenses
        .filter((e) => getMonthKey(e.date) === mk)
        .reduce((s, e) => s + e.amount, 0);
      monthlySeries.push({
        monthKey: mk,
        month: getMonthLabel(mk),
        spent: Math.round(spent),
        savings: Math.max(0, Math.round(totalIncome - spent)),
        budget: budget.monthlyBudget,
      });
    }

    // Build last 14 days spending trend
    const toLocalIso = (dt: Date) =>
      `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;

    const dailySeries: Array<{ date: string; label: string; spent: number }> = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const iso = toLocalIso(d);
      const spent = expenses
        .filter((e) => e.date === iso)
        .reduce((s, e) => s + e.amount, 0);
      dailySeries.push({
        date: iso,
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        spent: Math.round(spent),
      });
    }

    // Build last 4 weeks breakdown
    const weeklySeries: Array<{ week: string; spent: number }> = [];
    for (let w = 3; w >= 0; w--) {
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - w * 7);
      const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 6);
      const startIso = toLocalIso(start);
      const endIso = toLocalIso(end);
      const spent = expenses
        .filter((e) => e.date >= startIso && e.date <= endIso)
        .reduce((s, e) => s + e.amount, 0);
      weeklySeries.push({
        week: w === 0 ? 'This Week' : `${w}w Ago`,
        spent: Math.round(spent),
      });
    }

    // Simple linear regression prediction from months with non-zero spending (excluding partial if needed, or using last 5 completed + current)
    const activeMonthTotals = monthlySeries
      .map((m) => m.spent)
      .filter((v) => v > 0);
    const predictedNextMonth = linearRegressionPredict(activeMonthTotals);

    res.json({
      totalSpent: monthlySpent,
      totalSpentAllTime,
      totalIncome,
      monthlyBudget: budget.monthlyBudget,
      savings,
      budgetRemaining,
      budgetUsedPercent,
      predictedNextMonth,
      transactionCountThisMonth: currentMonthExpenses.length,
      monthlySeries,
      dailySeries,
      weeklySeries,
    });
  } catch (err) {
    next(err);
  }
}

export function getCategoryStats(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  try {
    if (!req.user) throw new AppError('Unauthorized.', 401);
    const scope = req.query.scope === 'all' ? 'all' : 'month';
    const expenses = getExpensesByUser(req.user.id);
    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const scoped =
      scope === 'all' ? expenses : expenses.filter((e) => getMonthKey(e.date) === currentMonthKey);

    const map: Record<string, number> = {};
    const counts: Record<string, number> = {};
    for (const e of scoped) {
      map[e.category] = (map[e.category] || 0) + e.amount;
      counts[e.category] = (counts[e.category] || 0) + 1;
    }

    const total = Object.values(map).reduce((s, v) => s + v, 0);
    const breakdown = Object.entries(map)
      .map(([category, amount]) => ({
        category,
        amount: Math.round(amount * 100) / 100,
        count: counts[category] || 0,
        percentage: total > 0 ? Math.round((amount / total) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    res.json({
      scope,
      total: Math.round(total * 100) / 100,
      categories: map,
      breakdown,
    });
  } catch (err) {
    next(err);
  }
}

export function getBudget(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  try {
    if (!req.user) throw new AppError('Unauthorized.', 401);
    const budget = getBudgetByUser(req.user.id);
    res.json({ budget });
  } catch (err) {
    next(err);
  }
}

export async function updateBudget(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError('Unauthorized.', 401);
    const { monthlyBudget, monthlyIncome, alertThreshold, categoryBudgets } = req.body ?? {};
    const updates: {
      monthlyBudget?: number;
      monthlyIncome?: number;
      alertThreshold?: number;
      categoryBudgets?: Record<string, number>;
    } = {};

    if (monthlyBudget !== undefined) {
      const val = Number(monthlyBudget);
      if (!Number.isFinite(val) || val < 0) {
        throw new AppError('Monthly budget must be zero or a positive number.', 400);
      }
      updates.monthlyBudget = Math.round(val);
    }

    if (monthlyIncome !== undefined) {
      const val = Number(monthlyIncome);
      if (!Number.isFinite(val) || val < 0) {
        throw new AppError('Monthly income must be zero or a positive number.', 400);
      }
      updates.monthlyIncome = Math.round(val);
    }

    if (alertThreshold !== undefined) {
      const val = Number(alertThreshold);
      if (!Number.isFinite(val) || val < 10 || val > 100) {
        throw new AppError('Alert threshold must be between 10% and 100%.', 400);
      }
      updates.alertThreshold = Math.round(val);
    }

    if (categoryBudgets && typeof categoryBudgets === 'object' && !Array.isArray(categoryBudgets)) {
      const sanitized: Record<string, number> = {};
      for (const [k, v] of Object.entries(categoryBudgets)) {
        const num = Number(v);
        if (Number.isFinite(num) && num >= 0) {
          sanitized[k] = Math.round(num);
        }
      }
      updates.categoryBudgets = sanitized;
    }

    const updated = await upsertBudget(req.user.id, updates);
    res.json({ budget: updated });
  } catch (err) {
    next(err);
  }
}

export function getNotifications(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  try {
    if (!req.user) throw new AppError('Unauthorized.', 401);
    const expenses = getExpensesByUser(req.user.id);
    const budget = getBudgetByUser(req.user.id);
    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const monthExpenses = expenses.filter((e) => getMonthKey(e.date) === currentMonthKey);
    const monthlySpent = monthExpenses.reduce((s, e) => s + e.amount, 0);

    const alerts: Array<{
      id: string;
      type: 'danger' | 'warning' | 'info';
      title: string;
      message: string;
      date: string;
    }> = [];

    if (budget.monthlyBudget > 0) {
      const pct = Math.round((monthlySpent / budget.monthlyBudget) * 100);
      if (monthlySpent > budget.monthlyBudget) {
        alerts.push({
          id: 'budget-exceeded',
          type: 'danger',
          title: 'Monthly budget exceeded',
          message: `You have spent ${pct}% of your monthly budget (${Math.round(monthlySpent)} / ${budget.monthlyBudget}).`,
          date: now.toISOString().slice(0, 10),
        });
      } else if (pct >= budget.alertThreshold) {
        alerts.push({
          id: 'budget-threshold',
          type: 'warning',
          title: 'Approaching monthly budget limit',
          message: `You have reached ${pct}% of your ${budget.monthlyBudget} monthly budget cap.`,
          date: now.toISOString().slice(0, 10),
        });
      }
    }

    // Category budget alerts
    const catTotals: Record<string, number> = {};
    for (const e of monthExpenses) {
      catTotals[e.category] = (catTotals[e.category] || 0) + e.amount;
    }
    for (const [cat, limit] of Object.entries(budget.categoryBudgets || {})) {
      if (limit > 0 && (catTotals[cat] || 0) > limit) {
        alerts.push({
          id: `cat-over-${cat}`,
          type: 'warning',
          title: `${cat} limit exceeded`,
          message: `Spent ${Math.round(catTotals[cat])} in ${cat} against a ${limit} cap.`,
          date: now.toISOString().slice(0, 10),
        });
      }
    }

    // Weekly spending summary reminder
    const weekAgo = new Date(now);
    weekAgo.setDate(weekAgo.getDate() - 7);
    const weekAgoIso = weekAgo.toISOString().slice(0, 10);
    const weekExpenses = expenses.filter((e) => e.date >= weekAgoIso);
    const weekSum = Math.round(weekExpenses.reduce((s, e) => s + e.amount, 0));
    alerts.push({
      id: 'weekly-digest',
      type: 'info',
      title: 'Weekly spending digest',
      message: `${weekExpenses.length} transactions logged in the last 7 days totaling ${weekSum}.`,
      date: now.toISOString().slice(0, 10),
    });

    res.json({ notifications: alerts });
  } catch (err) {
    next(err);
  }
}
