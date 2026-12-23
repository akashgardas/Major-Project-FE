import React from 'react';
import { matchPath, useLocation } from 'react-router-dom';
import { useTheme } from '../../contexts/ThemeContext';

export const ThemeToggle: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  const { pathname } = useLocation();
  const originalAuth = Boolean(matchPath('/login', pathname) || matchPath('/register', pathname));

  return (
    <button
      onClick={toggleTheme}
      type="button"
      id="themeToggleBtn"
      className={`${originalAuth ? 'p-2' : 'inline-grid size-10 place-items-center'} rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-subtle border border-transparent hover:border-border-subtle transition-all`}
      aria-label="Toggle theme" aria-pressed={originalAuth ? undefined : theme === 'dark'}
    >
      <span className="material-symbols-outlined text-[20px]">
        {theme === 'dark' ? 'dark_mode' : 'light_mode'}
      </span>
    </button>
  );
};
