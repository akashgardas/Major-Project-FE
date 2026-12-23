import { LoadingState } from '../ui/LoadingState';
import React, { useState } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/authContext';
import { api } from '../../services/api';
import { Sidebar } from './Sidebar';
import { TopNavbar } from './TopNavbar';

export const AppLayout: React.FC = () => {
  const { status, student } = useAuth();
  const { pathname, search, hash } = useLocation();

  if (student) return <StudentLayout key={student.id} />;
  if (status === 'anonymous') {
    return <Navigate to="/login" replace state={{ from: pathname + search + hash }} />;
  }
  return (
    <main className="grid min-h-screen place-items-center bg-page-bg p-6 text-text-primary">
      {status === 'loading' ? <LoadingState variant="brand">Preparing your workspace</LoadingState> : (
        <div className="w-full max-w-sm space-y-4 rounded-xl border border-border-subtle bg-surface-card p-6 shadow-sm">
          <p role="alert">Your student profile couldn’t be loaded.</p>
          <div className="flex flex-wrap items-center gap-4 text-sm font-semibold">
            <button type="button" className="rounded-lg bg-primary-navy px-4 py-2 text-white"
              onClick={() => void api.restoreSession()}>Try again</button>
            <Link to="/login" className="text-copper hover:underline">Sign in</Link>
          </div>
        </div>
      )}
    </main>
  );
};

function StudentLayout() {
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  return (
    <div className="flex h-dvh w-full bg-page-bg text-text-primary overflow-hidden selection:bg-copper selection:text-white transition-colors duration-200">
      
      {/* Desktop Sidebar */}
      <div className="hidden md:block h-full">
        <Sidebar />
      </div>

      {/* Mobile Sidebar Overlay */}
      {isMobileSidebarOpen && (
        <div 
          className="fixed inset-0 bg-primary-navy/40 dark:bg-black/60 z-40 md:hidden backdrop-blur-sm transition-opacity"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}

      {/* Mobile Sidebar */}
      <div 
        inert={!isMobileSidebarOpen}
        className={`fixed inset-y-0 left-0 z-50 transform transition-transform duration-300 ease-in-out md:hidden ${
          isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <Sidebar onNavigate={() => setIsMobileSidebarOpen(false)} />
      </div>

      {/* Main Content Area */}
      <div className="flex flex-col flex-1 min-w-0 h-full overflow-hidden">
        <TopNavbar onMenuClick={() => setIsMobileSidebarOpen(true)} />
        
        <main className="workspace-main flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>

    </div>
  );
}
