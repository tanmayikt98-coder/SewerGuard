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
    subtitle: 'Unified real-time safety envelope, multi-gas analysis, and entry clearance',
  },
  'live-monitoring': {
    title: 'Live Sensor Monitoring',
    subtitle: 'High-frequency telemetry stream from MQ-7, MQ-4, and Ultrasonic transducers',
  },
  'rfid-management': {
    title: 'Worker RFID Management',
    subtitle: 'Personnel security badges, confined space certifications, and access logging',
  },
  'entry-authorization': {
    title: 'Entry Authorization & Solenoid Control',
    subtitle: 'Multi-point safety interlock protocol for manhole cover access',
  },
  'emergency-alerts': {
    title: 'Emergency Alerts & Evacuation Siren',
    subtitle: 'Incident response protocol, automated dispatch logs, and acoustic beacons',
  },
  'worker-movement': {
    title: 'Worker Movement & Fall Detection',
    subtitle: 'MPU6050 3-axis accelerometer, posture tracking, and immobility timers',
  },
  ventilation: {
    title: 'Ventilation & Airflow Management',
    subtitle: 'Automated duct purge systems, blower fan RPM, and CFM gas displacement',
  },
  'sensor-history': {
    title: 'Sensor History & Analytics',
    subtitle: 'Historical trends, time-series telemetry analysis, and incident correlation',
  },
  settings: {
    title: 'System Settings & Calibration',
    subtitle: 'Hardware communication baud rates, safety thresholds, and audio triggers',
  },
};

export const Header: React.FC<HeaderProps> = ({ currentPage, onToggleSidebar }) => {
  const {
    entryAuth,
    settings,
    updateSettings,
    triggerEmergencyAlert,
    backendState,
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
        {/* Left: Hamburger + Page Heading */}
        <div className="flex items-center gap-3">
          <button
            onClick={onToggleSidebar}
            className="lg:hidden p-2 rounded-xl bg-white border border-bomb-beige text-deep-graphite hover:bg-bomb-beige/30 transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-2xl font-bold editorial-header tracking-tight text-deep-graphite">
                {meta.title}
              </h2>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-cobalt/10 text-cobalt border border-cobalt/20">
                <Radio className="w-3 h-3 text-cobalt animate-pulse" /> LIVE TELEMETRY
              </span>
            </div>
            <p className="text-xs font-mono text-deep-graphite/60 mt-0.5">
              {meta.subtitle}
            </p>
          </div>
        </div>

        {/* Right: Quick actions & Time */}
        <div className="flex items-center gap-3 self-end md:self-center">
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
              {backendState.connected ? 'API 8001: ONLINE' : 'API: OFFLINE'}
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
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-bomb-beige bg-white text-xs font-mono">
            {entryAuth.coverSolenoidLocked ? (
              <>
                <Lock className="w-3.5 h-3.5 text-emergency-red" />
                <span className="text-deep-graphite font-semibold">SOLENOID SEALED</span>
              </>
            ) : (
              <>
                <Unlock className="w-3.5 h-3.5 text-safe-green" />
                <span className="text-deep-graphite font-semibold">SOLENOID OPEN</span>
              </>
            )}
          </div>

          {/* Clock Display */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-bomb-beige bg-white font-mono text-xs text-deep-graphite shadow-sm">
            <Clock className="w-3.5 h-3.5 text-cobalt" />
            <span className="font-bold tracking-wider">{time || '12:00:00'} UTC</span>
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
