import React from 'react';
import { ThemeToggle } from '../ui/ThemeToggle';
import { NotificationBell } from './NotificationBell';
import { AccountMenu } from './AccountMenu';

interface TopNavbarProps {
  onMenuClick: () => void;
}

export const TopNavbar: React.FC<TopNavbarProps> = ({ onMenuClick }) => {
  return (
    <header className="h-[72px] shrink-0 px-4 md:px-8 border-b border-border-subtle bg-surface-card flex items-center justify-between sticky top-0 z-40 transition-colors duration-200">
      
      <div className="flex items-center gap-4 flex-1">
        <button 
          className="md:hidden p-1 text-text-secondary hover:text-text-primary transition-colors"
          onClick={onMenuClick}
          aria-label="Toggle mobile menu"
        >
          <span className="material-symbols-outlined text-[24px]">menu</span>
        </button>

      </div>

      <div className="flex items-center gap-2 sm:gap-4 ml-4 shrink-0">
        <NotificationBell />

        <ThemeToggle />

        <AccountMenu />
      </div>
    </header>
  );
};
