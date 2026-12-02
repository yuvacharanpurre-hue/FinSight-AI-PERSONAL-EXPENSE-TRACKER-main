import { CurrencyCode } from '../types';

const CURRENCY_CONFIG: Record<CurrencyCode, { locale: string; symbol: string }> = {
  INR: { locale: 'en-IN', symbol: '₹' },
  USD: { locale: 'en-US', symbol: '$' },
  EUR: { locale: 'de-DE', symbol: '€' },
  GBP: { locale: 'en-GB', symbol: '£' },
};

export function formatMoney(amount: number, currency: CurrencyCode = 'INR'): string {
  const cfg = CURRENCY_CONFIG[currency] || CURRENCY_CONFIG.INR;
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat(cfg.locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: safe % 1 === 0 ? 0 : 2,
    }).format(safe);
  } catch {
    return `${cfg.symbol}${safe.toLocaleString()}`;
  }
}

export function getCurrencySymbol(currency: CurrencyCode = 'INR'): string {
  return CURRENCY_CONFIG[currency]?.symbol || '₹';
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const CHART_COLORS = [
  '#059669', // emerald-600
  '#2563eb', // blue-600
  '#7c3aed', // violet-600
  '#d97706', // amber-600
  '#0891b2', // cyan-600
  '#dc2626', // red-600
  '#4f46e5', // indigo-600
  '#64748b', // slate-500
  '#10b981', // emerald-500
];

export function getCategoryColor(category: string, index = 0): string {
  const known: Record<string, string> = {
    Food: '#059669',
    Transport: '#2563eb',
    Shopping: '#7c3aed',
    Bills: '#d97706',
    Entertainment: '#0891b2',
    Health: '#dc2626',
    Education: '#4f46e5',
    Subscriptions: '#0d9488',
    Others: '#64748b',
  };
  return known[category] || CHART_COLORS[index % CHART_COLORS.length];
}
