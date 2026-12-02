export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export interface User {
  id: string;
  name: string;
  email: string;
  currency: CurrencyCode;
  customCategories: string[];
  isDemo?: boolean;
  createdAt: string;
}

export interface Expense {
  id: string;
  userId: string;
  amount: number;
  category: string;
  description: string;
  merchant?: string;
  date: string;
  source?: 'manual' | 'ai-text' | 'ai-receipt' | 'voice';
  createdAt: string;
  updatedAt: string;
}

export interface Budget {
  userId: string;
  monthlyBudget: number;
  monthlyIncome: number;
  alertThreshold: number;
  categoryBudgets: Record<string, number>;
  updatedAt: string;
}

export interface MonthlyStats {
  totalSpent: number;
  totalSpentAllTime: number;
  totalIncome: number;
  monthlyBudget: number;
  savings: number;
  budgetRemaining: number;
  budgetUsedPercent: number;
  predictedNextMonth: number;
  transactionCountThisMonth: number;
  monthlySeries: Array<{
    monthKey: string;
    month: string;
    spent: number;
    savings: number;
    budget: number;
  }>;
  dailySeries: Array<{
    date: string;
    label: string;
    spent: number;
  }>;
  weeklySeries: Array<{
    week: string;
    spent: number;
  }>;
}

export interface CategoryBreakdownItem {
  category: string;
  amount: number;
  count: number;
  percentage: number;
}

export interface CategoryStats {
  scope: 'month' | 'all';
  total: number;
  categories: Record<string, number>;
  breakdown: CategoryBreakdownItem[];
}

export interface ExpenseAnalysis {
  summary: string;
  spendingPatterns: string[];
  savingsSuggestions: string[];
  unusualExpenses: string[];
  topCategoryInsight: string;
}

export interface BudgetPlan {
  summary: string;
  savingsTarget: number;
  totalAllocatedBudget: number;
  categories: Array<{
    category: string;
    amount: number;
    percentage: number;
    rationale: string;
  }>;
}

export interface ScannedReceipt {
  amount: number;
  merchant: string;
  category: string;
  description: string;
  date: string;
  confidenceNote: string;
}

export interface AppNotification {
  id: string;
  type: 'danger' | 'warning' | 'info';
  title: string;
  message: string;
  date: string;
}

export type ActivePage =
  | 'dashboard'
  | 'expenses'
  | 'analytics'
  | 'ai-insights'
  | 'budget'
  | 'profile';
