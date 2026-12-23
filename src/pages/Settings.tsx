import { Link } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import { api } from '../services/api';

export function Settings() {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-7 lg:p-10">
      <h1 className="font-headline-xl text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">Settings</h1>
      <section aria-labelledby="appearance" className="rounded-xl border border-border-subtle bg-surface-card p-6 shadow-sm sm:p-8">
        <h2 id="appearance" className="font-headline-md text-xl font-bold text-text-primary">Appearance</h2>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-text-secondary">Current theme: {theme === 'dark' ? 'Dark' : 'Light'}</p>
          <button type="button" onClick={toggleTheme}
            className="rounded-lg border border-border-subtle px-4 py-2.5 text-sm font-semibold text-text-primary hover:bg-surface-subtle">
            Switch to {theme === 'dark' ? 'light' : 'dark'} mode
          </button>
        </div>
      </section>
      <section aria-labelledby="account" className="rounded-xl border border-border-subtle bg-surface-card p-6 shadow-sm sm:p-8">
        <h2 id="account" className="font-headline-md text-xl font-bold text-text-primary">Account</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link to="/profile" className="rounded-lg border border-border-subtle px-4 py-2.5 text-sm font-semibold text-text-primary hover:bg-surface-subtle">Edit profile</Link>
          <button type="button" onClick={() => { void api.logout().catch(() => {}); }}
            className="rounded-lg border border-border-subtle px-4 py-2.5 text-sm font-semibold text-text-primary hover:bg-surface-subtle">
            Log out
          </button>
        </div>
      </section>
    </div>
  );
}
