import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useStudent } from '../../contexts/authContext';
import { StudentAvatar } from '../ui/StudentAvatar';
import { api } from '../../services/api';

export const Sidebar: React.FC<{ onNavigate?: () => void }> = ({ onNavigate }) => {
  const student = useStudent();

  const topNavItems = [
    { name: 'Dashboard', path: '/dashboard', icon: 'grid_view' },
    { name: 'Learning Planner', path: '/learning', icon: 'menu_book' },
    { name: 'AI Tutor', path: '/tutor', icon: 'psychiatry' },
    { name: 'AI Assessment', path: '/quiz', icon: 'quiz' },
    { name: 'Daily Quizzes', path: '/daily-quizzes', icon: 'event_available' },
  ];

  const bottomNavItems = [
    { name: 'Settings', path: '/settings', icon: 'settings' },
  ];

  return (
    <aside className="w-64 bg-surface-subtle dark:bg-page-bg border-r border-border-subtle flex flex-col justify-between h-full overflow-y-auto shrink-0 transition-colors duration-200">
      
      {/* Brand & Top Nav */}
      <div>
        <div className="h-16 px-gutter flex items-center gap-space-xs mb-4">
          <span className="w-8 h-8 rounded-lg bg-primary-navy flex items-center justify-center text-white shrink-0">
            <span className="material-symbols-outlined text-[18px]">auto_stories</span>
          </span>
          <span className="font-headline-sm text-[20px] text-text-primary font-bold tracking-tight shrink-0">LearnSphere</span>
          <span className="ml-auto font-label-sm text-[10px] uppercase tracking-wider text-text-secondary bg-surface-card border border-border-subtle px-1.5 py-0.5 rounded">v2.8</span>
        </div>

        <nav className="px-space-md space-y-1">
          {topNavItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={onNavigate}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg font-label-md text-[13px] font-medium transition-all ${
                  isActive
                    ? 'bg-primary-navy text-white shadow-sm'
                    : 'text-text-secondary hover:text-text-primary hover:bg-surface-card dark:hover:bg-surface-elevated'
                }`
              }
            >
              <span className="material-symbols-outlined text-[18px]">{item.icon}</span>
              <span>{item.name}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      {/* User & Bottom Nav */}
      <div className="p-space-md mt-6">
        <Link to="/profile" onClick={onNavigate}
          className="mb-space-sm flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-surface-card">
          <StudentAvatar name={student.name} className="size-9 text-sm" />
          <div className="min-w-0">
            <div className="truncate font-label-md text-label-md font-bold text-text-primary">{student.name}</div>
            <div className="truncate text-[11px] text-text-secondary" title={student.email}>{student.email}</div>
          </div>
        </Link>

        
        <div className="space-y-1">
          {bottomNavItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={onNavigate}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg font-label-md text-[13px] font-medium transition-all ${
                  isActive
                    ? 'bg-primary-navy text-white shadow-sm'
                    : 'text-text-secondary hover:text-text-primary hover:bg-surface-card dark:hover:bg-surface-elevated'
                }`
              }
            >
              <span className="material-symbols-outlined text-[18px]">{item.icon}</span>
              <span>{item.name}</span>
            </NavLink>
          ))}
          <button type="button" onClick={() => { void api.logout().catch(() => {}); }}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 font-label-md text-[13px] font-medium text-text-secondary transition-all hover:bg-surface-card hover:text-text-primary disabled:opacity-50 dark:hover:bg-surface-elevated">
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">logout</span>
            <span>Log out</span>
          </button>
        </div>
      </div>
      
    </aside>
  );
};
