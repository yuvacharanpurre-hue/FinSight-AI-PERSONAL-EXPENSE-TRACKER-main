import React, { useState } from 'react';
import { LogOut, Moon, Plus, Save, Sun, Trash2 } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { api } from '../services/api';
import { CurrencyCode, User } from '../types';

interface ProfileViewProps {
  user: User;
  categories: string[];
  onUserUpdated: (user: User, categories: string[]) => void;
  onLogout: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const AVATAR_IMAGE = '/src/assets/images/finora_user_avatar_1796099196033.jpg';

const PREDEFINED = new Set([
  'Food',
  'Transport',
  'Shopping',
  'Bills',
  'Entertainment',
  'Health',
  'Education',
  'Others',
]);

export function ProfileView({
  user,
  categories,
  onUserUpdated,
  onLogout,
  showToast,
}: ProfileViewProps) {
  const { theme, toggleTheme } = useTheme();
  const [name, setName] = useState(user.name);
  const [currency, setCurrency] = useState<CurrencyCode>(user.currency);
  const [newCategory, setNewCategory] = useState('');
  const [saving, setSaving] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateProfile({ name: name.trim(), currency });
      onUserUpdated(res.user, res.categories);
      showToast('Profile settings saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCategory.trim();
    if (!trimmed) return;
    try {
      const res = await api.updateProfile({ newCategory: trimmed });
      onUserUpdated(res.user, res.categories);
      setNewCategory('');
      showToast(`Added category "${trimmed}".`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add category.', 'error');
    }
  };

  const handleRemoveCategory = async (cat: string) => {
    try {
      const res = await api.updateProfile({ removeCategory: cat });
      onUserUpdated(res.user, res.categories);
      showToast(`Removed custom category "${cat}".`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove category.', 'error');
    }
  };

  const initials = user.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="max-w-3xl space-y-6">
      {/* Account Summary */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {!avatarError ? (
            <img
              src={AVATAR_IMAGE}
              alt={`${user.name} profile portrait`}
              referrerPolicy="no-referrer"
              onError={() => setAvatarError(true)}
              className="w-16 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-xl bg-emerald-600 text-white font-display font-semibold text-lg flex items-center justify-center shrink-0">
              {initials}
            </div>
          )}
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {user.name}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {user.email} {user.isDemo ? '· Demo Workspace' : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/30 hover:text-red-600 dark:hover:text-red-400 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </section>

      {/* Profile Preferences */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-4">
          Workspace Preferences
        </h3>
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="prof-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Display Name
              </label>
              <input
                id="prof-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prof-currency" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Display Currency
              </label>
              <select
                id="prof-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="INR">INR (₹) — Indian Rupee</option>
                <option value="USD">USD ($) — US Dollar</option>
                <option value="EUR">EUR (€) — Euro</option>
                <option value="GBP">GBP (£) — British Pound</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>Switch to {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-medium"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Custom Categories Management */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Expense Categories
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Predefined categories plus any custom categories you create.
          </p>
        </div>

        <form onSubmit={handleAddCategory} className="flex items-center gap-2 max-w-md">
          <input
            type="text"
            maxLength={30}
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            placeholder="Add custom category (e.g. Pets, Travel)..."
            className="flex-1 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
          />
          <button
            type="submit"
            disabled={!newCategory.trim()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </form>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {categories.map((cat) => {
            const isDefault = PREDEFINED.has(cat);
            return (
              <div key={cat} className="py-2.5 flex items-center justify-between text-sm">
                <span className="text-slate-800 dark:text-slate-200">{cat}</span>
                {isDefault ? (
                  <span className="text-xs text-slate-400">Default</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleRemoveCategory(cat)}
                    className="inline-flex items-center gap-1 text-xs text-red-600 dark:text-red-400 hover:underline"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
