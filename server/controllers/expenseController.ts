import { NextFunction, Response } from 'express';
import {
  createExpense,
  deleteExpense,
  findExpenseById,
  getAllAvailableCategories,
  getExpensesByUser,
  updateExpense,
  updateUser,
} from '../config/db.js';
import { AppError, AuthenticatedRequest } from '../middleware/authMiddleware.js';

function isValidIsoDate(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const parsed = new Date(`${val}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime());
}

export function getExpenses(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  try {
    if (!req.user) throw new AppError('Unauthorized.', 401);

    let list = getExpensesByUser(req.user.id);

    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const startDate = typeof req.query.startDate === 'string' ? req.query.startDate.trim() : '';
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate.trim() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'date_desc';

    if (search) {
      list = list.filter(
        (e) =>
          e.description.toLowerCase().includes(search) ||
          e.category.toLowerCase().includes(search) ||
          (e.merchant && e.merchant.toLowerCase().includes(search))
      );
    }

    if (category && category !== 'All') {
      list = list.filter((e) => e.category.toLowerCase() === category.toLowerCase());
    }

    if (isValidIsoDate(startDate)) {
      list = list.filter((e) => e.date >= startDate);
    }

    if (isValidIsoDate(endDate)) {
      list = list.filter((e) => e.date <= endDate);
    }

    if (sort === 'date_asc') {
      list.sort((a, b) => a.date.localeCompare(b.date));
    } else if (sort === 'amount_desc') {
      list.sort((a, b) => b.amount - a.amount);
    } else if (sort === 'amount_asc') {
      list.sort((a, b) => a.amount - b.amount);
    }

    const total = list.length;
    const totalAmount = Math.round(list.reduce((sum, item) => sum + item.amount, 0) * 100) / 100;

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;
    const paginated = list.slice(offset, offset + limit);

    res.json({
      expenses: paginated,
      total,
      totalAmount,
      page,
      limit,
      totalPages,
    });
  } catch (err) {
    next(err);
  }
}

export async function addExpense(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError('Unauthorized.', 401);

    const { amount, category, description, merchant, date, source } = req.body ?? {};
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0 || numAmount > 100000000) {
      throw new AppError('Amount must be a positive number.', 400);
    }

    if (typeof description !== 'string' || description.trim().length === 0) {
      throw new AppError('Description is required.', 400);
    }

    const cleanCategory =
      typeof category === 'string' && category.trim() ? category.trim().slice(0, 30) : 'Others';
    const cleanDate = isValidIsoDate(date) ? date : new Date().toISOString().slice(0, 10);

    // If user typed a brand new custom category, save it to their profile automatically
    const available = getAllAvailableCategories(req.user);
    if (!available.some((c) => c.toLowerCase() === cleanCategory.toLowerCase())) {
      await updateUser(req.user.id, {
        customCategories: [...(req.user.customCategories || []), cleanCategory],
      });
    }

    const expense = await createExpense({
      userId: req.user.id,
      amount: numAmount,
      category: cleanCategory,
      description: description.slice(0, 140),
      merchant: typeof merchant === 'string' ? merchant.slice(0, 60) : undefined,
      date: cleanDate,
      source: source === 'ai-text' || source === 'ai-receipt' || source === 'voice' ? source : 'manual',
    });

    res.status(201).json({ expense });
  } catch (err) {
    next(err);
  }
}

export async function editExpense(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError('Unauthorized.', 401);
    const { id } = req.params;
    const existing = findExpenseById(id);
    if (!existing || existing.userId !== req.user.id) {
      throw new AppError('Expense not found.', 404);
    }

    const { amount, category, description, merchant, date } = req.body ?? {};
    const updates: {
      amount?: number;
      category?: string;
      description?: string;
      merchant?: string;
      date?: string;
    } = {};

    if (amount !== undefined) {
      const numAmount = Number(amount);
      if (!Number.isFinite(numAmount) || numAmount <= 0 || numAmount > 100000000) {
        throw new AppError('Amount must be a positive number.', 400);
      }
      updates.amount = Math.round(numAmount * 100) / 100;
    }

    if (typeof category === 'string' && category.trim()) {
      updates.category = category.trim().slice(0, 30);
    }

    if (typeof description === 'string' && description.trim()) {
      updates.description = description.trim().slice(0, 140);
    }

    if (merchant !== undefined) {
      updates.merchant = typeof merchant === 'string' ? merchant.trim().slice(0, 60) : undefined;
    }

    if (date !== undefined) {
      if (!isValidIsoDate(date)) {
        throw new AppError('Date must be in YYYY-MM-DD format.', 400);
      }
      updates.date = date;
    }

    const updated = await updateExpense(id, req.user.id, updates);
    res.json({ expense: updated });
  } catch (err) {
    next(err);
  }
}

export async function removeExpense(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError('Unauthorized.', 401);
    const { id } = req.params;
    const deleted = await deleteExpense(id, req.user.id);
    if (!deleted) {
      throw new AppError('Expense not found.', 404);
    }
    res.json({ deleted: true, id });
  } catch (err) {
    next(err);
  }
}
