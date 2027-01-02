import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLElement> {
  variant?: 'elevated' | 'low' | 'action' | 'interactive';
  as?: 'div' | 'section' | 'article';
}

export function Card({
  variant = 'elevated',
  as = 'div',
  className = '',
  children,
  ...props
}: CardProps) {
  const Tag = as;
  const styles: Record<string, string> = {
    elevated:
      'rounded-lg bg-surface-container-lowest border border-outline-variant',
    low:
      'rounded-lg bg-surface-container-low border border-outline-variant',
    action:
      'rounded-lg bg-surface-container-low border border-outline-variant hover:border-primary transition-colors duration-state-change',
    interactive:
      'rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-primary transition-colors duration-state-change cursor-pointer',
  };

  return (
    <Tag className={`${styles[variant]} ${className}`} {...props}>
      {children}
    </Tag>
  );
}
