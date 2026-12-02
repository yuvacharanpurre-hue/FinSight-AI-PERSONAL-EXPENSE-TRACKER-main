import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import {
  BudgetRecord,
  DatabaseSchema,
  ExpenseRecord,
  PREDEFINED_CATEGORIES,
  SafeUser,
  UserRecord,
} from '../models/types.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'finora-db.json');

const EMPTY_DB: DatabaseSchema = {
  users: [],
  expenses: [],
  budgets: [],
};

let writeQueue: Promise<void> = Promise.resolve();
let memoryCache: DatabaseSchema | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadDatabase(): DatabaseSchema {
  if (memoryCache) {
    return memoryCache;
  }
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    memoryCache = structuredClone(EMPTY_DB);
    fs.writeFileSync(DB_FILE, JSON.stringify(memoryCache, null, 2), 'utf8');
    return memoryCache;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    memoryCache = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
    };
    return memoryCache;
  } catch {
    memoryCache = structuredClone(EMPTY_DB);
    return memoryCache;
  }
}

async function persistDatabase(db: DatabaseSchema): Promise<void> {
  memoryCache = db;
  ensureDataDir();
  const payload = JSON.stringify(db, null, 2);
  const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
  writeQueue = writeQueue.then(async () => {
    await fs.promises.writeFile(tmpFile, payload, 'utf8');
    await fs.promises.rename(tmpFile, DB_FILE);
  });
  return writeQueue;
}

export function sanitizeUser(user: UserRecord): SafeUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    currency: user.currency,
    customCategories: user.customCategories || [],
    isDemo: user.isDemo,
    createdAt: user.createdAt,
  };
}

export function getAllAvailableCategories(user: UserRecord): string[] {
  const custom = Array.isArray(user.customCategories) ? user.customCategories : [];
  return Array.from(new Set([...PREDEFINED_CATEGORIES, ...custom]));
}

export function findUserByEmail(email: string): UserRecord | undefined {
  const db = loadDatabase();
  const normalized = email.trim().toLowerCase();
  return db.users.find((u) => u.email.toLowerCase() === normalized);
}

export function findUserById(id: string): UserRecord | undefined {
  const db = loadDatabase();
  return db.users.find((u) => u.id === id);
}

export async function createUser(input: {
  name: string;
  email: string;
  passwordHash: string;
  currency?: 'INR' | 'USD' | 'EUR' | 'GBP';
  isDemo?: boolean;
}): Promise<UserRecord> {
  const db = loadDatabase();
  const now = new Date().toISOString();
  const user: UserRecord = {
    id: crypto.randomUUID(),
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    passwordHash: input.passwordHash,
    currency: input.currency || 'INR',
    customCategories: [],
    isDemo: input.isDemo,
    createdAt: now,
    updatedAt: now,
  };
  db.users.push(user);

  const defaultBudget: BudgetRecord = {
    userId: user.id,
    monthlyBudget: 35000,
    monthlyIncome: 65000,
    alertThreshold: 80,
    categoryBudgets: {
      Food: 8000,
      Transport: 4000,
      Shopping: 6000,
      Bills: 7000,
      Entertainment: 3000,
      Health: 3000,
      Education: 2000,
      Others: 2000,
    },
    updatedAt: now,
  };
  db.budgets.push(defaultBudget);
  await persistDatabase(db);
  return user;
}

export async function updateUser(
  userId: string,
  updates: Partial<Pick<UserRecord, 'name' | 'currency' | 'customCategories'>>
): Promise<UserRecord | undefined> {
  const db = loadDatabase();
  const idx = db.users.findIndex((u) => u.id === userId);
  if (idx === -1) return undefined;
  db.users[idx] = {
    ...db.users[idx],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  await persistDatabase(db);
  return db.users[idx];
}

export function getExpensesByUser(userId: string): ExpenseRecord[] {
  const db = loadDatabase();
  return db.expenses
    .filter((e) => e.userId === userId)
    .sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return b.createdAt.localeCompare(a.createdAt);
    });
}

export function findExpenseById(id: string): ExpenseRecord | undefined {
  const db = loadDatabase();
  return db.expenses.find((e) => e.id === id);
}

export async function createExpense(input: {
  userId: string;
  amount: number;
  category: string;
  description: string;
  merchant?: string;
  date: string;
  source?: 'manual' | 'ai-text' | 'ai-receipt' | 'voice';
}): Promise<ExpenseRecord> {
  const db = loadDatabase();
  const now = new Date().toISOString();
  const expense: ExpenseRecord = {
    id: crypto.randomUUID(),
    userId: input.userId,
    amount: Math.round(input.amount * 100) / 100,
    category: input.category.trim(),
    description: input.description.trim(),
    merchant: input.merchant?.trim() || undefined,
    date: input.date,
    source: input.source || 'manual',
    createdAt: now,
    updatedAt: now,
  };
  db.expenses.push(expense);
  await persistDatabase(db);
  return expense;
}

export async function updateExpense(
  id: string,
  userId: string,
  updates: Partial<Pick<ExpenseRecord, 'amount' | 'category' | 'description' | 'merchant' | 'date'>>
): Promise<ExpenseRecord | undefined> {
  const db = loadDatabase();
  const idx = db.expenses.findIndex((e) => e.id === id && e.userId === userId);
  if (idx === -1) return undefined;
  db.expenses[idx] = {
    ...db.expenses[idx],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  await persistDatabase(db);
  return db.expenses[idx];
}

export async function deleteExpense(id: string, userId: string): Promise<boolean> {
  const db = loadDatabase();
  const before = db.expenses.length;
  db.expenses = db.expenses.filter((e) => !(e.id === id && e.userId === userId));
  if (db.expenses.length === before) return false;
  await persistDatabase(db);
  return true;
}

export function getBudgetByUser(userId: string): BudgetRecord {
  const db = loadDatabase();
  const found = db.budgets.find((b) => b.userId === userId);
  if (found) return found;
  return {
    userId,
    monthlyBudget: 35000,
    monthlyIncome: 65000,
    alertThreshold: 80,
    categoryBudgets: {
      Food: 8000,
      Transport: 4000,
      Shopping: 6000,
      Bills: 7000,
      Entertainment: 3000,
      Health: 3000,
      Education: 2000,
      Others: 2000,
    },
    updatedAt: new Date().toISOString(),
  };
}

export async function upsertBudget(
  userId: string,
  updates: Partial<Omit<BudgetRecord, 'userId' | 'updatedAt'>>
): Promise<BudgetRecord> {
  const db = loadDatabase();
  const idx = db.budgets.findIndex((b) => b.userId === userId);
  const existing = getBudgetByUser(userId);
  const updated: BudgetRecord = {
    ...existing,
    ...updates,
    categoryBudgets: updates.categoryBudgets
      ? { ...existing.categoryBudgets, ...updates.categoryBudgets }
      : existing.categoryBudgets,
    userId,
    updatedAt: new Date().toISOString(),
  };
  if (idx === -1) {
    db.budgets.push(updated);
  } else {
    db.budgets[idx] = updated;
  }
  await persistDatabase(db);
  return updated;
}

function formatLocalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateOffset(baseDate: Date, daysOffset: number): string {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + daysOffset);
  return formatLocalIso(d);
}

function formatCurrentMonthDay(baseDate: Date, targetDay: number): string {
  const maxDay = Math.max(1, baseDate.getDate());
  const clamped = Math.min(maxDay, Math.max(1, targetDay));
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), clamped);
  return formatLocalIso(d);
}

function formatMonthDate(baseDate: Date, monthsBack: number, dayOfMonth: number): string {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth() - monthsBack, Math.min(dayOfMonth, 28));
  return formatLocalIso(d);
}

export async function getOrSeedDemoUser(): Promise<UserRecord> {
  const db = loadDatabase();
  const demoEmail = 'demo@finora.app';
  let user = db.users.find((u) => u.email === demoEmail);
  const now = new Date();

  if (!user) {
    const randomPass = crypto.randomBytes(24).toString('hex');
    const passwordHash = await bcrypt.hash(randomPass, 10);
    user = {
      id: crypto.randomUUID(),
      name: 'Alex Morgan',
      email: demoEmail,
      passwordHash,
      currency: 'INR',
      customCategories: ['Subscriptions'],
      isDemo: true,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    db.users.push(user);
  }

  const existingExpenses = db.expenses.filter((e) => e.userId === user!.id);
  if (existingExpenses.length === 0) {
    const sampleEntries: Array<Omit<ExpenseRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'>> = [
      // Current month transactions (always within current calendar month up to today)
      { amount: 540, category: 'Food', description: 'Artisan Pizza & Cold Brew', merchant: 'Dominos', date: formatCurrentMonthDay(now, now.getDate()), source: 'ai-receipt' },
      { amount: 350, category: 'Food', description: 'Hyderabadi Chicken Biryani', merchant: 'Paradise Kitchen', date: formatCurrentMonthDay(now, now.getDate() - 1), source: 'ai-text' },
      { amount: 280, category: 'Transport', description: 'Metro Smart Card Top-up', merchant: 'Metro Rail', date: formatCurrentMonthDay(now, now.getDate() - 1), source: 'manual' },
      { amount: 1850, category: 'Bills', description: 'Fiber Broadband Monthly Plan', merchant: 'Airtel Fiber', date: formatCurrentMonthDay(now, now.getDate() - 2), source: 'manual' },
      { amount: 2499, category: 'Shopping', description: 'Running Socks & Gym Tee', merchant: 'Decathlon', date: formatCurrentMonthDay(now, now.getDate() - 3), source: 'manual' },
      { amount: 649, category: 'Subscriptions', description: 'Cloud Storage & Streaming Bundle', merchant: 'Apple One', date: formatCurrentMonthDay(now, now.getDate() - 4), source: 'manual' },
      { amount: 1200, category: 'Health', description: 'Dental Checkup & Vitamins', merchant: 'Apollo Clinic', date: formatCurrentMonthDay(now, now.getDate() - 5), source: 'manual' },
      { amount: 420, category: 'Transport', description: 'Airport Express Cab', merchant: 'Uber', date: formatCurrentMonthDay(now, now.getDate() - 6), source: 'voice' },
      { amount: 1490, category: 'Education', description: 'TypeScript Architecture Course', merchant: 'Frontend Masters', date: formatCurrentMonthDay(now, now.getDate() - 8), source: 'manual' },
      { amount: 890, category: 'Entertainment', description: 'IMAX Movie & Snacks', merchant: 'PVR Cinemas', date: formatCurrentMonthDay(now, now.getDate() - 9), source: 'manual' },
      { amount: 2150, category: 'Food', description: 'Weekly Organic Groceries', merchant: 'Nature Basket', date: formatCurrentMonthDay(now, now.getDate() - 10), source: 'manual' },
      { amount: 3200, category: 'Bills', description: 'Electricity Utility Bill', merchant: 'BESCOM', date: formatCurrentMonthDay(now, now.getDate() - 12), source: 'manual' },

      // Recent days within the past 2 weeks for smooth daily line charts
      { amount: 4600, category: 'Shopping', description: 'Ergonomic Mechanical Keyboard', merchant: 'Keychron', date: formatDateOffset(now, -4), source: 'manual' },
      { amount: 750, category: 'Food', description: 'Specialty Coffee Beans & Brunch', merchant: 'Third Wave', date: formatDateOffset(now, -7), source: 'ai-text' },
      { amount: 950, category: 'Others', description: 'Houseplant & Ceramic Pot', merchant: 'Ugaoo', date: formatDateOffset(now, -10), source: 'manual' },

      // Previous months for meaningful trend lines and linear regression
      { amount: 6800, category: 'Food', description: 'Dining & Groceries', merchant: 'Mixed', date: formatMonthDate(now, 1, 18), source: 'manual' },
      { amount: 3100, category: 'Transport', description: 'Commute & Rides', merchant: 'Uber & Metro', date: formatMonthDate(now, 1, 12), source: 'manual' },
      { amount: 5200, category: 'Bills', description: 'Utilities & Rent Share', merchant: 'Utilities', date: formatMonthDate(now, 1, 5), source: 'manual' },
      { amount: 4900, category: 'Shopping', description: 'Autumn Wardrobe Essentials', merchant: 'Uniqlo', date: formatMonthDate(now, 1, 21), source: 'manual' },
      { amount: 2200, category: 'Entertainment', description: 'Concert & Streaming', merchant: 'BookMyShow', date: formatMonthDate(now, 1, 24), source: 'manual' },

      { amount: 6100, category: 'Food', description: 'Dining & Groceries', merchant: 'Mixed', date: formatMonthDate(now, 2, 14), source: 'manual' },
      { amount: 2900, category: 'Transport', description: 'Fuel & Metro Pass', merchant: 'Shell', date: formatMonthDate(now, 2, 9), source: 'manual' },
      { amount: 5000, category: 'Bills', description: 'Internet, Power & Mobile', merchant: 'Utilities', date: formatMonthDate(now, 2, 4), source: 'manual' },
      { amount: 3400, category: 'Shopping', description: 'Home Desk Accessories', merchant: 'Amazon', date: formatMonthDate(now, 2, 20), source: 'manual' },
      { amount: 1800, category: 'Health', description: 'Annual Blood Panel', merchant: '1mg Labs', date: formatMonthDate(now, 2, 25), source: 'manual' },

      { amount: 5800, category: 'Food', description: 'Dining & Groceries', merchant: 'Mixed', date: formatMonthDate(now, 3, 15), source: 'manual' },
      { amount: 2600, category: 'Transport', description: 'Intercity Train & Cabs', merchant: 'IRCTC', date: formatMonthDate(now, 3, 10), source: 'manual' },
      { amount: 4850, category: 'Bills', description: 'Utilities & Broadband', merchant: 'Utilities', date: formatMonthDate(now, 3, 5), source: 'manual' },
      { amount: 3900, category: 'Education', description: 'Cloud Certification Exam', merchant: 'Google Cloud', date: formatMonthDate(now, 3, 22), source: 'manual' },

      { amount: 5400, category: 'Food', description: 'Dining & Groceries', merchant: 'Mixed', date: formatMonthDate(now, 4, 16), source: 'manual' },
      { amount: 2400, category: 'Transport', description: 'City Commute', merchant: 'Metro', date: formatMonthDate(now, 4, 11), source: 'manual' },
      { amount: 4700, category: 'Bills', description: 'Monthly Utilities', merchant: 'Utilities', date: formatMonthDate(now, 4, 6), source: 'manual' },
      { amount: 2900, category: 'Shopping', description: 'Running Shoes', merchant: 'Nike', date: formatMonthDate(now, 4, 19), source: 'manual' },
    ];

    const ts = now.toISOString();
    for (const entry of sampleEntries) {
      db.expenses.push({
        id: crypto.randomUUID(),
        userId: user.id,
        ...entry,
        createdAt: ts,
        updatedAt: ts,
      });
    }

    const demoBudget: BudgetRecord = {
      userId: user.id,
      monthlyBudget: 32000,
      monthlyIncome: 68000,
      alertThreshold: 80,
      categoryBudgets: {
        Food: 7500,
        Transport: 3500,
        Shopping: 6000,
        Bills: 6000,
        Entertainment: 2500,
        Health: 2500,
        Education: 2500,
        Subscriptions: 1000,
        Others: 1500,
      },
      updatedAt: ts,
    };
    const existingBudgetIdx = db.budgets.findIndex((b) => b.userId === user!.id);
    if (existingBudgetIdx === -1) {
      db.budgets.push(demoBudget);
    } else {
      db.budgets[existingBudgetIdx] = demoBudget;
    }

    await persistDatabase(db);
  }

  return user;
}
