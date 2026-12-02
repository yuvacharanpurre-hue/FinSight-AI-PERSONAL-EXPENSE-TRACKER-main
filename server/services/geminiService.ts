import { GoogleGenAI, Type } from '@google/genai';
import { AppError } from '../middleware/authMiddleware.js';
import { BudgetRecord, CurrencyCode, ExpenseRecord } from '../models/types.js';

const MODEL_NAME = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AppError(
      'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.',
      503
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function handleGeminiError(error: unknown): never {
  if (error instanceof AppError) throw error;
  const errObj = error as { status?: number; message?: string };
  const msg = errObj?.message || 'Failed to communicate with Gemini AI service.';
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || errObj?.status === 403) {
    throw new AppError(
      'Gemini API key was rejected. Please verify GEMINI_API_KEY in Settings > Secrets.',
      403
    );
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || errObj?.status === 429) {
    throw new AppError(
      'Gemini API quota limit reached. Please try again shortly or check your quota in Settings > Secrets.',
      429
    );
  }
  throw new AppError(msg, 502);
}

export interface ExpenseAnalysisResult {
  summary: string;
  spendingPatterns: string[];
  savingsSuggestions: string[];
  unusualExpenses: string[];
  topCategoryInsight: string;
}

export async function analyzeExpensesWithGemini(
  expenses: ExpenseRecord[],
  budget: BudgetRecord,
  currency: CurrencyCode
): Promise<ExpenseAnalysisResult> {
  const ai = getGeminiClient();
  const compact = expenses.slice(0, 60).map((e) => ({
    amount: e.amount,
    category: e.category,
    description: e.description,
    merchant: e.merchant,
    date: e.date,
  }));

  const prompt = `Analyze these personal expenses and provide clear, actionable financial intelligence.
Currency: ${currency}
Monthly Budget: ${budget.monthlyBudget}
Monthly Income: ${budget.monthlyIncome}

Provide:
1. Monthly summary (concise 2-sentence overview)
2. Spending patterns (3 specific observations grounded in the numbers)
3. Savings suggestions (3 concrete, practical ways to save based on these categories)
4. Unusual expenses (any spikes, duplicates, or noteworthy high-ticket items; return empty array if none)
5. Top category insight (1 focused observation on the highest-spend category)

Expenses JSON:
${JSON.stringify(compact)}`;

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
      config: {
        systemInstruction:
          'You are a sharp, pragmatic personal finance analyst. Be specific, cite actual categories and amounts from the provided JSON, and avoid generic fluff.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            spendingPatterns: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            savingsSuggestions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            unusualExpenses: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            topCategoryInsight: { type: Type.STRING },
          },
          required: [
            'summary',
            'spendingPatterns',
            'savingsSuggestions',
            'unusualExpenses',
            'topCategoryInsight',
          ],
        },
      },
    });

    const text = (response.text ?? '{}').trim();
    return JSON.parse(text) as ExpenseAnalysisResult;
  } catch (err) {
    handleGeminiError(err);
  }
}

export interface ParsedExpenseResult {
  amount: number;
  category: string;
  description: string;
  merchant?: string;
  date: string;
}

export async function parseNaturalLanguageExpense(
  inputText: string,
  availableCategories: string[],
  todayIso: string,
  currency: CurrencyCode
): Promise<ParsedExpenseResult> {
  const ai = getGeminiClient();

  const prompt = `Extract a structured expense entry from the user's natural language text.
Today's date is ${todayIso}. User's primary currency is ${currency}.
Allowed categories: ${availableCategories.join(', ')}.
If the user says "today", use ${todayIso}. If "yesterday", subtract 1 day. Always return date in YYYY-MM-DD format.
Pick the closest matching category from the allowed categories list.
Extract a clean, concise description and optional merchant name if mentioned.

User text: "${inputText}"`;

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
      config: {
        systemInstruction:
          'Extract expense details accurately into JSON. Amount must be a positive number.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            amount: { type: Type.NUMBER },
            category: { type: Type.STRING },
            description: { type: Type.STRING },
            merchant: { type: Type.STRING },
            date: { type: Type.STRING },
          },
          required: ['amount', 'category', 'description', 'date'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as ParsedExpenseResult;
    if (!parsed.amount || typeof parsed.amount !== 'number' || parsed.amount <= 0) {
      throw new AppError('Could not detect a valid expense amount from your text. Try including a number like "350 on lunch today".', 422);
    }

    const matchedCategory =
      availableCategories.find((c) => c.toLowerCase() === (parsed.category || '').toLowerCase()) ||
      'Others';

    return {
      amount: parsed.amount,
      category: matchedCategory,
      description: (parsed.description || inputText).slice(0, 120),
      merchant: parsed.merchant ? parsed.merchant.slice(0, 60) : undefined,
      date: /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : todayIso,
    };
  } catch (err) {
    handleGeminiError(err);
  }
}

export interface BudgetPlanResult {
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

export async function generateBudgetPlanWithGemini(
  salary: number,
  currency: CurrencyCode,
  availableCategories: string[],
  recentCategoryTotals: Record<string, number>
): Promise<BudgetPlanResult> {
  const ai = getGeminiClient();

  const prompt = `Create a practical monthly personal budget plan for a monthly income/salary of ${salary} ${currency}.
Categories to allocate across: ${availableCategories.join(', ')}.
User's current monthly spending by category for reference: ${JSON.stringify(recentCategoryTotals)}.
Follow a balanced 50/30/20-inspired discipline tailored to their habits. Ensure all category amounts plus savingsTarget equal or stay cleanly within ${salary}.`;

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
      config: {
        systemInstruction:
          'You are a certified financial planner. Return structured JSON with realistic rounded integer allocations.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            savingsTarget: { type: Type.NUMBER },
            totalAllocatedBudget: { type: Type.NUMBER },
            categories: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  category: { type: Type.STRING },
                  amount: { type: Type.NUMBER },
                  percentage: { type: Type.NUMBER },
                  rationale: { type: Type.STRING },
                },
                required: ['category', 'amount', 'percentage', 'rationale'],
              },
            },
          },
          required: ['summary', 'savingsTarget', 'totalAllocatedBudget', 'categories'],
        },
      },
    });

    return JSON.parse((response.text ?? '{}').trim()) as BudgetPlanResult;
  } catch (err) {
    handleGeminiError(err);
  }
}

export async function chatWithFinancialAdvisor(
  message: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  context: {
    currency: CurrencyCode;
    monthlyIncome: number;
    monthlyBudget: number;
    currentMonthSpent: number;
    categoryTotals: Record<string, number>;
    recentExpenses: Array<{ amount: number; category: string; description: string; date: string }>;
  }
): Promise<string> {
  const ai = getGeminiClient();

  const recentTranscript = history
    .slice(-8)
    .map((h) => `${h.role === 'user' ? 'User' : 'Advisor'}: ${h.content}`)
    .join('\n');

  const prompt = `Financial snapshot for this user (${context.currency}):
- Monthly Income: ${context.monthlyIncome}
- Monthly Budget: ${context.monthlyBudget}
- Spent This Month: ${context.currentMonthSpent}
- Category Breakdown This Month: ${JSON.stringify(context.categoryTotals)}
- Recent Transactions: ${JSON.stringify(context.recentExpenses.slice(0, 15))}

${recentTranscript ? `Conversation so far:\n${recentTranscript}\n\n` : ''}User's question: ${message}`;

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
      config: {
        systemInstruction:
          'You are Finora Financial Advisor, a clear, concise, data-driven personal finance advisor. Reference the user’s real spending numbers and categories directly. Use short paragraphs or crisp bullet points. Never invent numbers not in their snapshot.',
      },
    });

    return (response.text ?? 'I could not generate a response right now.').trim();
  } catch (err) {
    handleGeminiError(err);
  }
}

export interface ScannedReceiptResult {
  amount: number;
  merchant: string;
  category: string;
  description: string;
  date: string;
  confidenceNote: string;
}

export async function scanReceiptWithGemini(
  base64Data: string,
  mimeType: string,
  availableCategories: string[],
  todayIso: string
): Promise<ScannedReceiptResult> {
  const ai = getGeminiClient();

  const imagePart = {
    inlineData: {
      mimeType,
      data: base64Data,
    },
  };

  const textPart = {
    text: `Inspect this receipt image and extract the total purchase amount, merchant/store name, best matching category from [${availableCategories.join(', ')}], a concise description of items purchased, and the receipt date in YYYY-MM-DD format (if unreadable or missing, use ${todayIso}). Also provide a short confidenceNote summarizing what was read.`,
  };

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: { parts: [imagePart, textPart] },
      config: {
        systemInstruction:
          'You are a high-precision OCR receipt parser. Extract the final total paid accurately.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            amount: { type: Type.NUMBER },
            merchant: { type: Type.STRING },
            category: { type: Type.STRING },
            description: { type: Type.STRING },
            date: { type: Type.STRING },
            confidenceNote: { type: Type.STRING },
          },
          required: ['amount', 'merchant', 'category', 'description', 'date', 'confidenceNote'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as ScannedReceiptResult;
    if (!parsed.amount || typeof parsed.amount !== 'number' || parsed.amount <= 0) {
      throw new AppError('Could not read a valid total amount from this receipt image.', 422);
    }

    const matchedCategory =
      availableCategories.find((c) => c.toLowerCase() === (parsed.category || '').toLowerCase()) ||
      'Others';

    return {
      amount: parsed.amount,
      merchant: (parsed.merchant || 'Merchant').slice(0, 60),
      category: matchedCategory,
      description: (parsed.description || parsed.merchant || 'Scanned Receipt').slice(0, 120),
      date: /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : todayIso,
      confidenceNote: parsed.confidenceNote || 'Extracted from receipt image.',
    };
  } catch (err) {
    handleGeminiError(err);
  }
}
