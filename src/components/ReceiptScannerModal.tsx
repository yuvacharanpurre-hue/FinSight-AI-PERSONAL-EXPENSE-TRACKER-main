import React, { useRef, useState } from 'react';
import { Check, FileImage, Loader2, Upload, X } from 'lucide-react';
import { api } from '../services/api';
import { CurrencyCode, ScannedReceipt } from '../types';
import { getCurrencySymbol } from '../utils/format';

interface ReceiptScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
  categories: string[];
  currency: CurrencyCode;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function ReceiptScannerModal({
  isOpen,
  onClose,
  onSaved,
  categories,
  currency,
  showToast,
}: ReceiptScannerModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extracted, setExtracted] = useState<ScannedReceipt | null>(null);

  if (!isOpen) return null;

  const resetState = () => {
    setPreviewUrl(null);
    setExtracted(null);
    setError(null);
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, WEBP).');
      return;
    }
    setError(null);
    setExtracted(null);
    const reader = new FileReader();
    reader.onload = () => setPreviewUrl(typeof reader.result === 'string' ? reader.result : null);
    reader.readAsDataURL(file);

    setScanning(true);
    try {
      const res = await api.scanReceipt(file, false);
      setExtracted(res.extracted);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to scan receipt.');
    } finally {
      setScanning(false);
    }
  };

  const handleSaveExtracted = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extracted) return;
    setSaving(true);
    setError(null);
    try {
      await api.createExpense({
        amount: Number(extracted.amount),
        category: extracted.category,
        description: extracted.description,
        merchant: extracted.merchant,
        date: extracted.date,
        source: 'ai-receipt',
      });
      await onSaved();
      showToast('Receipt scanned and saved to expenses.', 'success');
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save scanned expense.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 id="receipt-modal-title" className="font-display text-base font-semibold">
              Scan Receipt with Gemini Vision
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Upload a photo of a bill or invoice to extract amount, merchant, and date.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close receipt scanner"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFileChange(e.target.files?.[0])}
          />

          {!previewUrl ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 dark:hover:border-emerald-500 rounded-xl p-8 flex flex-col items-center justify-center gap-3 text-center transition-colors bg-slate-50/60 dark:bg-slate-950/40"
            >
              <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  Choose a receipt photo
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  PNG, JPG, or WEBP up to 5 MB
                </p>
              </div>
            </button>
          ) : (
            <div className="flex items-center gap-4 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
              <img
                src={previewUrl}
                alt="Uploaded receipt preview"
                className="w-16 h-16 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <FileImage className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{scanning ? 'Analyzing receipt...' : 'Receipt processed'}</span>
                </div>
                {extracted?.confidenceNote && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
                    {extracted.confidenceNote}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={scanning}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                Replace
              </button>
            </div>
          )}

          {scanning && (
            <div className="py-6 flex items-center justify-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
              <span>Extracting merchant, amount, and date...</span>
            </div>
          )}

          {extracted && !scanning && (
            <form onSubmit={handleSaveExtracted} className="space-y-4">
              <div className="grid grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Amount ({getCurrencySymbol(currency)})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={extracted.amount}
                    onChange={(e) =>
                      setExtracted({ ...extracted, amount: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm tabular-nums"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={extracted.date}
                    onChange={(e) => setExtracted({ ...extracted, date: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Merchant
                  </label>
                  <input
                    type="text"
                    required
                    value={extracted.merchant}
                    onChange={(e) => setExtracted({ ...extracted, merchant: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Category
                  </label>
                  <select
                    value={extracted.category}
                    onChange={(e) => setExtracted({ ...extracted, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Description
                </label>
                <input
                  type="text"
                  required
                  value={extracted.description}
                  onChange={(e) => setExtracted({ ...extracted, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium disabled:opacity-60"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{saving ? 'Saving...' : 'Confirm & Save Expense'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
