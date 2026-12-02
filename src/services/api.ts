import {
  AppNotification,
  Budget,
  BudgetPlan,
  CategoryStats,
  CurrencyCode,
  Expense,
  ExpenseAnalysis,
  MonthlyStats,
  ScannedReceipt,
  User,
} from '../types';

// Keep JWT strictly in JS memory rather than localStorage/sessionStorage
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const errMsg =
      (data && typeof data.error === 'string' && data.error) ||
      `Request failed with status ${res.status}`;
    throw new Error(errMsg);
  }

  return data as T;
}

export interface AuthResponse {
  token: string;
  user: User;
  budget: Budget;
  categories: string[];
}

export const api = {
  // Auth
  register: (payload: {
    name: string;
    email: string;
    password: string;
    currency: CurrencyCode;
  }) => request<AuthResponse>('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),

  login: (payload: { email: string; password: string }) =>
    request<AuthResponse>('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),

  demoLogin: () => request<AuthResponse>('/api/auth/demo', { method: 'POST' }),

  getMe: () => request<{ user: User; budget: Budget; categories: string[] }>('/api/auth/me'),

  updateProfile: (payload: {
    name?: string;
    currency?: CurrencyCode;
    newCategory?: string;
    removeCategory?: string;
  }) =>
    request<{ user: User; categories: string[] }>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Expenses
  getExpenses: (params?: {
    search?: string;
    category?: string;
    startDate?: string;
    endDate?: string;
    sort?: string;
    page?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.category && params.category !== 'All') qs.set('category', params.category);
    if (params?.startDate) qs.set('startDate', params.startDate);
    if (params?.endDate) qs.set('endDate', params.endDate);
    if (params?.sort) qs.set('sort', params.sort);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const query = qs.toString();
    return request<{
      expenses: Expense[];
      total: number;
      totalAmount: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/api/expenses${query ? `?${query}` : ''}`);
  },

  createExpense: (payload: {
    amount: number;
    category: string;
    description: string;
    merchant?: string;
    date: string;
    source?: 'manual' | 'ai-text' | 'ai-receipt' | 'voice';
  }) =>
    request<{ expense: Expense }>('/api/expenses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateExpense: (
    id: string,
    payload: {
      amount?: number;
      category?: string;
      description?: string;
      merchant?: string;
      date?: string;
    }
  ) =>
    request<{ expense: Expense }>(`/api/expenses/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteExpense: (id: string) =>
    request<{ deleted: boolean; id: string }>(`/api/expenses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Stats & Budget
  getMonthlyStats: () => request<MonthlyStats>('/api/stats/monthly'),

  getCategoryStats: (scope: 'month' | 'all' = 'month') =>
    request<CategoryStats>(`/api/stats/categories?scope=${scope}`),

  getBudget: () => request<{ budget: Budget }>('/api/budget'),

  updateBudget: (payload: {
    monthlyBudget?: number;
    monthlyIncome?: number;
    alertThreshold?: number;
    categoryBudgets?: Record<string, number>;
  }) =>
    request<{ budget: Budget }>('/api/budget', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getNotifications: () => request<{ notifications: AppNotification[] }>('/api/notifications'),

  // AI Features
  analyzeExpenses: () =>
    request<{ analysis: ExpenseAnalysis }>('/api/ai/analyze', { method: 'POST' }),

  smartAddExpense: (text: string, source: 'ai-text' | 'voice' = 'ai-text') =>
    request<{
      expense: Expense;
      extracted: {
        amount: number;
        category: string;
        description: string;
        merchant?: string;
        date: string;
      };
    }>('/api/ai/add-expense', {
      method: 'POST',
      body: JSON.stringify({ text, source }),
    }),

  suggestBudgetPlan: (salary: number) =>
    request<{ plan: BudgetPlan }>('/api/ai/budget-plan', {
      method: 'POST',
      body: JSON.stringify({ salary }),
    }),

  chatAdvisor: (
    message: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }>
  ) =>
    request<{ reply: string }>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ message, history }),
    }),

  scanReceipt: (file: File, autoSave = false) => {
    const form = new FormData();
    form.append('receipt', file);
    form.append('autoSave', String(autoSave));
    return request<{ extracted: ScannedReceipt; expense: Expense | null }>(
      '/api/ai/receipt-scan',
      {
        method: 'POST',
        body: form,
      }
    );
  },
};
