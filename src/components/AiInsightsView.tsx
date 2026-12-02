import React, { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Calculator,
  Check,
  Lightbulb,
  Loader2,
  Send,
  TrendingUp,
} from 'lucide-react';
import { api } from '../services/api';
import { BudgetPlan, CurrencyCode, ExpenseAnalysis } from '../types';
import { formatMoney, getCurrencySymbol } from '../utils/format';

interface AiInsightsViewProps {
  currency: CurrencyCode;
  monthlyIncome: number;
  onBudgetApplied: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const QUICK_PROMPTS = [
  'How can I save money this month?',
  'Where am I overspending?',
  'Suggest a balanced monthly budget plan.',
  'Analyze my recent spending behavior.',
];

export function AiInsightsView({
  currency,
  monthlyIncome,
  onBudgetApplied,
  showToast,
}: AiInsightsViewProps) {
  const [activeTab, setActiveTab] = useState<'analyzer' | 'planner' | 'chat'>('analyzer');

  // Analyzer state
  const [analysis, setAnalysis] = useState<ExpenseAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  // Budget Planner state
  const [salaryInput, setSalaryInput] = useState(String(monthlyIncome || 50000));
  const [plan, setPlan] = useState<BudgetPlan | null>(null);
  const [planning, setPlanning] = useState(false);
  const [applyingPlan, setApplyingPlan] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content:
        'Ask me anything about your spending patterns, budget limits, or ways to increase your monthly savings. My answers use your live transaction history.',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  const handleRunAnalysis = async () => {
    setAnalyzing(true);
    setAnalyzeError(null);
    try {
      const res = await api.analyzeExpenses();
      setAnalysis(res.analysis);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Analysis failed.';
      setAnalyzeError(msg);
      showToast(msg, 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(salaryInput);
    if (!Number.isFinite(num) || num <= 0) {
      setPlanError('Please enter a valid monthly income greater than 0.');
      return;
    }
    setPlanning(true);
    setPlanError(null);
    try {
      const res = await api.suggestBudgetPlan(num);
      setPlan(res.plan);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate budget plan.';
      setPlanError(msg);
      showToast(msg, 'error');
    } finally {
      setPlanning(false);
    }
  };

  const handleApplyPlan = async () => {
    if (!plan) return;
    setApplyingPlan(true);
    try {
      const categoryBudgets: Record<string, number> = {};
      for (const item of plan.categories) {
        categoryBudgets[item.category] = Math.round(item.amount);
      }
      await api.updateBudget({
        monthlyIncome: Number(salaryInput),
        monthlyBudget: Math.round(plan.totalAllocatedBudget),
        categoryBudgets,
      });
      await onBudgetApplied();
      showToast('AI budget plan applied to your workspace.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to apply budget.', 'error');
    } finally {
      setApplyingPlan(false);
    }
  };

  const handleSendChat = async (textToSend?: string) => {
    const content = (textToSend ?? chatInput).trim();
    if (!content || chatLoading) return;
    const nextHistory = [...messages, { role: 'user' as const, content }];
    setMessages(nextHistory);
    if (!textToSend) setChatInput('');
    setChatLoading(true);
    try {
      const res = await api.chatAdvisor(content, messages);
      setMessages([...nextHistory, { role: 'assistant', content: res.reply }]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Advisor could not respond right now.';
      showToast(msg, 'error');
      setMessages([
        ...nextHistory,
        { role: 'assistant', content: `Unable to complete request: ${msg}` },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation Tabs */}
      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
        <button
          type="button"
          onClick={() => setActiveTab('analyzer')}
          className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
            activeTab === 'analyzer'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Expense Analyzer
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('planner')}
          className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
            activeTab === 'planner'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          AI Budget Planner
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('chat')}
          className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
            activeTab === 'chat'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Financial Advisor Chat
        </button>
      </div>

      {/* Tab 1: AI Expense Analyzer */}
      {activeTab === 'analyzer' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Gemini Spending Diagnostics
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Analyze your recorded expenses to uncover patterns, unusual spikes, and concrete savings moves.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunAnalysis}
              disabled={analyzing}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-medium whitespace-nowrap shrink-0"
            >
              {analyzing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <TrendingUp className="w-4 h-4" />
              )}
              <span>{analyzing ? 'Analyzing Ledger...' : 'Analyze My Expenses'}</span>
            </button>
          </section>

          {analyzeError && (
            <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300">
              {analyzeError}
            </div>
          )}

          {analysis && (
            <div className="space-y-5">
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-2">
                <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  Monthly Summary
                </p>
                <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                  {analysis.summary}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                  Top category note: {analysis.topCategoryInsight}
                </p>
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <TrendingUp className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <h3>Spending Patterns</h3>
                  </div>
                  <ul className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {analysis.spendingPatterns.map((p, idx) => (
                      <li key={idx} className="pb-2 border-b border-slate-100 dark:border-slate-800 last:border-0 last:pb-0">
                        {p}
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Lightbulb className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <h3>Savings Suggestions</h3>
                  </div>
                  <ul className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {analysis.savingsSuggestions.map((s, idx) => (
                      <li key={idx} className="pb-2 border-b border-slate-100 dark:border-slate-800 last:border-0 last:pb-0">
                        {s}
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <h3>Unusual Expenses</h3>
                  </div>
                  {analysis.unusualExpenses.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No unusual spending spikes detected in your recent transactions.
                    </p>
                  ) : (
                    <ul className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {analysis.unusualExpenses.map((u, idx) => (
                        <li key={idx} className="pb-2 border-b border-slate-100 dark:border-slate-800 last:border-0 last:pb-0">
                          {u}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: AI Budget Planner */}
      {activeTab === 'planner' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              AI Monthly Budget Generator
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 mb-5">
              Enter your monthly salary or take-home income to generate a tailored category budget and savings target.
            </p>

            <form onSubmit={handleGeneratePlan} className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 max-w-lg">
              <div className="flex-1 space-y-1.5">
                <label htmlFor="planner-salary" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Monthly Income ({getCurrencySymbol(currency)})
                </label>
                <input
                  id="planner-salary"
                  type="number"
                  min="1"
                  required
                  value={salaryInput}
                  onChange={(e) => setSalaryInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm tabular-nums"
                />
              </div>
              <button
                type="submit"
                disabled={planning}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-medium whitespace-nowrap"
              >
                {planning ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Calculator className="w-4 h-4" />
                )}
                <span>{planning ? 'Building Plan...' : 'Generate Plan'}</span>
              </button>
            </form>

            {planError && (
              <p className="mt-3 text-xs text-red-600 dark:text-red-400">{planError}</p>
            )}
          </section>

          {plan && (
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Recommended Allocation Plan
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
                    {plan.summary}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleApplyPlan}
                  disabled={applyingPlan}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-medium whitespace-nowrap shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{applyingPlan ? 'Applying...' : 'Apply This Budget'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Total Spending Budget</p>
                  <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatMoney(plan.totalAllocatedBudget, currency)}
                  </p>
                </div>
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Target Monthly Savings</p>
                  <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatMoney(plan.savingsTarget, currency)}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {plan.categories.map((cat) => (
                  <div key={cat.category} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {cat.category}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {cat.rationale}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-xs tabular-nums shrink-0">
                      <span className="text-slate-500 dark:text-slate-400">{cat.percentage}%</span>
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {formatMoney(cat.amount, currency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Tab 3: AI Financial Advisor Chat */}
      {activeTab === 'chat' && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col h-[580px] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Finora Financial Advisor
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Grounded in your live monthly budget and recent transactions
                </p>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}
            {chatLoading && (
              <div className="flex justify-start">
                <div className="rounded-xl bg-slate-100 dark:bg-slate-800/80 px-4 py-3 text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Reviewing your ledger...</span>
                </div>
              </div>
            )}
          </div>

          <div className="px-5 pt-2 pb-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSendChat(q)}
                  disabled={chatLoading}
                  className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendChat();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask about your spending, savings, or budget..."
                className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </section>
      )}
    </div>
  );
}
