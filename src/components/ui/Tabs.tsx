import { Icon } from './Button';

export interface TabItem<T extends string> {
  id: T;
  label: string;
  icon?: string;
  count?: number;
}

interface TabsProps<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
}

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  className = '',
}: TabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex flex-wrap items-center gap-gutter-xs ${className}`}
    >
      {items.map((item) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={selected}
            onClick={() => onChange(item.id)}
            className={`inline-flex items-center gap-gutter-xs rounded-full px-gutter-md py-gutter-xs min-h-[36px] font-label text-label-lg transition-colors duration-state-change whitespace-nowrap ${
              selected
                ? 'bg-surface-variant text-primary'
                : 'text-on-surface-variant hover:bg-surface-container'
            }`}
          >
            {item.icon ? <Icon name={item.icon} size={18} /> : null}
            <span>{item.label}</span>
            {typeof item.count === 'number' ? (
              <span className="font-mono text-mono-sm tabular-nums opacity-75">
                {item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
