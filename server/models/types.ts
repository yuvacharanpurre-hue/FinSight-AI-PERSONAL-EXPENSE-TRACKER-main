export const PREDEFINED_CATEGORIES = [
  'Food',
  'Transport',
  'Shopping',
  'Bills',
  'Entertainment',
  'Health',
  'Education',
  'Others',
] as const;

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  currency: CurrencyCode;
  customCategories: string[];
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  currency: CurrencyCode;
  customCategories: string[];
  isDemo?: boolean;
  createdAt: string;
}

export interface ExpenseRecord {
  id: string;
  userId: string;
  amount: number;
  category: string;
  description: string;
  merchant?: string;
  date: string; // YYYY-MM-DD
  source?: 'manual' | 'ai-text' | 'ai-receipt' | 'voice';
  createdAt: string;
  updatedAt: string;
}

export interface BudgetRecord {
  userId: string;
  monthlyBudget: number;
  monthlyIncome: number;
  alertThreshold: number; // percentage e.g. 80
  categoryBudgets: Record<string, number>;
  updatedAt: string;
}

export interface DatabaseSchema {
  users: UserRecord[];
  expenses: ExpenseRecord[];
  budgets: BudgetRecord[];
}
