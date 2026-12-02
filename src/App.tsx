import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Bot,
  LayoutDashboard,
  Menu,
  Moon,
  PiggyBank,
  Plus,
  Receipt,
  Sun,
  UserCircle,
  Wallet,
  X,
} from 'lucide-react';
import { AiInsightsView } from './components/AiInsightsView';
import { AnalyticsView } from './components/AnalyticsView';
import { AuthView } from './components/AuthView';
import { BudgetView } from './components/BudgetView';
import { DashboardView } from './components/DashboardView';
import { ExpenseModal } from './components/ExpenseModal';
import { ExpensesView } from './components/ExpensesView';
import { ProfileView } from './components/ProfileView';
import { ReceiptScannerModal } from './components/ReceiptScannerModal';
import { ToastContainer } from './components/ToastContainer';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { useToast } from './hooks/useToast';
import { api, AuthResponse, setAuthToken } from './services/api';
import {
  ActivePage,
  AppNotification,
  Budget,
  CategoryStats,
  Expense,
  MonthlyStats,
  User,
} from './types';

const NAV_ITEMS: Array<{ id: ActivePage; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'expenses', label: 'Expenses', icon: Receipt },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'ai-insights', label: 'AI Insights', icon: Bot },
  { id: 'budget', label: 'Budget Planner', icon: PiggyBank },
  { id: 'profile', label: 'Profile', icon: UserCircle },
];

const PAGE_TITLES: Record<ActivePage, string> = {
  dashboard: 'Dashboard',
  expenses: 'Expense Ledger',
  analytics: 'Financial Analytics',
  'ai-insights': 'AI Insights & Advisor',
  budget: 'Budget & Alerts',
  profile: 'Account & Preferences',
};

function AppShell() {
  const { theme, toggleTheme } = useTheme();
  const { toasts, showToast, dismissToast } = useToast();

  const [user, setUser] = useState<User | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [budget, setBudget] = useState<Budget | null>(null);
  const [monthlyStats, setMonthlyStats] = useState<MonthlyStats | null>(null);
  const [categoryStats, setCategoryStats] = useState<CategoryStats | null>(null);
  const [recentExpenses, setRecentExpenses] = useState<Expense[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const [activePage, setActivePage] = useState<ActivePage>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);

  const refreshWorkspace = useCallback(async () => {
    if (!user) return;
    setDataLoading(true);
    try {
      const [statsRes, catRes, expRes, budgetRes, notifRes] = await Promise.all([
        api.getMonthlyStats(),
        api.getCategoryStats('month'),
        api.getExpenses({ page: 1, limit: 10 }),
        api.getBudget(),
        api.getNotifications(),
      ]);
      setMonthlyStats(statsRes);
      setCategoryStats(catRes);
      setRecentExpenses(expRes.expenses);
      setBudget(budgetRes.budget);
      setNotifications(notifRes.notifications);
      setRefreshTrigger((n) => n + 1);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to refresh workspace.', 'error');
    } finally {
      setDataLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    if (user) {
      refreshWorkspace();
    }
  }, [user, refreshWorkspace]);

  const handleAuthenticated = (auth: AuthResponse) => {
    setAuthToken(auth.token);
    setUser(auth.user);
    setBudget(auth.budget);
    setCategories(auth.categories);
    setActivePage('dashboard');
    showToast(`Welcome back, ${auth.user.name}.`, 'success');
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setMonthlyStats(null);
    setCategoryStats(null);
    setRecentExpenses([]);
    setNotifications([]);
    setNotifOpen(false);
  };

  const handleSaveExpense = async (payload: {
    id?: string;
    amount: number;
    category: string;
    description: string;
    merchant?: string;
    date: string;
  }) => {
    if (payload.id) {
      await api.updateExpense(payload.id, payload);
      showToast('Expense updated.', 'success');
    } else {
      await api.createExpense(payload);
      showToast('Expense added to ledger.', 'success');
    }
    if (!categories.includes(payload.category)) {
      const me = await api.getMe();
      setCategories(me.categories);
    }
    await refreshWorkspace();
  };

  const handleDeleteExpense = async (id: string) => {
    try {
      await api.deleteExpense(id);
      showToast('Expense deleted.', 'info');
      await refreshWorkspace();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete expense.', 'error');
    }
  };

  if (!user) {
    return (
      <>
        <AuthView onAuthenticated={handleAuthenticated} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const urgentAlertCount = notifications.filter(
    (n) => n.type === 'danger' || n.type === 'warning'
  ).length;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
            Finora
          </span>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActivePage('profile')}
            className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors"
          >
            <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
              {user.name}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {user.email}
            </p>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
                  <Wallet className="w-4 h-4" />
                </div>
                <span className="font-display text-base font-bold">Finora</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-lg text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActivePage(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap ${
                      active
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block">
                Finora Workspace / {PAGE_TITLES[activePage]}
              </p>
              <h1 className="font-display text-lg font-semibold tracking-tight truncate">
                {PAGE_TITLES[activePage]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle light or dark mode"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Budget alerts and notifications"
                className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {urgentAlertCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[10px] font-mono font-semibold flex items-center justify-center">
                    {urgentAlertCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-4 space-y-3 z-50">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-xs font-semibold text-slate-900 dark:text-white">
                      Alerts & Summaries
                    </h2>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      Close
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="py-4 text-xs text-slate-500">No active notifications.</p>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className="py-2.5 space-y-1">
                          <p
                            className={`text-xs font-medium ${
                              n.type === 'danger'
                                ? 'text-red-600 dark:text-red-400'
                                : n.type === 'warning'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {n.title}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400 leading-snug">
                            {n.message}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Primary CTA */}
            <button
              type="button"
              onClick={() => {
                setEditingExpense(null);
                setExpenseModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Expense</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activePage === 'dashboard' && (
            <DashboardView
              currency={user.currency}
              stats={monthlyStats}
              categoryStats={categoryStats}
              recentExpenses={recentExpenses}
              budget={budget}
              loading={dataLoading}
              onRefresh={refreshWorkspace}
              onOpenAddModal={() => {
                setEditingExpense(null);
                setExpenseModalOpen(true);
              }}
              onOpenEditModal={(exp) => {
                setEditingExpense(exp);
                setExpenseModalOpen(true);
              }}
              onOpenReceiptModal={() => setReceiptModalOpen(true)}
              onDeleteExpense={handleDeleteExpense}
              onNavigate={setActivePage}
              showToast={showToast}
            />
          )}

          {activePage === 'expenses' && (
            <ExpensesView
              currency={user.currency}
              categories={categories}
              refreshTrigger={refreshTrigger}
              onOpenAddModal={() => {
                setEditingExpense(null);
                setExpenseModalOpen(true);
              }}
              onOpenEditModal={(exp) => {
                setEditingExpense(exp);
                setExpenseModalOpen(true);
              }}
              onOpenReceiptModal={() => setReceiptModalOpen(true)}
              onDeleteExpense={handleDeleteExpense}
            />
          )}

          {activePage === 'analytics' && (
            <AnalyticsView
              currency={user.currency}
              monthlyStats={monthlyStats}
              refreshTrigger={refreshTrigger}
            />
          )}

          {activePage === 'ai-insights' && (
            <AiInsightsView
              currency={user.currency}
              monthlyIncome={budget?.monthlyIncome ?? 50000}
              onBudgetApplied={refreshWorkspace}
              showToast={showToast}
            />
          )}

          {activePage === 'budget' && (
            <BudgetView
              currency={user.currency}
              categories={categories}
              budget={budget}
              categoryStats={categoryStats}
              monthlySpent={monthlyStats?.totalSpent ?? 0}
              onSaved={refreshWorkspace}
              showToast={showToast}
            />
          )}

          {activePage === 'profile' && (
            <ProfileView
              user={user}
              categories={categories}
              onUserUpdated={(updatedUser, updatedCats) => {
                setUser(updatedUser);
                setCategories(updatedCats);
              }}
              onLogout={handleLogout}
              showToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Modals & Toasts */}
      <ExpenseModal
        isOpen={expenseModalOpen}
        onClose={() => {
          setExpenseModalOpen(false);
          setEditingExpense(null);
        }}
        onSave={handleSaveExpense}
        categories={categories}
        currency={user.currency}
        initialExpense={editingExpense}
      />

      <ReceiptScannerModal
        isOpen={receiptModalOpen}
        onClose={() => setReceiptModalOpen(false)}
        onSaved={refreshWorkspace}
        categories={categories}
        currency={user.currency}
        showToast={showToast}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppShell />
    </ThemeProvider>
  );
}
