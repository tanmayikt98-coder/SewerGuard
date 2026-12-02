import React from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  Cloud,
  Server,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useSewer } from '../../context/SewerContext';
import { Badge } from '../common/Badge';

const formatTs = (iso: string | null): string => {
  if (!iso) return 'Not recorded yet';
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? iso : parsed.toLocaleString();
};

const formatUptime = (uptimeMs: number | null): string => {
  if (uptimeMs === null || uptimeMs < 0) return '--';
  const totalSec = Math.floor(uptimeMs / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
};

export const DeviceDiagnosticsPanel: React.FC = () => {
  const { hardware, backendState, dataMode } = useSewer();

  const deviceOnline = hardware.deviceOnline;
  const wifiLinked = deviceOnline && hardware.wifiConnected;
  const httpCode = hardware.lastHttpStatus;
  const httpOk = httpCode !== null && httpCode >= 200 && httpCode < 300;
  const hasFailure = Boolean(hardware.lastUploadFailureAt || hardware.lastUploadError);

  return (
    <section
      aria-label="ESP32 Cloud & Wi-Fi Device Diagnostics"
      className="bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-bomb-beige/50 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-cobalt/10 text-cobalt">
            <Cloud className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-mono uppercase font-bold tracking-wider text-deep-graphite">
              ESP32 Cloud &amp; Wi-Fi Diagnostics
            </h3>
            <p className="text-[11px] font-mono text-deep-graphite/60">
              Browser telemetry link monitor (heartbeat window: 15s, no Serial Monitor required)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={deviceOnline ? 'safe' : 'danger'} size="sm" dot>
            {deviceOnline ? 'DEVICE ONLINE' : 'DEVICE OFFLINE'}
          </Badge>
          <Badge variant={backendState.connected ? 'cobalt' : 'danger'} size="sm">
            {backendState.connected ? 'API ONLINE' : 'API OFFLINE'}
          </Badge>
          <Badge variant={dataMode === 'SIMULATOR' ? 'warning' : 'sand'} size="sm">
            SOURCE: {dataMode === 'SIMULATOR' ? 'SIMULATOR' : deviceOnline ? 'HARDWARE' : 'HARDWARE (OFFLINE)'}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs font-mono">
        {/* 1. Device Online/Offline Status */}
        <div className="p-3.5 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-deep-graphite/60">
            <span className="flex items-center gap-1.5 uppercase font-semibold">
              <Server className="w-3.5 h-3.5 text-cobalt" />
              ESP32 Heartbeat
            </span>
            <span className={`font-bold ${deviceOnline ? 'text-safe-green' : 'text-emergency-red'}`}>
              {hardware.connectionStatus}
            </span>
          </div>
          <div className="font-bold text-deep-graphite">
            {hardware.deviceId} {hardware.firmwareVersion ? `· v${hardware.firmwareVersion}` : ''}
          </div>
          <div className="text-[11px] text-deep-graphite/65">
            Uptime: {deviceOnline ? formatUptime(hardware.uptimeMs) : 'Offline'}
            {hardware.secondsSinceLastSeen !== null && ` · Seen ${hardware.secondsSinceLastSeen.toFixed(1)}s ago`}
          </div>
        </div>

        {/* 2. Wi-Fi Connection Status */}
        <div className="p-3.5 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-deep-graphite/60">
            <span className="flex items-center gap-1.5 uppercase font-semibold">
              {wifiLinked ? (
                <Wifi className="w-3.5 h-3.5 text-safe-green" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-emergency-red" />
              )}
              Wi-Fi Link Status
            </span>
            <span className={`font-bold ${wifiLinked ? 'text-safe-green' : 'text-emergency-red'}`}>
              {wifiLinked ? 'CONNECTED' : deviceOnline ? 'DISCONNECTED' : 'OFFLINE'}
            </span>
          </div>
          <div className="font-bold text-deep-graphite">
            {wifiLinked && hardware.wifiRssi !== null
              ? `Signal: ${hardware.wifiRssi} dBm`
              : hardware.wifiRssi !== null
              ? `Last RSSI: ${hardware.wifiRssi} dBm (stale)`
              : 'No Wi-Fi telemetry yet'}
          </div>
          <div className="text-[11px] text-deep-graphite/65">
            Queue depth: {hardware.queueDepth ?? 0} pending packet(s)
          </div>
        </div>

        {/* 3. HTTP Response Status */}
        <div className="p-3.5 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-deep-graphite/60">
            <span className="flex items-center gap-1.5 uppercase font-semibold">
              <Activity className="w-3.5 h-3.5 text-cobalt" />
              HTTP Response Status
            </span>
            <span
              className={`font-bold ${
                httpCode === null
                  ? 'text-deep-graphite/50'
                  : httpOk
                  ? 'text-safe-green'
                  : 'text-emergency-red'
              }`}
            >
              {httpCode !== null ? `HTTP ${httpCode}` : '--'}
            </span>
          </div>
          <div className="font-bold text-deep-graphite">
            {httpCode === null
              ? 'Awaiting first ESP32 POST'
              : httpOk
              ? 'Accepted by FastAPI (/api/sensors)'
              : 'Rejected or transport error'}
          </div>
          <div className="text-[11px] text-deep-graphite/65">
            Sent: {hardware.uploadSuccessCount ?? 0} · Failed: {hardware.uploadFailCount ?? 0}
          </div>
        </div>

        {/* 4. Last Successful Backend Upload */}
        <div className="p-3.5 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-deep-graphite/60">
            <span className="flex items-center gap-1.5 uppercase font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5 text-safe-green" />
              Last Successful Upload
            </span>
          </div>
          <div className="font-bold text-deep-graphite">
            {formatTs(hardware.lastSuccessfulUploadAt)}
          </div>
          <div className="text-[11px] text-deep-graphite/65">
            Endpoint: POST /api/sensors
          </div>
        </div>

        {/* 5. Last Upload Failure */}
        <div
          className={`p-3.5 rounded-xl border space-y-1 ${
            hasFailure
              ? 'bg-emergency-red/5 border-emergency-red/30'
              : 'bg-warm-ivory/80 border-bomb-beige/60'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] text-deep-graphite/60">
            <span className="flex items-center gap-1.5 uppercase font-semibold">
              <AlertCircle
                className={`w-3.5 h-3.5 ${hasFailure ? 'text-emergency-red' : 'text-deep-graphite/40'}`}
              />
              Last Upload Failure
            </span>
          </div>
          <div className={`font-bold ${hasFailure ? 'text-emergency-red-dark' : 'text-deep-graphite/70'}`}>
            {hardware.lastUploadError || 'None recorded'}
          </div>
          <div className="text-[11px] text-deep-graphite/65">
            {hardware.lastUploadFailureAt
              ? `At ${formatTs(hardware.lastUploadFailureAt)}`
              : 'No transport or HTTP error logged'}
          </div>
        </div>

        {/* 6. Last Sensor Update */}
        <div className="p-3.5 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-deep-graphite/60">
            <span className="flex items-center gap-1.5 uppercase font-semibold">
              <Clock className="w-3.5 h-3.5 text-cobalt" />
              Last Sensor Update
            </span>
          </div>
          <div className="font-bold text-deep-graphite">
            {formatTs(hardware.recordedAt || hardware.lastSeenAt)}
          </div>
          <div className="text-[11px] text-deep-graphite/65">
            {backendState.error
              ? `Backend poll warning: ${backendState.error}`
              : deviceOnline
              ? 'Receiving real-time hardware telemetry'
              : 'Waiting for physical ESP32 upload'}
          </div>
        </div>
      </div>
    </section>
  );
};
