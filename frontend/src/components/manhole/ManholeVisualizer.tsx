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
  const distCm = water.distanceCm ?? 150;
  const waterHeightPct = Math.min(100, Math.max(10, ((shaftTotalDepth - distCm) / shaftTotalDepth) * 100));
  const workerYPercent = Math.min(68, 75 - waterHeightPct * 0.4);

  const isEmergency = systemStatus === 'CRITICAL' || systemStatus === 'EVACUATE';
  const isWarning = systemStatus === 'WARNING';

  const gasHazeOpacity = activeSimulations.gasDanger
    ? 0.75
    : dataMode === 'SIMULATOR'
    ? Math.min(0.6, ((gas.co ?? 0) / 120) * 0.5)
    : Math.min(0.65, ((gas.coRaw ?? 0) / 4095) * 0.5 + ((gas.methaneRaw ?? 0) / 4095) * 0.3);

  return (
    <div className="relative bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm overflow-hidden technical-grid">
      <div className="absolute top-3 left-3 text-[10px] font-mono tracking-widest text-deep-graphite/40">
        SYS-LOC: MH-NORTH-04 // {hardware.deviceId}
      </div>
      <div className="absolute top-3 right-3 flex items-center gap-2">
        <span className="flex h-2 w-2 relative">
          <span
            className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
              !backendState.deviceOnline && dataMode !== 'SIMULATOR'
                ? 'bg-gray-400'
                : isEmergency
                ? 'bg-emergency-red'
                : isWarning
                ? 'bg-amber-500'
                : 'bg-safe-green'
            }`}
          />
          <span
            className={`relative inline-flex rounded-full h-2 w-2 ${
              !backendState.deviceOnline && dataMode !== 'SIMULATOR'
                ? 'bg-gray-500'
                : isEmergency
                ? 'bg-emergency-red'
                : isWarning
                ? 'bg-amber-500'
                : 'bg-safe-green'
            }`}
          />
        </span>
        <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-deep-graphite/70">
          {dataMode === 'SIMULATOR' ? 'Simulator Active' : backendState.deviceOnline ? 'Hardware Live' : 'Device Offline'}
        </span>
      </div>

      <div className="mb-4 mt-2">
        <h3 className="text-xl font-bold editorial-header text-deep-graphite flex items-center gap-2">
          <span>Shaft Cross-Section & Dynamic Safety Field</span>
          <span className="text-xs px-2 py-0.5 rounded bg-cobalt/10 text-cobalt font-mono font-normal">
            Dual JSN-SR04T
          </span>
        </h3>
        <p className="text-xs font-mono text-deep-graphite/60">
          ESP32 multi-sensor node with independent local safety relay, buzzer & dual ultrasonic water mapping
        </p>
      </div>

      <div className="relative w-full h-[440px] bg-gradient-to-b from-[#EAE1CF] via-[#D8C7A7] to-[#252A35]/90 rounded-xl border border-muted-sand/50 overflow-hidden flex flex-col justify-between">
        <div className="absolute inset-0 bg-grid-pattern opacity-40 pointer-events-none" />

        <div
          className={`absolute inset-0 transition-opacity duration-1000 pointer-events-none ${
            activeSimulations.gasDanger || hardware.gasDanger
              ? 'bg-gradient-to-t from-red-600/50 via-amber-600/40 to-transparent'
              : 'bg-gradient-to-t from-amber-700/20 via-yellow-600/10 to-transparent'
          }`}
          style={{ opacity: gasHazeOpacity }}
        />

        <div className="relative z-10 w-full bg-deep-graphite/90 backdrop-blur-sm text-warm-ivory border-b-2 border-cobalt px-4 py-2 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative flex items-center justify-center w-10 h-10">
              <span
                className={`absolute w-10 h-10 rounded-full border-2 animate-ping opacity-60 ${
                  isEmergency
                    ? 'border-emergency-red'
                    : entryAuth.status === 'AUTHORIZED'
                    ? 'border-safe-green'
                    : 'border-cobalt'
                }`}
              />
              <span
                className={`absolute w-7 h-7 rounded-full border border-dashed animate-spin-slow ${
                  isEmergency ? 'border-emergency-red' : 'border-cobalt-300'
                }`}
              />
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-white ${
                  isEmergency
                    ? 'bg-emergency-red'
                    : entryAuth.status === 'AUTHORIZED'
                    ? 'bg-safe-green'
                    : 'bg-cobalt'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
              </div>
            </div>

            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-bomb-beige">
                Manhole Collar Rim (Surface 0.0m)
              </div>
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span>Safety Status:</span>
                {entryAuth.coverSolenoidLocked ? (
                  <span className="text-emergency-red flex items-center gap-1">
                    <Lock className="w-3 h-3" /> SEALED / CAUTION
                  </span>
                ) : (
                  <span className="text-safe-green flex items-center gap-1">
                    <Unlock className="w-3 h-3" /> CLEAR FOR ENTRY
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-deep-graphite-dark/80 px-3 py-1.5 rounded-lg border border-bomb-beige/20 text-xs font-mono">
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <div>
              <div className="text-[10px] text-warm-ivory/60">JSN-SR04T SONAR</div>
              <div className="font-bold text-warm-ivory">
                {water.distanceCm !== null ? `${water.distanceCm} cm Clearance` : 'OFFLINE'}
              </div>
            </div>
          </div>
        </div>

        <div className="relative flex-1 w-full flex">
          <div className="w-16 border-r border-deep-graphite/20 bg-black/10 flex flex-col justify-between py-2 px-1 text-[10px] font-mono text-deep-graphite/70 select-none z-10">
            <span className="flex items-center gap-1"><span className="w-2 h-[1px] bg-deep-graphite" /> 0.0m</span>
            <span className="flex items-center gap-1"><span className="w-2 h-[1px] bg-deep-graphite" /> -0.5m</span>
            <span className="flex items-center gap-1"><span className="w-2 h-[1px] bg-deep-graphite" /> -1.0m</span>
            <span className="flex items-center gap-1"><span className="w-2 h-[1px] bg-deep-graphite" /> -1.5m</span>
            <span className="flex items-center gap-1 font-bold text-deep-graphite"><span className="w-3 h-[2px] bg-deep-graphite" /> -2.0m</span>
          </div>

          <div className="relative flex-1 h-full overflow-hidden">
            <div className="absolute top-2 right-2 flex items-center gap-1.5 bg-cobalt/85 text-white px-2.5 py-1 rounded text-[11px] font-mono shadow-md z-20">
              <Wind className={`w-3.5 h-3.5 ${fan.exhaustActive ? 'animate-spin' : ''}`} />
              <span>12V Fan: {fan.exhaustActive ? 'ON' : 'OFF'}</span>
            </div>

            <div
              className="absolute left-1/2 -translate-x-1/2 transition-all duration-700 z-20"
              style={{ top: `${workerYPercent}%` }}
            >
              <div className="flex flex-col items-center">
                <div
                  className={`relative p-2 rounded-xl border-2 transition-all ${
                    workerMovement.fallDetected
                      ? 'rotate-90 bg-emergency-red/80 border-white text-white'
                      : workerMovement.mpuOnline
                      ? 'bg-cobalt text-white border-warm-ivory shadow-lg'
                      : 'bg-amber-600 text-white border-warm-ivory'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-amber-300 animate-ping-slow" />
                    <span className="text-xs font-mono font-bold tracking-tight">
                      {hardware.workerPresent && hardware.workerUid && hardware.workerUid !== 'NONE'
                        ? `UID: ${hardware.workerUid}`
                        : entryAuth.authorizedWorker?.name || 'No Worker Tagged'}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-warm-ivory/80 flex items-center justify-between gap-3 mt-1">
                    <span>Posture: {workerMovement.posture}</span>
                    <span>IMU: {workerMovement.mpuOnline ? 'ONLINE' : 'OFFLINE'}</span>
                  </div>
                </div>
                <div className="w-0.5 h-32 bg-amber-400/70 border-dashed border-l border-amber-300 -mt-1 -z-10" />
              </div>
            </div>

            <div className="absolute left-4 top-1/3 bg-white/90 backdrop-blur border border-bomb-beige px-2.5 py-1.5 rounded-lg text-xs font-mono shadow-sm z-10">
              <div className="text-[10px] text-deep-graphite/60">
                {dataMode === 'SIMULATOR' ? 'SIMULATED GAS' : 'MQ-7 & MQ-4 RAW ADC'}
              </div>
              <div className="font-bold flex items-center gap-1.5">
                {dataMode === 'SIMULATOR' ? (
                  <>
                    <span>CO: {gas.co ?? '--'} ppm</span>
                    <span className="text-deep-graphite/40">|</span>
                    <span>CH4: {gas.methaneLelPct ?? '--'}% LEL</span>
                  </>
                ) : (
                  <>
                    <span className={hardware.gasDanger ? 'text-emergency-red' : 'text-deep-graphite'}>
                      CO Raw: {gas.coRaw ?? '--'}
                    </span>
                    <span className="text-deep-graphite/40">|</span>
                    <span className={hardware.gasDanger ? 'text-emergency-red' : 'text-deep-graphite'}>
                      CH4 Raw: {gas.methaneRaw ?? '--'}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div
              className="absolute left-0 right-0 bottom-0 bg-blue-900/80 backdrop-blur-sm border-t-2 border-cyan-400 transition-all duration-700 z-10"
              style={{ height: `${waterHeightPct}%` }}
            >
              <div className="p-3 text-cyan-100 flex items-center justify-between font-mono text-xs">
                <div className="flex items-center gap-1.5">
                  <Waves className="w-4 h-4 text-cyan-300 animate-pulse" />
                  <span className="font-bold uppercase tracking-wider">
                    W1: {water.water1Online && water.water1Cm !== null ? `${water.water1Cm.toFixed(1)}cm` : 'OFFLINE'} | W2: {water.water2Online && water.water2Cm !== null ? `${water.water2Cm.toFixed(1)}cm` : 'OFFLINE'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 bg-deep-graphite px-4 py-2 border-t border-bomb-beige/20 text-warm-ivory flex items-center justify-between text-xs font-mono">
          <div className="flex items-center gap-2">
            <span className="text-muted-sand">NODE:</span>
            <span className="text-white font-semibold">{hardware.deviceId}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-muted-sand">STATUS:</span>
            {isEmergency ? (
              <span className="text-emergency-red font-bold flex items-center gap-1 animate-pulse">
                <ShieldAlert className="w-3.5 h-3.5" /> DANGER - EVACUATE NOW
              </span>
            ) : (
              <span className="text-safe-green font-bold flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> {hardware.safetyStatus || hazard.overall_status}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
