import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { Badge } from './Badge';

interface StatCardProps {
  label: string;
  value: string | number;
  unit?: string;
  icon: LucideIcon;
  subValue?: string;
  badgeText?: string;
  status?: 'safe' | 'warning' | 'danger' | 'cobalt' | 'neutral';
  sensorId?: string;
  dataSource?: 'BACKEND_LIVE' | 'SIMULATED' | 'AWAITING_ESP32_IMU' | string;
  trend?: 'up' | 'down' | 'steady';
  className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  unit,
  icon: Icon,
  subValue,
  badgeText,
  status = 'neutral',
  sensorId,
  dataSource,
  className = '',
}) => {
  const statusBorder = {
    safe: 'border-l-4 border-l-safe-green',
    warning: 'border-l-4 border-l-amber-500',
    danger: 'border-l-4 border-l-emergency-red bg-emergency-red/[0.03]',
    cobalt: 'border-l-4 border-l-cobalt',
    neutral: 'border-l-4 border-l-muted-sand',
  };

  const badgeVariant = {
    safe: 'safe',
    warning: 'warning',
    danger: 'danger',
    cobalt: 'cobalt',
    neutral: 'sand',
  } as const;

  const iconBg = {
    safe: 'bg-safe-green/10 text-safe-green',
    warning: 'bg-amber-500/10 text-amber-600',
    danger: 'bg-emergency-red/10 text-emergency-red',
    cobalt: 'bg-cobalt/10 text-cobalt',
    neutral: 'bg-muted-sand/20 text-deep-graphite',
  };

  return (
    <div
      className={`relative bg-white rounded-xl border border-bomb-beige/60 p-5 shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden ${statusBorder[status]} ${className}`}
    >
      {/* Sensor watermark / ID & Data Source */}
      <div className="absolute top-2.5 right-3 flex items-center gap-1.5">
        {dataSource && (
          <span
            className={`text-[9px] font-mono tracking-wider px-1.5 py-0.5 rounded uppercase font-semibold ${
              dataSource === 'BACKEND_LIVE'
                ? 'bg-safe-green/15 text-safe-green border border-safe-green/30'
                : dataSource === 'AWAITING_ESP32_IMU'
                ? 'bg-cobalt/10 text-cobalt border border-cobalt/20'
                : 'bg-amber-500/15 text-amber-700 border border-amber-500/30'
            }`}
          >
            {dataSource === 'BACKEND_LIVE'
              ? 'LIVE BACKEND'
              : dataSource === 'AWAITING_ESP32_IMU'
              ? 'ESP32 IMU'
              : 'SIMULATED'}
          </span>
        )}
        {sensorId && (
          <span className="text-[10px] font-mono tracking-widest text-deep-graphite/40 uppercase">
            {sensorId}
          </span>
        )}
      </div>

      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2.5">
          <div className={`p-2 rounded-lg ${iconBg[status]}`}>
            <Icon className="w-5 h-5" />
          </div>
          <span className="text-xs uppercase tracking-wider font-semibold text-deep-graphite/70">
            {label}
          </span>
        </div>
        {badgeText && (
          <Badge variant={badgeVariant[status]} size="sm" dot={status === 'danger' || status === 'safe'}>
            {badgeText}
          </Badge>
        )}
      </div>

      <div className="flex items-baseline gap-1.5 mt-2">
        <span className="text-3xl font-bold font-mono tracking-tight text-deep-graphite">
          {value}
        </span>
        {unit && (
          <span className="text-sm font-medium font-mono text-deep-graphite/60">
            {unit}
          </span>
        )}
      </div>

      {subValue && (
        <p className="mt-2 text-xs text-deep-graphite/70 flex items-center justify-between border-t border-bomb-beige/40 pt-2 font-mono">
          <span>{subValue}</span>
          <span
            className={`inline-block w-2 h-2 rounded-full ${
              dataSource === 'BACKEND_LIVE' ? 'bg-safe-green' : 'bg-amber-500'
            } animate-ping-slow`}
          />
        </p>
      )}
    </div>
  );
};
