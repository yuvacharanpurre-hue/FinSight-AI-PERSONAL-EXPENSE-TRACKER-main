import { Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import {
  createUser,
  findUserByEmail,
  getAllAvailableCategories,
  getBudgetByUser,
  getOrSeedDemoUser,
  sanitizeUser,
  updateUser,
} from '../config/db.js';
import { AppError, AuthenticatedRequest, signAuthToken } from '../middleware/authMiddleware.js';
import { CurrencyCode, PREDEFINED_CATEGORIES } from '../models/types.js';

const VALID_CURRENCIES: CurrencyCode[] = ['INR', 'USD', 'EUR', 'GBP'];

export async function register(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { name, email, password, currency } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      throw new AppError('Name must be at least 2 characters.', 400);
    }
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      throw new AppError('Please enter a valid email address.', 400);
    }
    if (typeof password !== 'string' || password.length < 6) {
      throw new AppError('Password must be at least 6 characters.', 400);
    }

    const existing = findUserByEmail(email);
    if (existing) {
      throw new AppError('An account with this email already exists.', 409);
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const chosenCurrency = VALID_CURRENCIES.includes(currency) ? currency : 'INR';
    const user = await createUser({
      name,
      email,
      passwordHash,
      currency: chosenCurrency,
    });

    const token = signAuthToken(user.id);
    const budget = getBudgetByUser(user.id);
    res.status(201).json({
      token,
      user: sanitizeUser(user),
      budget,
      categories: getAllAvailableCategories(user),
    });
  } catch (err) {
    next(err);
  }
}

export async function login(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      throw new AppError('Email and password are required.', 400);
    }

    const user = findUserByEmail(email);
    if (!user) {
      throw new AppError('Invalid email or password.', 401);
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      throw new AppError('Invalid email or password.', 401);
    }

    const token = signAuthToken(user.id);
    const budget = getBudgetByUser(user.id);
    res.json({
      token,
      user: sanitizeUser(user),
      budget,
      categories: getAllAvailableCategories(user),
    });
  } catch (err) {
    next(err);
  }
}

export async function demoLogin(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await getOrSeedDemoUser();
    const token = signAuthToken(user.id);
    const budget = getBudgetByUser(user.id);
    res.json({
      token,
      user: sanitizeUser(user),
      budget,
      categories: getAllAvailableCategories(user),
    });
  } catch (err) {
    next(err);
  }
}

export function getMe(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  try {
    if (!req.user) {
      throw new AppError('Unauthorized.', 401);
    }
    const budget = getBudgetByUser(req.user.id);
    res.json({
      user: sanitizeUser(req.user),
      budget,
      categories: getAllAvailableCategories(req.user),
    });
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError('Unauthorized.', 401);
    }
    const { name, currency, newCategory, removeCategory } = req.body ?? {};
    const updates: {
      name?: string;
      currency?: CurrencyCode;
      customCategories?: string[];
    } = {};

    if (typeof name === 'string') {
      const trimmed = name.trim();
      if (trimmed.length < 2 || trimmed.length > 60) {
        throw new AppError('Name must be between 2 and 60 characters.', 400);
      }
      updates.name = trimmed;
    }

    if (currency !== undefined) {
      if (!VALID_CURRENCIES.includes(currency)) {
        throw new AppError('Unsupported currency code.', 400);
      }
      updates.currency = currency;
    }

    let customCategories = [...(req.user.customCategories || [])];
    if (typeof newCategory === 'string' && newCategory.trim()) {
      const cleanCat = newCategory.trim().slice(0, 30);
      const existsPredefined = PREDEFINED_CATEGORIES.some(
        (c) => c.toLowerCase() === cleanCat.toLowerCase()
      );
      const existsCustom = customCategories.some(
        (c) => c.toLowerCase() === cleanCat.toLowerCase()
      );
      if (!existsPredefined && !existsCustom) {
        customCategories.push(cleanCat);
      }
      updates.customCategories = customCategories;
    }

    if (typeof removeCategory === 'string' && removeCategory.trim()) {
      customCategories = customCategories.filter(
        (c) => c.toLowerCase() !== removeCategory.trim().toLowerCase()
      );
      updates.customCategories = customCategories;
    }

    const updated = await updateUser(req.user.id, updates);
    if (!updated) {
      throw new AppError('User not found.', 404);
    }

    res.json({
      user: sanitizeUser(updated),
      categories: getAllAvailableCategories(updated),
    });
  } catch (err) {
    next(err);
  }
}
