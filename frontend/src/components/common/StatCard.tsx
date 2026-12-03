import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { Badge, type BadgeVariant } from './Badge';

export type CardSafetyStatus = 'safe' | 'warning' | 'danger' | 'critical' | 'offline' | 'cobalt' | 'neutral';

interface StatCardProps {
  label: string;
  value: string | number;
  unit?: string;
  icon: LucideIcon;
  subValue?: string;
  secondaryMetric?: string;
  calibrationStatus?: string;
  badgeText?: string;
  status?: CardSafetyStatus;
  sensorId?: string;
  dataSource?: 'HARDWARE_LIVE' | 'HARDWARE_OFFLINE' | 'BACKEND_LIVE' | 'SIMULATED' | 'AWAITING_ESP32_IMU' | string;
  className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  unit,
  icon: Icon,
  subValue,
  secondaryMetric,
  calibrationStatus,
  badgeText,
  status = 'neutral',
  sensorId,
  dataSource,
  className = '',
}) => {
  const statusBorder: Record<CardSafetyStatus, string> = {
    safe: 'border-l-4 border-l-safe-green',
    warning: 'border-l-4 border-l-amber-500 bg-amber-500/[0.02]',
    danger: 'border-l-4 border-l-emergency-red bg-emergency-red/[0.03]',
    critical: 'border-l-4 border-l-red-700 bg-red-700/[0.05]',
    offline: 'border-l-4 border-l-slate-400 bg-slate-50/70',
    cobalt: 'border-l-4 border-l-cobalt',
    neutral: 'border-l-4 border-l-muted-sand',
  };

  const badgeVariant: Record<CardSafetyStatus, BadgeVariant> = {
    safe: 'safe',
    warning: 'warning',
    danger: 'danger',
    critical: 'critical',
    offline: 'offline',
    cobalt: 'cobalt',
    neutral: 'sand',
  };

  const iconBg: Record<CardSafetyStatus, string> = {
    safe: 'bg-safe-green/12 text-safe-green',
    warning: 'bg-amber-500/15 text-amber-700',
    danger: 'bg-emergency-red/12 text-emergency-red',
    critical: 'bg-red-700 text-white',
    offline: 'bg-slate-200 text-slate-600',
    cobalt: 'bg-cobalt/10 text-cobalt',
    neutral: 'bg-muted-sand/20 text-deep-graphite',
  };

  const getSourceTag = () => {
    if (dataSource === 'HARDWARE_LIVE' || dataSource === 'BACKEND_LIVE') {
      return {
        label: 'LIVE HARDWARE',
        cls: 'bg-safe-green/12 text-safe-green border border-safe-green/30',
        dotCls: 'bg-safe-green',
      };
    }
    if (dataSource === 'HARDWARE_OFFLINE') {
      return {
        label: 'OFFLINE',
        cls: 'bg-slate-100 text-slate-600 border border-slate-300',
        dotCls: 'bg-slate-400',
      };
    }
    if (dataSource === 'AWAITING_ESP32_IMU') {
      return {
        label: 'ESP32 IMU',
        cls: 'bg-cobalt/10 text-cobalt border border-cobalt/20',
        dotCls: 'bg-cobalt',
      };
    }
    return {
      label: 'SIMULATOR DATA',
      cls: 'bg-amber-500/15 text-amber-800 border border-amber-500/30',
      dotCls: 'bg-amber-500',
    };
  };

  const srcTag = getSourceTag();

  return (
    <div
      className={`bg-white rounded-2xl border border-bomb-beige/70 p-5 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between gap-3 min-w-0 ${statusBorder[status]} ${className}`}
    >
      {/* Row 1: Sensor Name + GPIO & Source Tag (Non-overlapping flex flow) */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className={`p-2 rounded-xl shrink-0 ${iconBg[status]}`}>
            <Icon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-bold uppercase tracking-wider text-deep-graphite leading-snug break-words">
              {label}
            </h4>
            {sensorId && (
              <span className="inline-block text-[10px] font-mono text-deep-graphite/55 mt-0.5">
                {sensorId}
              </span>
            )}
          </div>
        </div>

        {dataSource && (
          <span
            className={`inline-flex items-center gap-1 text-[10px] font-mono tracking-wide px-2 py-0.5 rounded-md uppercase font-bold shrink-0 ${srcTag.cls}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${srcTag.dotCls}`} />
            {srcTag.label}
          </span>
        )}
      </div>

      {/* Row 2: Prominent Sensor Reading & Measurement Unit */}
      <div className="space-y-1">
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className="text-3xl font-extrabold font-mono tracking-tight text-deep-graphite">
            {value}
          </span>
          {unit && (
            <span className="text-xs font-bold font-mono uppercase text-deep-graphite/60">
              {unit}
            </span>
          )}
        </div>

        {secondaryMetric && (
          <div className="text-xs font-mono font-semibold text-deep-graphite/75">
            {secondaryMetric}
          </div>
        )}
      </div>

      {/* Row 3: Status & Calibration */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {badgeText && (
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-mono text-deep-graphite/60">Status:</span>
            <Badge
              variant={badgeVariant[status]}
              size="sm"
              dot={status === 'danger' || status === 'critical' || status === 'safe'}
            >
              {badgeText}
            </Badge>
          </div>
        )}

        {calibrationStatus && (
          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-warm-ivory border border-bomb-beige text-deep-graphite/75">
            {calibrationStatus}
          </span>
        )}
      </div>

      {/* Row 4: Short Explanatory Description */}
      {subValue && (
        <p className="text-[11px] text-deep-graphite/70 border-t border-bomb-beige/40 pt-2.5 font-mono leading-relaxed break-words">
          {subValue}
        </p>
      )}
    </div>
  );
};
