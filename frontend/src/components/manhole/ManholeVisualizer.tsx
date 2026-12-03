import React from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Lock,
  Unlock,
  Radio,
  Wind,
  Waves,
  Zap,
} from 'lucide-react';
import { useSewer } from '../../context/SewerContext';
import { calculateWaterLevelPct } from '../../utils/waterLevel';

export const ManholeVisualizer: React.FC = () => {
  const {
    gas,
    water,
    hardware,
    hazard,
    dataMode,
    workerMovement,
    entryAuth,
    fan,
    systemStatus,
    activeSimulations,
    backendState,
  } = useSewer();

  const shaftTotalDepth = 200;
  const distCm = water.distanceCm;
  const waterHeightPct =
    distCm !== null
      ? Math.min(95, Math.max(12, ((shaftTotalDepth - distCm) / shaftTotalDepth) * 100))
      : 15;
  const workerYPercent = Math.min(62, Math.max(18, 68 - waterHeightPct * 0.35));

  const w1Pct = calculateWaterLevelPct(water.water1Cm, water.water1Online);
  const w2Pct = calculateWaterLevelPct(water.water2Cm, water.water2Online);

  const isEmergency = systemStatus === 'CRITICAL' || systemStatus === 'EVACUATE';
  const isWarning = systemStatus === 'WARNING';

  const gasHazeOpacity = activeSimulations.gasDanger
    ? 0.75
    : dataMode === 'SIMULATOR'
    ? Math.min(0.6, ((gas.co ?? 0) / 120) * 0.5)
    : Math.min(0.65, ((gas.coRaw ?? 0) / 4095) * 0.5 + ((gas.methaneRaw ?? 0) / 4095) * 0.3);

  return (
    <div className="bg-white rounded-2xl border border-bomb-beige/80 p-5 sm:p-6 shadow-sm overflow-hidden technical-grid">
      {/* Top Meta Header Row (Non-overlapping flex layout) */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <span className="text-[11px] font-mono tracking-wider text-deep-graphite/55 uppercase">
          SYS-LOC: MH-NORTH-04 // {hardware.deviceId}
        </span>

        <div className="flex items-center gap-2">
          <span className="flex h-2.5 w-2.5 relative">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                !backendState.deviceOnline && dataMode !== 'SIMULATOR'
                  ? 'bg-slate-400'
                  : isEmergency
                  ? 'bg-emergency-red'
                  : isWarning
                  ? 'bg-amber-500'
                  : 'bg-safe-green'
              }`}
            />
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                !backendState.deviceOnline && dataMode !== 'SIMULATOR'
                  ? 'bg-slate-500'
                  : isEmergency
                  ? 'bg-emergency-red'
                  : isWarning
                  ? 'bg-amber-500'
                  : 'bg-safe-green'
              }`}
            />
          </span>
          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-deep-graphite/75">
            {dataMode === 'SIMULATOR'
              ? 'Simulator Active'
              : backendState.deviceOnline
              ? 'Hardware Live'
              : 'Device Offline'}
          </span>
        </div>
      </div>

      {/* Section Title */}
      <div className="mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-lg sm:text-xl font-bold editorial-header text-deep-graphite">
            Shaft Cross-Section &amp; Worker Movement Monitor
          </h3>
          <span className="text-xs px-2 py-0.5 rounded bg-cobalt/10 text-cobalt font-mono font-semibold">
            Dual JSN-SR04T + MPU6050
          </span>
        </div>
        <p className="text-xs font-mono text-deep-graphite/60 mt-0.5">
          ESP32 multi-sensor node with independent local safety relay, buzzer &amp; ultrasonic water mapping
        </p>
      </div>

      {/* Interactive Cross-Section Viewport */}
      <div className="relative w-full h-[420px] bg-gradient-to-b from-[#EAE1CF] via-[#D8C7A7] to-[#252A35]/90 rounded-xl border border-muted-sand/50 overflow-hidden flex flex-col justify-between">
        <div className="absolute inset-0 bg-grid-pattern opacity-40 pointer-events-none" />

        <div
          className={`absolute inset-0 transition-opacity duration-1000 pointer-events-none ${
            activeSimulations.gasDanger || hardware.gasDanger
              ? 'bg-gradient-to-t from-red-600/50 via-amber-600/40 to-transparent'
              : 'bg-gradient-to-t from-amber-700/20 via-yellow-600/10 to-transparent'
          }`}
          style={{ opacity: gasHazeOpacity }}
        />

        {/* Manhole Collar Bar */}
        <div className="relative z-10 w-full bg-deep-graphite/95 text-warm-ivory border-b-2 border-cobalt px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative flex items-center justify-center w-9 h-9 shrink-0">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-white ${
                  isEmergency
                    ? 'bg-emergency-red'
                    : entryAuth.status === 'AUTHORIZED'
                    ? 'bg-safe-green'
                    : 'bg-cobalt'
                }`}
              >
                <Radio className="w-4 h-4" />
              </div>
            </div>

            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-wider text-bomb-beige truncate">
                Manhole Collar Rim (Surface 0.0m)
              </div>
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                {entryAuth.coverSolenoidLocked ? (
                  <span className="text-red-300 flex items-center gap-1">
                    <Lock className="w-3 h-3 shrink-0" /> SEALED / CAUTION
                  </span>
                ) : (
                  <span className="text-emerald-300 flex items-center gap-1">
                    <Unlock className="w-3 h-3 shrink-0" /> CLEAR FOR ENTRY
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-deep-graphite-dark/90 px-3 py-1.5 rounded-lg border border-bomb-beige/20 text-xs font-mono shrink-0">
            <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <div>
              <div className="text-[10px] text-warm-ivory/60">JSN-SR04T SONAR</div>
              <div className="font-bold text-warm-ivory">
                {distCm !== null ? `${distCm.toFixed(1)} cm` : 'SENSOR OFFLINE'}
              </div>
            </div>
          </div>
        </div>

        {/* Shaft Interior */}
        <div className="relative flex-1 w-full flex min-h-0">
          {/* Depth Ruler */}
          <div className="w-14 sm:w-16 border-r border-deep-graphite/20 bg-black/10 flex flex-col justify-between py-2 px-1.5 text-[10px] font-mono text-deep-graphite/75 select-none z-10 shrink-0">
            <span>0.0m</span>
            <span>-0.5m</span>
            <span>-1.0m</span>
            <span>-1.5m</span>
            <span className="font-bold text-deep-graphite">-2.0m</span>
          </div>

          {/* Shaft Interior Canvas */}
          <div className="relative flex-1 h-full overflow-hidden">
            {/* Top-left Gas Pill & Top-right Fan Pill (Never collide with worker card) */}
            <div className="absolute top-2.5 left-2.5 right-2.5 flex flex-wrap items-start justify-between gap-2 z-20 pointer-events-none">
              <div className="bg-white/95 backdrop-blur border border-bomb-beige px-2.5 py-1.5 rounded-lg text-[11px] font-mono shadow-sm">
                <div className="text-[9px] text-deep-graphite/60 uppercase font-semibold">
                  {dataMode === 'SIMULATOR' ? 'Simulated Gas' : 'MQ-7 & MQ-4 Raw ADC'}
                </div>
                <div className="font-bold flex items-center gap-1.5 text-deep-graphite">
                  {dataMode === 'SIMULATOR' ? (
                    <>
                      <span>CO: {gas.co ?? '--'} ppm</span>
                      <span className="text-deep-graphite/30">|</span>
                      <span>CH4: {gas.methaneLelPct ?? '--'}%</span>
                    </>
                  ) : (
                    <>
                      <span className={hardware.gasDanger ? 'text-emergency-red' : ''}>
                        CO: {gas.coRaw ?? '--'}
                      </span>
                      <span className="text-deep-graphite/30">|</span>
                      <span className={hardware.gasDanger ? 'text-emergency-red' : ''}>
                        CH4: {gas.methaneRaw ?? '--'}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 bg-cobalt/90 text-white px-2.5 py-1.5 rounded-lg text-[11px] font-mono shadow-md">
                <Wind className={`w-3.5 h-3.5 ${fan.exhaustActive ? 'animate-spin' : ''}`} />
                <span className="font-bold">12V Fan: {fan.exhaustActive ? 'ON' : 'OFF'}</span>
              </div>
            </div>

            {/* Worker Node Marker */}
            <div
              className="absolute left-1/2 -translate-x-1/2 transition-all duration-700 z-20 w-max max-w-[90%]"
              style={{ top: `${workerYPercent}%` }}
            >
              <div
                className={`p-2.5 rounded-xl border-2 transition-all shadow-lg ${
                  workerMovement.fallDetected
                    ? 'rotate-6 bg-emergency-red text-white border-white'
                    : workerMovement.mpuOnline
                    ? 'bg-cobalt text-white border-warm-ivory'
                    : 'bg-slate-600 text-white border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      workerMovement.fallDetected
                        ? 'bg-white animate-ping'
                        : workerMovement.mpuOnline
                        ? 'bg-emerald-300'
                        : 'bg-slate-300'
                    }`}
                  />
                  <span className="text-xs font-mono font-bold truncate">
                    {hardware.workerPresent && hardware.workerUid && hardware.workerUid !== 'NONE'
                      ? `UID: ${hardware.workerUid}`
                      : entryAuth.authorizedWorker?.name || 'No Worker Tagged'}
                  </span>
                </div>
                <div className="text-[10px] font-mono text-white/85 flex items-center justify-between gap-3 mt-1">
                  <span>Posture: {workerMovement.mpuOnline ? workerMovement.posture : 'OFFLINE'}</span>
                  <span>IMU: {workerMovement.mpuOnline ? 'ONLINE' : 'OFFLINE'}</span>
                </div>
              </div>
            </div>

            {/* Water Level Layer */}
            <div
              className="absolute left-0 right-0 bottom-0 bg-blue-900/80 backdrop-blur-sm border-t-2 border-cyan-400 transition-all duration-700 z-10"
              style={{ height: `${waterHeightPct}%` }}
            >
              <div className="p-2.5 sm:p-3 text-cyan-100 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                <div className="flex items-center gap-1.5">
                  <Waves className="w-4 h-4 text-cyan-300 shrink-0" />
                  <span className="font-bold">
                    W1:{' '}
                    {water.water1Online && water.water1Cm !== null
                      ? `${water.water1Cm.toFixed(1)}cm (${w1Pct ?? '--'}%)`
                      : 'OFFLINE'}
                    {' | '}
                    W2:{' '}
                    {water.water2Online && water.water2Cm !== null
                      ? `${water.water2Cm.toFixed(1)}cm (${w2Pct ?? '--'}%)`
                      : 'OFFLINE'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Status Strip */}
        <div className="relative z-10 bg-deep-graphite px-4 py-2 border-t border-bomb-beige/20 text-warm-ivory flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          <div className="flex items-center gap-2">
            <span className="text-muted-sand">NODE:</span>
            <span className="text-white font-semibold">{hardware.deviceId}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-muted-sand">SAFETY:</span>
            {isEmergency ? (
              <span className="text-red-300 font-bold flex items-center gap-1 animate-pulse">
                <ShieldAlert className="w-3.5 h-3.5" /> DANGER - EVACUATE NOW
              </span>
            ) : (
              <span className="text-emerald-300 font-bold flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> {hardware.safetyStatus || hazard.overall_status}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
