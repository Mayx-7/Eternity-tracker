import React from 'react';
import { Icon } from './Button';
import { formatSubjectNumber } from '../../lib/format';
import { SLOT_BG_CLASS, type SlotIndex } from '../../lib/slots';

interface ChipProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'slot'> {
  active?: boolean;
  slot?: SlotIndex;
  icon?: string;
}

export function Chip({
  active = false,
  slot,
  icon,
  className = '',
  children,
  ...props
}: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={`inline-flex items-center gap-gutter-xs rounded-full px-gutter-md py-1.5 min-h-[36px] text-label-md border transition-colors duration-state-change whitespace-nowrap ${
        active
          ? 'bg-primary text-on-primary border-primary'
          : 'bg-surface-container-lowest text-on-surface border-outline-variant hover:border-primary'
      } ${className}`}
      {...props}
    >
      {slot ? (
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${active ? 'bg-on-primary' : SLOT_BG_CLASS[slot]}`}
          aria-hidden="true"
        />
      ) : null}
      {icon ? <Icon name={icon} size={15} /> : null}
      {children}
    </button>
  );
}

interface SubjectBadgeProps {
  position: number;
  slot: SlotIndex;
  compact?: boolean;
}

export function SubjectBadge({ position, slot, compact = false }: SubjectBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full bg-surface-container-low font-mono text-mono-sm text-on-surface-variant tabular-nums shrink-0 ${
        compact ? 'gap-1 px-gutter-sm py-0.5' : 'gap-1.5 px-gutter-sm py-0.5'
      }`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${SLOT_BG_CLASS[slot]}`} aria-hidden="true" />
      <span>{formatSubjectNumber(position)}</span>
    </span>
  );
}

interface DueChipProps {
  count: number;
  onClick?: () => void;
  className?: string;
}

export function DueChip({ count, className = '' }: DueChipProps) {
  if (count <= 0) {
    return (
      <span
        className={`inline-flex items-center gap-gutter-xs rounded-full bg-surface-container-high text-on-surface-variant px-gutter-sm py-gutter-xs font-mono text-mono-sm whitespace-nowrap ${className}`}
      >
        <span>All caught up</span>
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-gutter-xs rounded-full bg-secondary-container text-on-secondary-container px-gutter-sm py-gutter-xs font-mono text-mono-sm whitespace-nowrap ${className}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-secondary shrink-0" aria-hidden="true" />
      <span className="tabular-nums">{count} due</span>
    </span>
  );
}

interface StatusChipProps {
  status: 'Ready' | 'Running' | 'Paused' | 'Logged';
}

export function StatusChip({ status }: StatusChipProps) {
  const dotClass =
    status === 'Running'
      ? 'bg-secondary'
      : status === 'Logged'
        ? 'bg-tertiary'
        : status === 'Paused'
          ? 'bg-on-surface-variant'
          : 'bg-outline-variant';

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-low px-gutter-sm py-0.5 font-mono text-mono-sm text-on-surface-variant">
      <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}
