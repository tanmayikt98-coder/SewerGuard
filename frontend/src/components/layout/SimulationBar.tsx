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
  } = useSewer();

  return (
    <div className="bg-deep-graphite text-warm-ivory border-y border-bomb-beige/30 px-4 py-2.5 shadow-inner">
      <div className="max-w-7xl mx-auto space-y-2.5">
        {/* ROW 1: Prominent DEMO DATA Safety Disclaimer */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px] font-mono">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <strong className="text-amber-300 uppercase tracking-wider font-bold">DEMO DATA BENCH:</strong>{' '}
              Simulated demonstration readings must NEVER be treated as actual hardware measurements or used as evidence of safe confined-space entry.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 border border-amber-400/30 font-semibold">
              HAZARD: {hazard.overall_status}
            </span>
            <span className={`text-[10px] uppercase font-mono px-2 py-0.5 rounded font-semibold ${
              simulatorRunning
                ? 'bg-safe-green/20 text-safe-green border border-safe-green/40 animate-pulse'
                : 'bg-white/10 text-warm-ivory/60 border border-white/10'
            }`}>
              SIM ENGINE: {simulatorRunning ? `RUNNING (${simulatorScenario.toUpperCase()})` : 'IDLE'}
            </span>
          </div>
        </div>

        {/* ROW 2: Simulator Master Controls & Scenario Generators */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Simulator Engine Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cobalt text-white text-xs font-mono uppercase font-bold tracking-wider shadow-sm">
              <Sparkles className="w-3.5 h-3.5 text-bomb-beige" />
              <span>Simulator</span>
            </div>

            {/* Start / Stop Toggle */}
            {simulatorRunning ? (
              <button
                onClick={() => stopSimulator()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold bg-emergency-red hover:bg-emergency-red/80 text-white border border-emergency-red shadow-sm transition-all active:scale-95"
                title="Halt automated background demonstration generation"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Stop Sim</span>
              </button>
            ) : (
              <button
                onClick={() => startSimulator('normal')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold bg-safe-green hover:bg-safe-green/80 text-white border border-safe-green shadow-sm transition-all active:scale-95"
                title="Start continuous demonstration data ticker"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Start Sim</span>
              </button>
            )}

            {/* Scenario Reading Generators */}
            <div className="flex items-center gap-1 bg-deep-graphite-light p-1 rounded-lg border border-bomb-beige/20 text-xs font-mono">
              <span className="text-[10px] text-warm-ivory/60 px-1.5 uppercase font-semibold">Generate:</span>
              <button
                onClick={() => generateDemoReading('normal')}
                className="px-2.5 py-1 rounded text-xs font-semibold bg-safe-green/20 hover:bg-safe-green/30 text-safe-green border border-safe-green/40 transition-all active:scale-95"
                title="Generate DEMO reading with SAFE gas and water parameters"
              >
                Normal Demo
              </button>
              <button
                onClick={() => generateDemoReading('warning')}
                className="px-2.5 py-1 rounded text-xs font-semibold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 transition-all active:scale-95"
                title="Generate DEMO reading with CAUTION/WARNING thresholds (CO 65ppm, H2S 7.5ppm)"
              >
                Warning Demo
              </button>
              <button
                onClick={() => generateDemoReading('emergency')}
                className="px-2.5 py-1 rounded text-xs font-semibold bg-emergency-red/20 hover:bg-emergency-red/30 text-emergency-red border border-emergency-red/40 transition-all active:scale-95"
                title="Generate DEMO reading with CRITICAL DANGER thresholds (CO 160ppm, H2S 22ppm)"
              >
                Emergency Demo
              </button>
            </div>
          </div>

          {/* Quick Fault Injections & Hardware Demo Actions */}
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Gas Danger Simulation */}
            <button
              onClick={toggleGasDanger}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium transition-all duration-200 border ${
                activeSimulations.gasDanger
                  ? 'bg-emergency-red text-white border-emergency-red shadow-lg shadow-emergency-red/30 animate-pulse'
                  : 'bg-deep-graphite-light hover:bg-white/10 text-warm-ivory border-bomb-beige/20'
              }`}
              title="Spikes MQ-7 CO and Methane above emergency levels"
            >
              <Flame className="w-3.5 h-3.5 text-amber-400" />
              <span>Gas Spike</span>
            </button>

            {/* Water Rise Simulation */}
            <button
              onClick={toggleWaterRise}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium transition-all duration-200 border ${
                activeSimulations.waterRise
                  ? 'bg-emergency-red text-white border-emergency-red shadow-lg shadow-emergency-red/30 animate-pulse'
                  : 'bg-deep-graphite-light hover:bg-white/10 text-warm-ivory border-bomb-beige/20'
              }`}
              title="Drops ultrasonic clearance below 50cm simulating rapid flood surge"
            >
              <Waves className="w-3.5 h-3.5 text-blue-300" />
              <span>Water Surge</span>
            </button>

            {/* Worker Immobility Simulation */}
            <button
              onClick={toggleWorkerImmobility}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium transition-all duration-200 border ${
                activeSimulations.immobility
                  ? 'bg-amber-600 text-white border-amber-500 shadow-lg shadow-amber-600/30 animate-pulse'
                  : 'bg-deep-graphite-light hover:bg-white/10 text-warm-ivory border-bomb-beige/20'
              }`}
              title="Simulates zero accelerometer motion; triggers worker immobility protocol"
            >
              <UserX className="w-3.5 h-3.5 text-amber-300" />
              <span>Immobility</span>
            </button>

            {/* RFID Scan Simulation */}
            <button
              onClick={() => triggerRfidScan()}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium bg-cobalt hover:bg-cobalt-light text-white border border-cobalt/60 shadow-sm active:scale-95 transition-all"
              title="Simulates scanning RC522 RFID badge at the manhole collar"
            >
              <CreditCard className="w-3.5 h-3.5 text-bomb-beige" />
              <span>Tap RFID</span>
            </button>

            {/* Emergency Alert Trigger */}
            <button
              onClick={() => triggerEmergencyAlert()}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium bg-emergency-red/80 hover:bg-emergency-red text-white border border-emergency-red/80 shadow-sm active:scale-95 transition-all"
              title="Broadcast immediate evacuation siren and alert dispatch"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-white" />
              <span>SOS Siren</span>
            </button>

            {/* Fan Activation Toggle */}
            <button
              onClick={() => toggleFanSpeed()}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium bg-deep-graphite-light hover:bg-white/10 text-warm-ivory border border-bomb-beige/20 transition-all"
              title="Cycle fan speed relay (0 -> 1 -> 2 -> 3)"
            >
              <Fan className={`w-3.5 h-3.5 text-safe-green ${fan.speed > 0 ? 'animate-spin' : ''}`} />
              <span>Fan: {fan.speed}</span>
            </button>

            {/* Reset All */}
            <button
              onClick={resetAllSimulations}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-mono text-warm-ivory/70 hover:text-white hover:bg-white/10 transition-colors"
              title="Restore all systems to normal baseline"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
