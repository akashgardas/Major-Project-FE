import React from 'react';
import { Link } from 'react-router-dom';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t transition-colors duration-200 py-12 bg-surface-subtle border-border-subtle">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
          {/* Col 1: Brand Info */}
          <div className="col-span-2 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg flex items-center justify-center font-semibold text-white bg-primary-navy border border-copper/35">
                <svg className="w-4 h-4 text-page-bg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <circle cx="12" cy="12" r="9"/>
                  <path d="M12 3a9 9 0 0 1 9 9" stroke="#B8734A" strokeWidth="2.5"/>
                </svg>
              </div>
              <span className="text-lg font-bold tracking-tight text-text-primary">LearnSphere</span>
            </div>
            <p className="text-sm leading-relaxed max-w-sm text-text-secondary">
              Study with AI Tutor, build a learning plan, and track your assessment and daily quiz results.
            </p>
          </div>

          {/* Col 2: Product */}
          <div className="space-y-3">
            <h4 className="text-sm uppercase font-bold tracking-wider text-text-primary">Product</h4>
            <ul className="space-y-2 text-sm text-text-secondary">
              <li><a href="#features" className="hover:underline">Features</a></li>
            </ul>
          </div>

          {/* Col 4: Account */}
          <div className="space-y-3">
            <h4 className="text-sm uppercase font-bold tracking-wider text-text-primary">Account</h4>
            <ul className="space-y-2 text-sm text-text-secondary">
              <li><Link to="/login" className="hover:underline">Log In</Link></li>
              <li><Link to="/register" className="hover:underline">Sign Up</Link></li>
            </ul>
          </div>
        </div>

      </div>
    </footer>
  );
};
