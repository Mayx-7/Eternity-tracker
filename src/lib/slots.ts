export type SlotIndex = 1 | 2 | 3 | 4;

export const SLOT_BG_CLASS: Record<SlotIndex, string> = {
  1: 'bg-slot-1',
  2: 'bg-slot-2',
  3: 'bg-slot-3',
  4: 'bg-slot-4',
};

export const SLOT_COLOR_VAR: Record<SlotIndex, string> = {
  1: 'var(--color-slot-1)',
  2: 'var(--color-slot-2)',
  3: 'var(--color-slot-3)',
  4: 'var(--color-slot-4)',
};
