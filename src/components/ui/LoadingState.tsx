import type { ReactNode } from 'react';

export function LoadingState({ children, variant = 'inline' }: { children: ReactNode; variant?: 'inline' | 'panel' | 'brand' }) {
  return <div role="status" className={`learning-loading learning-loading-${variant}`}>
    {variant === 'brand' && <span className="loading-brand">LearnSphere</span>}
    <span className="learning-dots" aria-hidden="true"><i /><i /><i /></span>
    <span>{children}</span>
  </div>;
}

export function Skeleton({ label, cards = 1 }: { label: string; cards?: number }) {
  return <div role="status" className="learning-skeleton" aria-label={label}>
    {Array.from({ length: cards }, (_, index) => <div className="skeleton-card" key={index} aria-hidden="true">
      <div className="skeleton-line skeleton-title" />
      <div className="skeleton-line" />
      <div className="skeleton-line skeleton-short" />
    </div>)}
    <span className="sr-only">{label}</span>
  </div>;
}
