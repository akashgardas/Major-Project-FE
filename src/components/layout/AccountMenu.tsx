import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useStudent } from '../../contexts/authContext';
import { api } from '../../services/api';
import { StudentAvatar } from '../ui/StudentAvatar';

const itemStyle = 'flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm text-text-primary hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-input-focus';

export function AccountMenu() {
  const student = useStudent();
  const { key } = useLocation();
  const menuId = useId();
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [openOn, setOpenOn] = useState<string>();
  const open = openOn === key;

  useEffect(() => {
    if (!open) return;
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !wrapper.current?.contains(event.target)) setOpenOn(undefined);
    }
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpenOn(undefined);
        trigger.current?.focus();
      }
    }
    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('keydown', dismissOnEscape);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('keydown', dismissOnEscape);
    };
  }, [open]);

  return (
    <div className="relative sm:ml-1 sm:border-l sm:border-border-subtle sm:pl-4" ref={wrapper}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpenOn(undefined); }}>
      <button type="button" ref={trigger} aria-label="Account menu" aria-controls={menuId} aria-expanded={open}
        onClick={() => setOpenOn(open ? undefined : key)}
        className="flex items-center gap-2 rounded-lg p-1 text-left hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-input-focus">
        <StudentAvatar name={student.name} className="size-8 text-sm" />
        <span className="hidden max-w-36 truncate text-sm font-semibold text-text-primary lg:block">{student.name}</span>
        <span aria-hidden="true" className="material-symbols-outlined hidden text-[18px] text-text-secondary sm:block">expand_more</span>
      </button>
      {open && (
        <div id={menuId} className="absolute right-0 top-full z-50 mt-2 w-64 max-w-[85vw] rounded-xl border border-border-subtle bg-surface-card p-1.5 shadow-lg">
          <div className="mb-1 border-b border-border-subtle px-3 py-2">
            <p className="break-words font-semibold text-text-primary">{student.name}</p>
            <p className="break-all text-sm text-text-secondary">{student.email}</p>
          </div>
          <Link className={itemStyle} to="/profile" onClick={() => setOpenOn(undefined)}>
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">person</span>Profile
          </Link>
          <Link className={itemStyle} to="/settings" onClick={() => setOpenOn(undefined)}>
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">settings</span>Settings
          </Link>
          <button className={itemStyle} type="button" onClick={() => { void api.logout().catch(() => {}); }}>
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">logout</span>Log out
          </button>
        </div>
      )}
    </div>
  );
}
