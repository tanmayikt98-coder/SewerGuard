import React, { useState, useEffect } from 'react';
import {
  Menu,
  Volume2,
  VolumeX,
  AlertTriangle,
  Lock,
  Unlock,
  Radio,
  Clock,
  Server,
  RefreshCw,
  Cpu,
} from 'lucide-react';
import { useSewer } from '../../context/SewerContext';
import type { PageId } from './Sidebar';

interface HeaderProps {
  currentPage: PageId;
  onToggleSidebar: () => void;
}

const PAGE_TITLES: Record<PageId, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Command Center & Telemetry',
    subtitle: 'Unified real-time safety envelope, multi-sensor analysis, and entry clearance',
  },
  'live-monitoring': {
    title: 'Live Sensor Monitoring',
    subtitle: 'High-frequency telemetry stream from MQ-7, MQ-4, and Dual JSN-SR04T transducers',
  },
  'rfid-management': {
    title: 'Worker RFID Management',
    subtitle: 'Personnel security badges, MFRC522 scans, and access logging',
  },
  'entry-authorization': {
    title: 'Entry Authorization & Interlock',
    subtitle: 'Multi-point safety interlock protocol for manhole cover access',
  },
  'emergency-alerts': {
    title: 'Emergency Alerts & Evacuation Siren',
    subtitle: 'Incident response protocol, automated dispatch logs, and acoustic beacons',
  },
  'worker-movement': {
    title: 'Worker Movement & Fall Detection',
    subtitle: 'MPU6050 6-DOF IMU motion tracking and post-impact fall detection',
  },
  ventilation: {
    title: 'Ventilation & Airflow Management',
    subtitle: '12V DC exhaust fan relay status and gas purge control',
  },
  'sensor-history': {
    title: 'Sensor History & Analytics',
    subtitle: 'Historical trends, time-series telemetry analysis, and incident correlation',
  },
  settings: {
    title: 'System Settings & Calibration',
    subtitle: 'Hardware thresholds, backend telemetry URL, and acoustic alarm toggles',
  },
};

export const Header: React.FC<HeaderProps> = ({ currentPage, onToggleSidebar }) => {
  const {
    entryAuth,
    settings,
    updateSettings,
    triggerEmergencyAlert,
    backendState,
    hardware,
    dataMode,
    syncWithBackend,
  } = useSewer();

  const [time, setTime] = useState<string>('');

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setTime(
        now.toLocaleTimeString('en-US', {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, []);

  const meta = PAGE_TITLES[currentPage];

  return (
    <header className="sticky top-0 z-30 bg-warm-ivory border-b border-bomb-beige/60 px-6 py-4 shadow-sm backdrop-blur-sm">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onToggleSidebar}
            className="lg:hidden p-2 rounded-xl bg-white border border-bomb-beige text-deep-graphite hover:bg-bomb-beige/30 transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-2xl font-bold editorial-header tracking-tight text-deep-graphite">
                {meta.title}
              </h2>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono border font-bold ${
                  dataMode === 'SIMULATOR'
                    ? 'bg-amber-500/15 text-amber-800 border-amber-500/40'
                    : dataMode === 'HARDWARE_LIVE'
                    ? 'bg-safe-green/15 text-safe-green border-safe-green/40'
                    : 'bg-emergency-red/10 text-emergency-red border-emergency-red/30'
                }`}
              >
                <Radio className={`w-3 h-3 ${dataMode === 'HARDWARE_LIVE' ? 'animate-pulse' : ''}`} />
                {dataMode === 'SIMULATOR'
                  ? 'SIMULATOR DATA'
                  : dataMode === 'HARDWARE_LIVE'
                  ? 'LIVE HARDWARE DATA'
                  : 'DEVICE OFFLINE'}
              </span>
              {dataMode === 'HARDWARE_LIVE' && hardware.sensorFault && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono border font-bold bg-amber-500/15 text-amber-800 border-amber-500/40">
                  <AlertTriangle className="w-3 h-3" />
                  SENSOR ERROR
                </span>
              )}
            </div>
            <p className="text-xs font-mono text-deep-graphite/60 mt-0.5">{meta.subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-end md:self-center">
          {/* ESP32 Device Status Pill */}
          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono transition-all ${
              backendState.deviceOnline
                ? 'bg-safe-green/10 border-safe-green/40 text-safe-green'
                : 'bg-emergency-red/10 border-emergency-red/40 text-emergency-red'
            }`}
            title={
              backendState.deviceLastSeenAt
                ? `Last ESP32 reading: ${new Date(backendState.deviceLastSeenAt).toLocaleString()}`
                : 'No ESP32 heartbeat received yet'
            }
          >
            <Cpu className="w-3.5 h-3.5" />
            <span className="font-bold">
              {backendState.deviceOnline ? 'DEVICE ONLINE' : 'DEVICE OFFLINE'}
            </span>
          </div>

          {/* Backend Connection Status Pill */}
          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono transition-all ${
              backendState.connected
                ? 'bg-safe-green/10 border-safe-green/40 text-safe-green'
                : 'bg-emergency-red/10 border-emergency-red/40 text-emergency-red animate-pulse'
            }`}
            title={
              backendState.connected
                ? `Backend API connected at ${backendState.baseUrl} (Last ping: ${backendState.lastPing || 'Just now'})`
                : `Backend offline or error: ${backendState.error || 'Cannot reach ' + backendState.baseUrl}`
            }
          >
            <Server className="w-3.5 h-3.5" />
            <span className="font-bold">
              {backendState.connected ? 'API: ONLINE' : 'API: OFFLINE'}
            </span>
            <button
              onClick={() => syncWithBackend()}
              className="ml-1 hover:rotate-180 transition-transform duration-300"
              title="Manual refresh from backend"
            >
              <RefreshCw className={`w-3 h-3 ${backendState.loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Solenoid Lock Status Badge */}
          <div className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-bomb-beige bg-white text-xs font-mono">
            {entryAuth.coverSolenoidLocked ? (
              <>
                <Lock className="w-3.5 h-3.5 text-emergency-red" />
                <span className="text-deep-graphite font-semibold">LOCKED</span>
              </>
            ) : (
              <>
                <Unlock className="w-3.5 h-3.5 text-safe-green" />
                <span className="text-deep-graphite font-semibold">OPEN</span>
              </>
            )}
          </div>

          {/* Clock Display */}
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-bomb-beige bg-white font-mono text-xs text-deep-graphite shadow-sm">
            <Clock className="w-3.5 h-3.5 text-cobalt" />
            <span className="font-bold tracking-wider">{time || '12:00:00'}</span>
          </div>

          {/* Audio Alarm Mute Toggle */}
          <button
            onClick={() =>
              updateSettings({ audioAlarmsEnabled: !settings.audioAlarmsEnabled })
            }
            className={`p-2 rounded-xl border transition-all ${
              settings.audioAlarmsEnabled
                ? 'bg-white border-bomb-beige text-deep-graphite hover:bg-bomb-beige/30'
                : 'bg-amber-100 border-amber-300 text-amber-800'
            }`}
            title={settings.audioAlarmsEnabled ? 'Audio Alarms Enabled' : 'Audio Alarms Muted'}
          >
            {settings.audioAlarmsEnabled ? (
              <Volume2 className="w-4 h-4 text-cobalt" />
            ) : (
              <VolumeX className="w-4 h-4 text-amber-800" />
            )}
          </button>

          {/* Master SOS Trigger Button */}
          <button
            onClick={() => triggerEmergencyAlert()}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emergency-red hover:bg-emergency-red-dark text-white font-mono text-xs font-bold shadow-md shadow-emergency-red/20 active:scale-95 transition-all"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-white animate-bounce" />
            <span>SOS EVACUATE</span>
          </button>
        </div>
      </div>
    </header>
  );
};
