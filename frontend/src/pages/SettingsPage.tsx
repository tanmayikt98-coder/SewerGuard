import React, { useState } from 'react';
import {
  Cpu,
  Sliders,
  Save,
  RotateCcw,
  CheckCircle,
  Shield,
  Server,
  RefreshCw,
} from 'lucide-react';
import { useSewer } from '../context/SewerContext';
import { Badge } from '../components/common/Badge';

export const SettingsPage: React.FC = () => {
  const { settings, updateSettings, resetAllSimulations, backendState, hardware, syncWithBackend } = useSewer();

  const [formData, setFormData] = useState(settings);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(formData);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const handleResetDefaults = () => {
    const defaults = {
      coWarnThreshold: 35,
      coCritThreshold: 100,
      methaneWarnThreshold: 5000,
      methaneCritThreshold: 10000,
      waterCritDistanceCm: 50,
      immobilityAlertTimeoutSec: 25,
      autoFanOnGasDanger: true,
      audioAlarmsEnabled: true,
      alarmVolume: 80,
      mqttBrokerUrl: backendState.baseUrl,
      esp32Status: (backendState.deviceOnline ? 'CONNECTED' : 'DISCONNECTED') as 'CONNECTED' | 'DISCONNECTED',
      emergencyContact: '+1 (800) 555-SEWER',
    };
    setFormData(defaults);
    updateSettings(defaults);
    resetAllSimulations();
  };

  return (
    <div className="space-y-6">
      {/* 1. TOP SETTINGS BANNER */}
      <div className="bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-mono uppercase tracking-widest text-deep-graphite/60">
              FIRMWARE & CALIBRATION MATRIX // VERSION 2.4.1
            </span>
            <Badge variant="cobalt" size="sm">
              SUPERVISOR PRIVILEGE
            </Badge>
          </div>
          <h2 className="text-2xl font-bold editorial-header text-deep-graphite">
            System Settings, Hardware Comms & Safety Thresholds
          </h2>
          <p className="text-xs font-mono text-deep-graphite/60 mt-1">
            Configure safety envelope parameters, acoustic annunciators, and remote dispatch telemetry relays.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {savedSuccess && (
            <span className="text-safe-green text-xs font-mono font-bold flex items-center gap-1 animate-fade-in">
              <CheckCircle className="w-4 h-4" /> Parameters Persisted!
            </span>
          )}
          <button
            onClick={handleResetDefaults}
            className="px-4 py-2.5 rounded-xl border border-bomb-beige bg-warm-ivory hover:bg-bomb-beige/40 text-deep-graphite font-mono text-xs font-bold flex items-center gap-1.5 transition-all"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Factory Defaults</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* 2. ATMOSPHERIC THRESHOLDS */}
        <div className="bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-4 border-b border-bomb-beige/40 pb-3">
            <Sliders className="w-5 h-5 text-cobalt" />
            <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite">
              Gas Concentration Alert Thresholds (MQ-7 & MQ-4)
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 font-mono text-xs">
            <div>
              <label className="block text-deep-graphite/70 mb-1 font-semibold">
                CO Warning Threshold (ppm)
              </label>
              <input
                type="number"
                value={formData.coWarnThreshold}
                onChange={(e) => setFormData({ ...formData, coWarnThreshold: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-bomb-beige bg-warm-ivory text-deep-graphite focus:outline-none focus:border-cobalt"
              />
              <span className="text-[10px] text-deep-graphite/50 mt-1 block">OSHA PEL: 50 ppm</span>
            </div>

            <div>
              <label className="block text-deep-graphite/70 mb-1 font-semibold">
                CO Critical Alarm (ppm)
              </label>
              <input
                type="number"
                value={formData.coCritThreshold}
                onChange={(e) => setFormData({ ...formData, coCritThreshold: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-bomb-beige bg-warm-ivory text-deep-graphite focus:outline-none focus:border-cobalt"
              />
              <span className="text-[10px] text-deep-graphite/50 mt-1 block">IDLH: 1200 ppm</span>
            </div>

            <div>
              <label className="block text-deep-graphite/70 mb-1 font-semibold">
                CH4 Methane Warning (Simulator ppm)
              </label>
              <input
                type="number"
                value={formData.methaneWarnThreshold}
                onChange={(e) => setFormData({ ...formData, methaneWarnThreshold: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-bomb-beige bg-warm-ivory text-deep-graphite focus:outline-none focus:border-cobalt"
              />
              <span className="text-[10px] text-deep-graphite/50 mt-1 block">Demo default: 5000 ppm (10% LEL)</span>
            </div>

            <div>
              <label className="block text-deep-graphite/70 mb-1 font-semibold">
                CH4 Critical Alarm (Simulator ppm)
              </label>
              <input
                type="number"
                value={formData.methaneCritThreshold}
                onChange={(e) => setFormData({ ...formData, methaneCritThreshold: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-bomb-beige bg-warm-ivory text-deep-graphite focus:outline-none focus:border-cobalt"
              />
              <span className="text-[10px] text-deep-graphite/50 mt-1 block">Demo default: 10000 ppm (20% LEL)</span>
            </div>
          </div>
        </div>

        {/* 3. HARDWARE & COMMS BUS */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Backend API Service Card */}
          <div className="lg:col-span-12 bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4 border-b border-bomb-beige/40 pb-3">
              <div className="flex items-center gap-2">
                <Server className="w-5 h-5 text-cobalt" />
                <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite">
                  FastAPI REST Engine & SQLite Persistence Layer
                </h3>
              </div>
              <Badge variant={backendState.connected ? 'safe' : 'danger'} size="sm" dot>
                {backendState.connected ? 'BACKEND LINK ACTIVE' : 'DISCONNECTED'}
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 font-mono text-xs">
              <div className="p-3 bg-warm-ivory rounded-xl border border-bomb-beige/60">
                <span className="text-[10px] text-deep-graphite/60 uppercase">Configured Base URL</span>
                <div className="font-bold text-deep-graphite mt-1 text-sm truncate">{backendState.baseUrl}</div>
                <span className="text-[10px] text-deep-graphite/50 mt-0.5 block">Vite Env: VITE_API_BASE_URL</span>
              </div>

              <div className="p-3 bg-warm-ivory rounded-xl border border-bomb-beige/60">
                <span className="text-[10px] text-deep-graphite/60 uppercase">Database Registered Workers</span>
                <div className="font-bold text-cobalt mt-1 text-sm">{backendState.registeredWorkersCount} Active Badges</div>
                <span className="text-[10px] text-deep-graphite/50 mt-0.5 block">GET /api/workers</span>
              </div>

              <div className="p-3 bg-warm-ivory rounded-xl border border-bomb-beige/60">
                <span className="text-[10px] text-deep-graphite/60 uppercase">Unresolved Active Alerts</span>
                <div className="font-bold text-emergency-red mt-1 text-sm">{backendState.activeAlertsCount} Unresolved</div>
                <span className="text-[10px] text-deep-graphite/50 mt-0.5 block">GET /api/alerts</span>
              </div>

              <div className="p-3 bg-warm-ivory rounded-xl border border-bomb-beige/60 flex flex-col justify-between">
                <div>
                  <span className="text-[10px] text-deep-graphite/60 uppercase">Last Health Sync</span>
                  <div className="font-bold text-deep-graphite mt-1">{backendState.lastPing || 'Pending'}</div>
                </div>
                <button
                  type="button"
                  onClick={() => syncWithBackend()}
                  className="mt-2 px-2.5 py-1.5 rounded-lg bg-cobalt hover:bg-cobalt-light text-white font-bold flex items-center justify-center gap-1.5 transition-all text-[11px]"
                >
                  <RefreshCw className={`w-3 h-3 ${backendState.loading ? 'animate-spin' : ''}`} />
                  <span>Sync Health Ping</span>
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm">
            <div className="flex items-center gap-2 mb-4 border-b border-bomb-beige/40 pb-3">
              <Cpu className="w-5 h-5 text-cobalt" />
              <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite">
                ESP32 Hardware & IoT Network Gateway
              </h3>
            </div>

            <div className="space-y-3 font-mono text-xs">
              <div>
                <label className="block text-deep-graphite/70 mb-1 font-semibold">
                  MQTT Broker WebSocket URI
                </label>
                <input
                  type="text"
                  value={formData.mqttBrokerUrl}
                  onChange={(e) => setFormData({ ...formData, mqttBrokerUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-bomb-beige bg-warm-ivory text-deep-graphite"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-deep-graphite/70 mb-1 font-semibold">Baud Rate</label>
                  <input
                    type="text"
                    readOnly
                    value="115200 bps"
                    className="w-full px-3 py-2 rounded-xl border border-bomb-beige bg-bomb-beige/20 text-deep-graphite"
                  />
                </div>
                <div>
                  <label className="block text-deep-graphite/70 mb-1 font-semibold">ESP32 Device Status</label>
                  <input
                    type="text"
                    readOnly
                    value={
                      backendState.deviceOnline
                        ? `DEVICE ONLINE (${hardware.wifiRssi ?? '--'} dBm)`
                        : 'DEVICE OFFLINE'
                    }
                    className={`w-full px-3 py-2 rounded-xl border border-bomb-beige font-bold ${
                      backendState.deviceOnline
                        ? 'bg-safe-green/10 text-safe-green'
                        : 'bg-emergency-red/10 text-emergency-red'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-deep-graphite/70 mb-1 font-semibold">
                  Emergency Dispatch SMS Hotline
                </label>
                <input
                  type="text"
                  value={formData.emergencyContact}
                  onChange={(e) => setFormData({ ...formData, emergencyContact: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-bomb-beige bg-warm-ivory text-deep-graphite"
                />
              </div>
            </div>
          </div>

          {/* Immobility & Audio Siren */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm">
            <div className="flex items-center gap-2 mb-4 border-b border-bomb-beige/40 pb-3">
              <Shield className="w-5 h-5 text-cobalt" />
              <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite">
                Worker Safety Timers & Acoustic Annunciator
              </h3>
            </div>

            <div className="space-y-4 font-mono text-xs">
              <div>
                <label className="block text-deep-graphite/70 mb-1 font-semibold">
                  Worker Immobility SOS Timeout ({formData.immobilityAlertTimeoutSec} seconds)
                </label>
                <input
                  type="range"
                  min="10"
                  max="60"
                  step="5"
                  value={formData.immobilityAlertTimeoutSec}
                  onChange={(e) =>
                    setFormData({ ...formData, immobilityAlertTimeoutSec: Number(e.target.value) })
                  }
                  className="w-full accent-cobalt cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-deep-graphite/50 mt-0.5">
                  <span>10s (Strict)</span>
                  <span>25s (Default)</span>
                  <span>60s (Permissive)</span>
                </div>
              </div>

              <div className="p-3 bg-warm-ivory rounded-xl border border-bomb-beige/60 flex items-center justify-between">
                <div>
                  <span className="font-bold text-deep-graphite">Auto Fan Engage on Toxic Gas</span>
                  <p className="text-[11px] text-deep-graphite/60">
                    Immediately boosts ventilation fan to 100% upon hazard threshold breach.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={formData.autoFanOnGasDanger}
                  onChange={(e) => setFormData({ ...formData, autoFanOnGasDanger: e.target.checked })}
                  className="w-5 h-5 accent-cobalt cursor-pointer"
                />
              </div>

              <div className="p-3 bg-warm-ivory rounded-xl border border-bomb-beige/60 flex items-center justify-between">
                <div>
                  <span className="font-bold text-deep-graphite">Web Audio Acoustic Siren</span>
                  <p className="text-[11px] text-deep-graphite/60">
                    Generates synthesized frequency pulse on critical alarm conditions.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={formData.audioAlarmsEnabled}
                  onChange={(e) => setFormData({ ...formData, audioAlarmsEnabled: e.target.checked })}
                  className="w-5 h-5 accent-cobalt cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Save button bar */}
        <div className="flex justify-end pt-2">
          <button
            type="submit"
            className="px-6 py-3 rounded-xl bg-cobalt hover:bg-cobalt-light text-white font-mono text-xs font-bold flex items-center gap-2 shadow-lg transition-all active:scale-95"
          >
            <Save className="w-4 h-4" />
            <span>Save System Calibration Matrix</span>
          </button>
        </div>
      </form>
    </div>
  );
};
