import { NextFunction, Response } from 'express';
import {
  createExpense,
  getAllAvailableCategories,
  getBudgetByUser,
  getExpensesByUser,
} from '../config/db.js';
import { AppError, AuthenticatedRequest } from '../middleware/authMiddleware.js';
import {
  analyzeExpensesWithGemini,
  chatWithFinancialAdvisor,
  generateBudgetPlanWithGemini,
  parseNaturalLanguageExpense,
  scanReceiptWithGemini,
} from '../services/geminiService.js';

export async function analyzeExpenses(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError('Unauthorized.', 401);
    const expenses = getExpensesByUser(req.user.id);
    if (expenses.length === 0) {
      throw new AppError('Log at least one expense before running AI analysis.', 400);
    }
    const budget = getBudgetByUser(req.user.id);
    const analysis = await analyzeExpensesWithGemini(expenses, budget, req.user.currency);
    res.json({ analysis });
  } catch (err) {
    next(err);
  }
}

export async function smartAddExpense(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError('Unauthorized.', 401);
    const { text, source } = req.body ?? {};
    if (typeof text !== 'string' || text.trim().length < 3) {
      throw new AppError('Please describe your expense, e.g., "Spent 350 on biryani today".', 400);
    }

    const categories = getAllAvailableCategories(req.user);
    const todayIso = new Date().toISOString().slice(0, 10);
    const parsed = await parseNaturalLanguageExpense(
      text.trim(),
      categories,
      todayIso,
      req.user.currency
    );

    const saved = await createExpense({
      userId: req.user.id,
      amount: parsed.amount,
      category: parsed.category,
      description: parsed.description,
      merchant: parsed.merchant,
      date: parsed.date,
      source: source === 'voice' ? 'voice' : 'ai-text',
    });

    res.status(201).json({
      expense: saved,
      extracted: parsed,
    });
  } catch (err) {
    next(err);
  }
}

export async function suggestBudgetPlan(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError('Unauthorized.', 401);
    const salary = Number(req.body?.salary);
    if (!Number.isFinite(salary) || salary <= 0) {
      throw new AppError('Please enter a valid positive monthly salary or income.', 400);
    }

    const categories = getAllAvailableCategories(req.user);
    const expenses = getExpensesByUser(req.user.id);
    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const catTotals: Record<string, number> = {};
    for (const e of expenses.filter((x) => x.date.startsWith(currentMonthKey))) {
      catTotals[e.category] = (catTotals[e.category] || 0) + e.amount;
    }

    const plan = await generateBudgetPlanWithGemini(
      salary,
      req.user.currency,
      categories,
      catTotals
    );

    res.json({ plan });
  } catch (err) {
    next(err);
  }
}

export async function advisorChat(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError('Unauthorized.', 401);
    const { message, history } = req.body ?? {};
    if (typeof message !== 'string' || message.trim().length === 0) {
      throw new AppError('Please enter a message.', 400);
    }

    const expenses = getExpensesByUser(req.user.id);
    const budget = getBudgetByUser(req.user.id);
    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const monthExpenses = expenses.filter((e) => e.date.startsWith(currentMonthKey));
    const currentMonthSpent = Math.round(monthExpenses.reduce((s, e) => s + e.amount, 0));

    const categoryTotals: Record<string, number> = {};
    for (const e of monthExpenses) {
      categoryTotals[e.category] = (categoryTotals[e.category] || 0) + e.amount;
    }

    const safeHistory = Array.isArray(history)
      ? history
          .filter(
            (h): h is { role: 'user' | 'assistant'; content: string } =>
              Boolean(h) &&
              (h.role === 'user' || h.role === 'assistant') &&
              typeof h.content === 'string'
          )
          .slice(-10)
      : [];

    const reply = await chatWithFinancialAdvisor(message.trim(), safeHistory, {
      currency: req.user.currency,
      monthlyIncome: budget.monthlyIncome,
      monthlyBudget: budget.monthlyBudget,
      currentMonthSpent,
      categoryTotals,
      recentExpenses: expenses.slice(0, 15).map((e) => ({
        amount: e.amount,
        category: e.category,
        description: e.description,
        date: e.date,
      })),
    });

    res.json({ reply });
  } catch (err) {
    next(err);
  }
}

export async function scanReceipt(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError('Unauthorized.', 401);

    let base64Data = '';
    let mimeType = 'image/jpeg';

    if (req.file) {
      if (!req.file.mimetype.startsWith('image/')) {
        throw new AppError('Only image files (PNG, JPEG, WEBP) are supported for receipts.', 400);
      }
      base64Data = req.file.buffer.toString('base64');
      mimeType = req.file.mimetype;
    } else if (typeof req.body?.imageBase64 === 'string') {
      const raw = req.body.imageBase64;
      const match = raw.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (match) {
        mimeType = match[1];
        base64Data = match[2];
      } else {
        base64Data = raw;
        mimeType = typeof req.body.mimeType === 'string' && req.body.mimeType.startsWith('image/')
          ? req.body.mimeType
          : 'image/jpeg';
      }
    } else {
      throw new AppError('Please upload a receipt image.', 400);
    }

    const categories = getAllAvailableCategories(req.user);
    const todayIso = new Date().toISOString().slice(0, 10);
    const extracted = await scanReceiptWithGemini(base64Data, mimeType, categories, todayIso);

    const autoSave = req.body?.autoSave === true || req.body?.autoSave === 'true';
    let savedExpense = null;
    if (autoSave) {
      savedExpense = await createExpense({
        userId: req.user.id,
        amount: extracted.amount,
        category: extracted.category,
        description: extracted.description,
        merchant: extracted.merchant,
        date: extracted.date,
        source: 'ai-receipt',
      });
    }

    res.json({
      extracted,
      expense: savedExpense,
    });
  } catch (err) {
    next(err);
  }
}
