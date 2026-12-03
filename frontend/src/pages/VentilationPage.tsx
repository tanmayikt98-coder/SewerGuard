import React from 'react';
import {
  Fan,
  Wind,
  Power,
  CheckCircle,
  Info,
} from 'lucide-react';
import { useSewer } from '../context/SewerContext';
import { Badge } from '../components/common/Badge';

export const VentilationPage: React.FC = () => {
  const { fan, toggleFanSpeed, toggleFanMode, settings } = useSewer();

  // Calculate volume exchange turnover time (for a 12m³ sewer chamber)
  const chamberVolumeM3 = 12;
  const chamberVolumeCuFt = chamberVolumeM3 * 35.3147; // ~423.7 cu ft
  const turnoverMinutes = fan.airflowCfm > 0 ? (chamberVolumeCuFt / fan.airflowCfm).toFixed(1) : '∞';

  const speeds: { speed: 0 | 1 | 2 | 3; label: string; cfm: number; rpm: number; power: number }[] = [
    { speed: 0, label: 'OFF / IDLE', cfm: 0, rpm: 0, power: 0 },
    { speed: 1, label: 'LOW (SPEED 1)', cfm: 420, rpm: 1250, power: 145 },
    { speed: 2, label: 'MEDIUM (SPEED 2)', cfm: 850, rpm: 2400, power: 290 },
    { speed: 3, label: 'TURBO BOOST (PURGE)', cfm: 1200, rpm: 3500, power: 480 },
  ];

  return (
    <div className="space-y-6">
      {/* 1. TOP VENTILATION CONTROL HERO */}
      <div className="bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="p-4 rounded-2xl bg-cobalt text-white shadow-lg">
              <Fan className={`w-8 h-8 ${fan.speed > 0 ? 'animate-spin' : ''}`} />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="text-xs font-mono uppercase tracking-widest text-deep-graphite/60">
                  POSITIVE PRESSURE DUCT BLOWER // API SYNC: {fan.backendSync ? 'POST /api/devices/fan' : 'LOCAL'}
                </span>
                <Badge variant={fan.mode === 'AUTO' ? 'cobalt' : 'sand'} size="sm">
                  {fan.mode} PURGE
                </Badge>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded border font-semibold ${
                  fan.isPhysical
                    ? 'bg-safe-green/15 text-safe-green border-safe-green/30'
                    : 'bg-amber-500/15 text-amber-800 border-amber-500/30'
                }`}>
                  {fan.isPhysical ? 'PHYSICAL ESP32 RELAY (GPIO 27)' : 'OFFLINE / SOFTWARE'}
                </span>
              </div>

              <h2 className="text-2xl lg:text-3xl font-extrabold editorial-header text-deep-graphite">
                Ventilation & Atmospheric Purge Management
              </h2>

              <p className="text-xs font-mono text-deep-graphite/60 mt-1 max-w-xl">
                Continuous forced-air induction designed to dilute flammable methane pockets and scrub toxic CO build-up.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={toggleFanMode}
              className="px-4 py-2.5 rounded-xl border border-bomb-beige bg-warm-ivory hover:bg-bomb-beige/40 text-deep-graphite font-mono text-xs font-bold transition-all"
            >
              Mode: {fan.mode === 'AUTO' ? 'Switch to MANUAL' : 'Switch to AUTO PURGE'}
            </button>

            <button
              onClick={() => toggleFanSpeed(fan.speed === 0 ? 2 : 0)}
              className={`px-4 py-2.5 rounded-xl font-mono text-xs font-bold flex items-center gap-2 transition-all ${
                fan.speed > 0
                  ? 'bg-emergency-red text-white hover:bg-emergency-red-dark'
                  : 'bg-safe-green text-white hover:bg-safe-green-light'
              }`}
            >
              <Power className="w-4 h-4" />
              <span>{fan.speed > 0 ? 'Halt Blower' : 'Engage Blower'}</span>
            </button>
          </div>
        </div>

        {/* HARDWARE vs SOFTWARE ACTUATION DISCLAIMER */}
        <div className="mt-4 pt-3 border-t border-bomb-beige/50 bg-warm-ivory/60 p-3 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs font-mono">
          <div className="flex items-center gap-2 text-deep-graphite/80">
            <Info className="w-4 h-4 text-cobalt shrink-0" />
            <span>
              <strong className="text-deep-graphite">Hardware State Separation:</strong> {fan.hardwareNote}
            </span>
          </div>
          <div className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-800 border border-amber-500/30 font-semibold shrink-0">
            PHYSICAL RELAY VERIFICATION REQUIRED
          </div>
        </div>
      </div>

      {/* 2. FOUR SPEED SELECTOR BUTTONS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {speeds.map((item) => {
          const isSelected = fan.speed === item.speed;
          return (
            <button
              key={item.speed}
              onClick={() => toggleFanSpeed(item.speed)}
              className={`p-5 rounded-2xl border text-left transition-all duration-200 flex flex-col justify-between ${
                isSelected
                  ? 'bg-cobalt text-white border-cobalt shadow-lg scale-[1.02]'
                  : 'bg-white hover:bg-warm-ivory text-deep-graphite border-bomb-beige/80'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className={`text-[10px] font-mono uppercase tracking-wider font-bold ${isSelected ? 'text-bomb-beige' : 'text-deep-graphite/50'}`}>
                    Speed Preset
                  </span>
                  {isSelected && <Badge variant="sand" size="sm">ACTIVE</Badge>}
                </div>
                <h4 className="text-base font-bold font-mono">{item.label}</h4>
              </div>

              <div className="mt-4 pt-3 border-t border-current/20 space-y-1 font-mono text-xs">
                <div className="flex justify-between">
                  <span className="opacity-70">Displacement:</span>
                  <span className="font-bold">{item.cfm} CFM</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-70">Impeller Speed:</span>
                  <span>{item.rpm} RPM</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-70">Draw:</span>
                  <span>{item.power} Watts</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* 3. AIRFLOW CFM & ATMOSPHERIC TURNOVER EFFICIENCY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4 border-b border-bomb-beige/40 pb-3">
            <div className="flex items-center gap-2">
              <Wind className="w-5 h-5 text-cobalt" />
              <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite">
                Chamber Turnover & Dilution Thermodynamics
              </h3>
            </div>
            <span className="text-xs font-mono text-deep-graphite/50">Volume: 12 m³ (423 cu ft)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 font-mono text-xs">
            <div className="bg-warm-ivory p-4 rounded-xl border border-bomb-beige/60">
              <span className="text-[10px] uppercase text-deep-graphite/60">Full Air Turnover Time</span>
              <div className="text-3xl font-extrabold text-cobalt mt-1">
                {turnoverMinutes} min
              </div>
              <p className="text-[11px] text-deep-graphite/60 mt-1">
                Time required to displace 100% of underground shaft atmosphere.
              </p>
            </div>

            <div className="bg-warm-ivory p-4 rounded-xl border border-bomb-beige/60">
              <span className="text-[10px] uppercase text-deep-graphite/60">Current Airflow Velocity</span>
              <div className="text-3xl font-extrabold text-deep-graphite mt-1">
                {fan.airflowCfm} CFM
              </div>
              <p className="text-[11px] text-deep-graphite/60 mt-1">
                Through 200mm anti-static flexible ducting.
              </p>
            </div>
          </div>

          {/* Auto purge threshold notice */}
          <div className="mt-4 p-4 rounded-xl bg-cobalt/5 border border-cobalt/20 text-xs font-mono text-deep-graphite flex items-start gap-3">
            <CheckCircle className="w-5 h-5 text-cobalt mt-0.5" />
            <div>
              <span className="font-bold text-cobalt">Automatic Purge Interlock: ENABLED</span>
              <p className="text-deep-graphite/70 text-[11px] mt-0.5">
                If CO exceeds {settings.coWarnThreshold} ppm or Methane exceeds {settings.methaneWarnThreshold}% LEL, the control logic automatically overrides manual settings and commands Boost Speed 3 until readings normalize.
              </p>
            </div>
          </div>
        </div>

        {/* Blower Health & Electrical Draw */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm space-y-4">
          <h4 className="text-xs font-mono uppercase font-bold tracking-wider text-deep-graphite border-b border-bomb-beige/40 pb-2">
            12V DC Relay &amp; Fan Hardware Specification
          </h4>

          <div className="space-y-3 font-mono text-xs">
            <div className="flex justify-between items-center bg-warm-ivory p-3 rounded-xl border border-bomb-beige/50">
              <span className="text-deep-graphite/70">Supply Architecture:</span>
              <span className="font-bold text-deep-graphite">12V DC 2A Adapter + LM2596</span>
            </div>

            <div className="flex justify-between items-center bg-warm-ivory p-3 rounded-xl border border-bomb-beige/50">
              <span className="text-deep-graphite/70">Relay Control Pin:</span>
              <span className="font-bold text-cobalt">ESP32 GPIO 27 (Active-LOW)</span>
            </div>

            <div className="flex justify-between items-center bg-warm-ivory p-3 rounded-xl border border-bomb-beige/50">
              <span className="text-deep-graphite/70">Physical Relay State:</span>
              <span className={`font-bold ${fan.exhaustActive ? 'text-safe-green' : 'text-deep-graphite/70'}`}>
                {fan.exhaustActive ? 'ENERGIZED (FAN ON)' : 'DE-ENERGIZED (FAN OFF)'}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-900">
              <strong>SAFETY NOTICE:</strong> The prototype 12V DC fan and relay module are NOT ATEX/IECEx explosion-proof certified for potentially explosive methane atmospheres.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
