import React from 'react';
import {
  Flame,
  Waves,
  UserX,
  CreditCard,
  AlertTriangle,
  Fan,
  RotateCcw,
  Sparkles,
  Play,
  Square,
  Info,
  Cpu,
} from 'lucide-react';
import { useSewer } from '../../context/SewerContext';

export const SimulationBar: React.FC = () => {
  const {
    activeSimulations,
    toggleGasDanger,
    toggleWaterRise,
    toggleWorkerImmobility,
    triggerRfidScan,
    triggerEmergencyAlert,
    toggleFanSpeed,
    fan,
    resetAllSimulations,
    simulatorRunning,
    simulatorScenario,
    startSimulator,
    stopSimulator,
    generateDemoReading,
    hazard,
    dataMode,
    exitSimulatorMode,
    backendState,
  } = useSewer();

  return (
    <div className="bg-deep-graphite text-warm-ivory border-y border-bomb-beige/30 px-4 sm:px-6 py-2.5 shadow-inner">
      <div className="max-w-7xl mx-auto space-y-2.5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px] font-mono">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-amber-400 shrink-0" />
            {dataMode === 'SIMULATOR' ? (
              <span>
                <strong className="text-amber-300 uppercase tracking-wider font-bold">SIMULATOR DATA ACTIVE:</strong>{' '}
                Showing demonstration values only — separated from real ESP32 hardware data.
              </span>
            ) : (
              <span>
                <strong className="text-safe-green uppercase tracking-wider font-bold">
                  {backendState.deviceOnline ? 'LIVE HARDWARE MODE:' : 'HARDWARE STANDBY:'}
                </strong>{' '}
                Dashboard is displaying real ESP32 hardware telemetry (separate from demo simulator).
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {dataMode === 'SIMULATOR' && (
              <button
                onClick={exitSimulatorMode}
                className="flex items-center gap-1 text-[10px] uppercase font-mono px-2.5 py-0.5 rounded bg-cobalt hover:bg-cobalt-light text-white border border-cobalt-300/40 font-bold transition-all"
              >
                <Cpu className="w-3 h-3" />
                <span>Return to Live Hardware</span>
              </button>
            )}
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 border border-amber-400/30 font-semibold">
              HAZARD: {hazard.overall_status}
            </span>
            <span
              className={`text-[10px] uppercase font-mono px-2 py-0.5 rounded font-semibold ${
                simulatorRunning
                  ? 'bg-safe-green/20 text-safe-green border border-safe-green/40 animate-pulse'
                  : 'bg-white/10 text-warm-ivory/60 border border-white/10'
              }`}
            >
              SIM ENGINE: {simulatorRunning ? `RUNNING (${simulatorScenario.toUpperCase()})` : 'IDLE'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cobalt text-white text-xs font-mono uppercase font-bold tracking-wider shadow-sm">
              <Sparkles className="w-3.5 h-3.5 text-bomb-beige" />
              <span>Simulator</span>
            </div>

            {simulatorRunning ? (
              <button
                onClick={() => stopSimulator()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold bg-emergency-red hover:bg-emergency-red/80 text-white border border-emergency-red shadow-sm transition-all active:scale-95"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Stop Sim</span>
              </button>
            ) : (
              <button
                onClick={() => startSimulator('normal')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold bg-safe-green hover:bg-safe-green/80 text-white border border-safe-green shadow-sm transition-all active:scale-95"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Start Sim</span>
              </button>
            )}

            <div className="flex items-center gap-1 bg-deep-graphite-light p-1 rounded-lg border border-bomb-beige/20 text-xs font-mono">
              <span className="text-[10px] text-warm-ivory/60 px-1.5 uppercase font-semibold">Generate:</span>
              <button
                onClick={() => generateDemoReading('normal')}
                className="px-2.5 py-1 rounded text-xs font-semibold bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-400/40 transition-all active:scale-95"
              >
                Normal Demo
              </button>
              <button
                onClick={() => generateDemoReading('warning')}
                className="px-2.5 py-1 rounded text-xs font-semibold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 transition-all active:scale-95"
              >
                Warning Demo
              </button>
              <button
                onClick={() => generateDemoReading('emergency')}
                className="px-2.5 py-1 rounded text-xs font-semibold bg-emergency-red/20 hover:bg-emergency-red/30 text-emergency-red border border-emergency-red/40 transition-all active:scale-95"
              >
                Emergency Demo
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={toggleGasDanger}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium transition-all duration-200 border ${
                activeSimulations.gasDanger
                  ? 'bg-emergency-red text-white border-emergency-red shadow-lg shadow-emergency-red/30 animate-pulse'
                  : 'bg-deep-graphite-light hover:bg-white/10 text-warm-ivory border-bomb-beige/20'
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-amber-400" />
              <span>Gas Spike</span>
            </button>

            <button
              onClick={toggleWaterRise}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium transition-all duration-200 border ${
                activeSimulations.waterRise
                  ? 'bg-emergency-red text-white border-emergency-red shadow-lg shadow-emergency-red/30 animate-pulse'
                  : 'bg-deep-graphite-light hover:bg-white/10 text-warm-ivory border-bomb-beige/20'
              }`}
            >
              <Waves className="w-3.5 h-3.5 text-blue-300" />
              <span>Water Surge</span>
            </button>

            <button
              onClick={toggleWorkerImmobility}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium transition-all duration-200 border ${
                activeSimulations.immobility
                  ? 'bg-amber-600 text-white border-amber-500 shadow-lg shadow-amber-600/30 animate-pulse'
                  : 'bg-deep-graphite-light hover:bg-white/10 text-warm-ivory border-bomb-beige/20'
              }`}
            >
              <UserX className="w-3.5 h-3.5 text-amber-300" />
              <span>Immobility</span>
            </button>

            <button
              onClick={() => triggerRfidScan()}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium bg-cobalt hover:bg-cobalt-light text-white border border-cobalt/60 shadow-sm active:scale-95 transition-all"
            >
              <CreditCard className="w-3.5 h-3.5 text-bomb-beige" />
              <span>Tap RFID</span>
            </button>

            <button
              onClick={() => triggerEmergencyAlert()}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium bg-emergency-red/80 hover:bg-emergency-red text-white border border-emergency-red/80 shadow-sm active:scale-95 transition-all"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-white" />
              <span>SOS Siren</span>
            </button>

            <button
              onClick={() => toggleFanSpeed()}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium bg-deep-graphite-light hover:bg-white/10 text-warm-ivory border border-bomb-beige/20 transition-all"
            >
              <Fan className={`w-3.5 h-3.5 text-safe-green ${fan.speed > 0 ? 'animate-spin' : ''}`} />
              <span>Fan: {fan.speed}</span>
            </button>

            <button
              onClick={resetAllSimulations}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-mono text-warm-ivory/70 hover:text-white hover:bg-white/10 transition-colors"
              title="Exit simulator and return to live hardware view"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Live View</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
