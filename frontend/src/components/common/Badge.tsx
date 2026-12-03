import React from 'react';

export type BadgeVariant = 'cobalt' | 'safe' | 'danger' | 'critical' | 'warning' | 'offline' | 'sand' | 'graphite';

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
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
  const variantStyles: Record<BadgeVariant, string> = {
    cobalt: 'bg-cobalt/10 text-cobalt border-cobalt/30',
    safe: 'bg-safe-green/15 text-safe-green border-safe-green/40',
    warning: 'bg-amber-500/15 text-amber-800 border-amber-500/40',
    danger: 'bg-emergency-red/15 text-emergency-red-dark border-emergency-red/40',
    critical: 'bg-red-700 text-white border-red-800 animate-pulse',
    offline: 'bg-slate-100 text-slate-600 border-slate-300',
    sand: 'bg-muted-sand/20 text-deep-graphite border-muted-sand/50',
    graphite: 'bg-deep-graphite text-warm-ivory border-deep-graphite',
  };

  const dotColors: Record<BadgeVariant, string> = {
    cobalt: 'bg-cobalt',
    safe: 'bg-safe-green',
    warning: 'bg-amber-500',
    danger: 'bg-emergency-red',
    critical: 'bg-white animate-ping',
    offline: 'bg-slate-400',
    sand: 'bg-muted-sand',
    graphite: 'bg-warm-ivory',
  };

  const sizeStyles = {
    sm: 'text-[10px] px-2 py-0.5 tracking-wider font-semibold',
    md: 'text-xs px-2.5 py-1 tracking-wide font-semibold',
    lg: 'text-sm px-3.5 py-1.5 font-bold',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border uppercase font-mono whitespace-nowrap transition-all duration-200 ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColors[variant]}`} />}
      {children}
    </span>
  );
};
