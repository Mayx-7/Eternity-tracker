import React, { useEffect, useId, useRef } from 'react';
import { Icon } from './Button';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = 'md:max-w-[480px]',
}: ModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    // Focus modal container once on open without stealing focus on re-renders
    const timer = window.setTimeout(() => {
      if (panelRef.current && !panelRef.current.contains(document.activeElement)) {
        panelRef.current.focus({ preventScroll: true });
      }
    }, 10);

    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
      window.clearTimeout(timer);
      prev?.focus?.({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50 animate-overlay-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="presentation"
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`animate-sheet-in w-full ${maxWidthClass} max-h-[90dvh] overflow-y-auto rounded-t-xl md:rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg pb-[max(1.5rem,env(safe-area-inset-bottom))] md:p-gutter-xl focus:outline-none`}
      >
        <div className="flex items-start justify-between gap-gutter-md mb-gutter-lg">
          <div className="min-w-0">
            <h2 id={titleId} className="font-headline text-headline-md text-on-surface">
              {title}
            </h2>
            {subtitle ? (
              <p className="font-body text-body-sm text-on-surface-variant mt-gutter-xs">
                {subtitle}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="tap-target w-8 h-8 rounded-full bg-surface-container-low border border-outline-variant text-on-surface-variant hover:border-primary hover:text-on-surface flex items-center justify-center shrink-0 transition-colors duration-state-change"
          >
            <Icon name="close" size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
