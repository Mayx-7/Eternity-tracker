import React from 'react';

interface IconProps {
  name: string;
  size?: number;
  className?: string;
}

export function Icon({ name, size = 18, className = '' }: IconProps) {
  return (
    <span
      className={`material-symbols-outlined shrink-0 select-none ${className}`}
      style={{ fontSize: `${size}px` }}
      aria-hidden="true"
    >
      {name}
    </span>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'icon' | 'danger';
type ButtonSize = 'sm' | 'md';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: string;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', loading = false, icon, className = '', children, disabled, ...props }, ref) => {
    const base =
      'inline-flex items-center justify-center gap-gutter-xs rounded-full font-label transition-colors duration-state-change ease-out disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap';

    const variants: Record<ButtonVariant, string> = {
      primary:
        'bg-primary text-on-primary hover:opacity-90 border border-transparent',
      secondary:
        'bg-surface-container-low text-on-surface border border-outline-variant hover:border-primary',
      ghost:
        'bg-transparent text-on-surface-variant hover:bg-surface-container hover:text-on-surface border border-transparent',
      icon:
        'tap-target bg-surface-container-low text-on-surface-variant border border-outline-variant hover:border-primary hover:text-on-surface',
      danger:
        'bg-error text-on-error hover:opacity-90 border border-transparent',
    };

    const sizes: Record<ButtonSize, string> =
      variant === 'icon'
        ? {
            sm: 'w-8 h-8 p-0',
            md: 'w-9 h-9 p-0',
          }
        : {
            sm: 'text-label-md px-gutter-md py-1.5 min-h-[34px]',
            md: 'text-label-lg px-gutter-lg py-2.5 min-h-[44px]',
          };

    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
        {...props}
      >
        {loading ? (
          <Icon name="progress_activity" size={16} className="animate-spin" />
        ) : icon ? (
          <Icon name={icon} size={variant === 'icon' ? 16 : 18} />
        ) : null}
        {children}
      </button>
    );
  }
);
Button.displayName = 'Button';
