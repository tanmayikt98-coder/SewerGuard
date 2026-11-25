import React from 'react';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'cobalt' | 'safe' | 'danger' | 'warning' | 'sand' | 'graphite';
  size?: 'sm' | 'md' | 'lg';
  dot?: boolean;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'cobalt',
  size = 'md',
  dot = false,
  className = '',
}) => {
  const variantStyles = {
    cobalt: 'bg-cobalt/10 text-cobalt border-cobalt/30',
    safe: 'bg-safe-green/15 text-safe-green border-safe-green/40',
    danger: 'bg-emergency-red/15 text-emergency-red border-emergency-red/40 animate-pulse',
    warning: 'bg-amber-500/15 text-amber-700 border-amber-500/40',
    sand: 'bg-muted-sand/20 text-deep-graphite border-muted-sand/50',
    graphite: 'bg-deep-graphite text-warm-ivory border-deep-graphite',
  };

  const dotColors = {
    cobalt: 'bg-cobalt',
    safe: 'bg-safe-green',
    danger: 'bg-emergency-red animate-ping',
    warning: 'bg-amber-500',
    sand: 'bg-muted-sand',
    graphite: 'bg-warm-ivory',
  };

  const sizeStyles = {
    sm: 'text-[11px] px-2 py-0.5 tracking-wider',
    md: 'text-xs px-2.5 py-1 tracking-wide font-medium',
    lg: 'text-sm px-3.5 py-1.5 font-semibold',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border uppercase font-mono transition-all duration-200 ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${dotColors[variant]}`} />}
      {children}
    </span>
  );
};
