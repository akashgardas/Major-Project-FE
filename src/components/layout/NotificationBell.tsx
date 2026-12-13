import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../../services/api';
import { dailyQuizApi, hasApiStatus, notificationRefreshEvent } from '../../services/dailyQuizApi';
import type { DailyQuizNotification } from '../../types/dailyQuiz';

const pageSize = 10;
const icons: Record<DailyQuizNotification['kind'], string> = {
  quiz_available: 'quiz',
  two_days_remaining: 'schedule',
  final_day: 'schedule',
  challenge_completed: 'task_alt',
  challenge_expired: 'event_busy',
};

type NotificationPage = {
  key: string;
  items: DailyQuizNotification[];
  error?: string;
};

export function NotificationBell() {
  const { pathname } = useLocation();
  const panelId = useId();
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [offset, setOffset] = useState(0);
  const [version, setVersion] = useState(0);
  const [unread, setUnread] = useState(0);
  const [expired, setExpired] = useState(false);
  const [remote, setRemote] = useState<NotificationPage>();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const locked = useRef(false);
  const token = api.getToken();
  const key = `${pathname}:${offset}:${version}`;
  const page = remote?.key === key ? remote : undefined;

  useEffect(() => {
    if (!token || expired) return;
    let current: AbortController | undefined;
    function fetchNotifications() {
      current?.abort();
      const controller = new AbortController();
      current = controller;
      const list = open ? dailyQuizApi.notifications(pageSize + 1, offset, controller.signal) : Promise.resolve([]);
      void Promise.all([dailyQuizApi.unreadCount(controller.signal), list]).then(([count, items]) => {
        if (controller.signal.aborted) return;
        setUnread(count.unread_count);
        if (open) setRemote({ key, items });
      }).catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (hasApiStatus(error, 401)) {
          setUnread(0);
          setExpired(true);
        } else if (open) {
          setRemote({ key, items: [], error: 'Could not load notifications.' });
        }
      });
    }
    fetchNotifications();
    window.addEventListener('focus', fetchNotifications);
    window.addEventListener(notificationRefreshEvent, fetchNotifications);
    return () => {
      current?.abort();
      window.removeEventListener('focus', fetchNotifications);
      window.removeEventListener(notificationRefreshEvent, fetchNotifications);
    };
  }, [token, expired, open, offset, key]);

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !wrapper.current?.contains(event.target)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  async function markRead(id?: string) {
    if (locked.current || expired) return;
    locked.current = true;
    setBusy(true);
    setActionError('');
    try {
      if (id) await dailyQuizApi.markRead(id);
      else await dailyQuizApi.markAllRead();
      setVersion(value => value + 1);
    } catch (error) {
      if (hasApiStatus(error, 401)) {
        setUnread(0);
        setExpired(true);
      } else {
        setActionError('Could not update notifications. Please try again.');
      }
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  function toggle() {
    if (!open) {
      setActionError('');
      setOffset(0);
      setVersion(value => value + 1);
    }
    setOpen(!open);
  }

  const count = token && !expired ? unread : 0;
  const control = 'rounded-md px-2 py-1 text-sm font-semibold text-copper hover:bg-surface-subtle disabled:opacity-50';

  return (
    <div className="relative" ref={wrapper}>
      <button type="button" ref={trigger} aria-expanded={open} aria-controls={open ? panelId : undefined}
        aria-label={count ? `Notifications, ${count} unread` : 'Notifications'} onClick={toggle}
        className="relative grid size-10 place-items-center rounded-lg text-text-secondary hover:bg-surface-subtle hover:text-text-primary">
        <span aria-hidden="true" className="material-symbols-outlined text-[20px]">notifications</span>
        {count > 0 && <span aria-hidden="true" className="absolute -top-0.5 -right-1 min-w-4 rounded-full bg-copper px-1 text-[10px] leading-4 font-bold text-page-bg">
          {count > 99 ? '99+' : count}
        </span>}
      </button>
      {open && (
        <section id={panelId} aria-label="Notifications"
          className="fixed inset-x-4 top-16 z-50 rounded-xl border border-border-subtle bg-surface-card shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96">
          <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-4 py-3">
            <h2 className="font-headline-sm text-lg font-bold">Notifications</h2>
            <button type="button" className={control} disabled={busy || count === 0} onClick={() => void markRead()}>Mark all as read</button>
          </div>
          {actionError && <p role="alert" className="px-4 pt-2 text-sm text-error">{actionError}</p>}
          {!token || expired ? (
            <p className="p-4 text-sm text-text-secondary">
              <Link to="/login" className="font-semibold text-copper hover:underline" onClick={() => api.clearAuth()}>Sign in</Link> to view notifications.
            </p>
          ) : !page ? <p className="p-4 text-sm text-text-secondary" role="status">Loading notifications…</p>
            : page.error ? <div className="p-4">
              <p role="alert" className="mb-2 text-sm text-error">{page.error}</p>
              <button type="button" className={control} onClick={() => setVersion(value => value + 1)}>Retry</button>
            </div> : (
              <>
                {page.items.length === 0 ? <p className="p-4 text-sm text-text-secondary">No notifications.</p> : (
                  <ul className="max-h-[min(55vh,26rem)] divide-y divide-border-subtle overflow-y-auto">
                    {page.items.slice(0, pageSize).map(item => (
                      <li key={item.id} className={`flex items-start gap-2 px-3 py-2 ${item.read_at ? '' : 'bg-copper/5'}`}>
                        <Link to={`/daily-quizzes?challenge=${encodeURIComponent(item.challenge_id)}`}
                          className="flex min-w-0 flex-1 items-start gap-2 rounded-md p-1.5 hover:bg-surface-subtle"
                          onClick={() => {
                            if (!item.read_at) void markRead(item.id);
                            setOpen(false);
                          }}>
                          <span aria-hidden="true" className="material-symbols-outlined shrink-0 text-[18px] text-copper">{icons[item.kind]}</span>
                          <span className="min-w-0">
                            <span className={`block text-sm wrap-break-word ${item.read_at ? '' : 'font-semibold'}`}>{item.message}</span>
                            <time className="text-xs text-text-secondary" dateTime={item.created_at}>{new Date(item.created_at).toLocaleString()}</time>
                          </span>
                        </Link>
                        {!item.read_at && <button type="button" className={control} disabled={busy} onClick={() => void markRead(item.id)}
                          aria-label={`Mark as read: ${item.message}`}>Read</button>}
                      </li>
                    ))}
                  </ul>
                )}
                {(offset > 0 || page.items.length > pageSize) && <div className="flex gap-2 border-t border-border-subtle px-4 py-2">
                  <button type="button" className={control} disabled={offset === 0} onClick={() => setOffset(value => value - pageSize)}>Newer</button>
                  <button type="button" className={control} disabled={page.items.length <= pageSize} onClick={() => setOffset(value => value + pageSize)}>Older</button>
                </div>}
              </>
            )}
        </section>
      )}
    </div>
  );
}
