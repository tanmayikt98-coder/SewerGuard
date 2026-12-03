import React from 'react';
import {
  Activity,
  AlertCircle,
  BellRing,
  CheckCircle2,
  Clock,
  Cloud,
  Cpu,
  CreditCard,
  Fan,
  Flame,
  Footprints,
  Server,
  Waves,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useSewer } from '../../context/SewerContext';
import { Badge, type BadgeVariant } from '../common/Badge';
import { calculateWaterLevelPct, classifyWaterSensorState } from '../../utils/waterLevel';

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
  const { hardware, backendState, dataMode, hazard } = useSewer();

  const deviceOnline = hardware.deviceOnline;
  const wifiLinked = deviceOnline && hardware.wifiConnected;
  const httpCode = hardware.lastHttpStatus;
  const httpOk = httpCode !== null && httpCode >= 200 && httpCode < 300;
  const hasFailure = Boolean(hardware.lastUploadFailureAt || hardware.lastUploadError);

  const w1Pct = calculateWaterLevelPct(hardware.water1Cm, hardware.water1Online);
  const w2Pct = calculateWaterLevelPct(hardware.water2Cm, hardware.water2Online);
  const w1Tier = classifyWaterSensorState(hardware.water1Cm, hardware.water1Online);
  const w2Tier = classifyWaterSensorState(hardware.water2Cm, hardware.water2Online);

  const isCritical =
    Boolean(hardware.statusReason?.includes('CRITICAL')) ||
    hardware.fallDetected ||
    hardware.workerEmergency ||
    (hardware.coRaw ?? 0) >= 3400 ||
    (hardware.methaneRaw ?? 0) >= 3400 ||
    w1Tier === 'CRITICAL' ||
    w2Tier === 'CRITICAL';

  const safetyLabel = !deviceOnline
    ? 'OFFLINE'
    : isCritical
    ? 'CRITICAL'
    : hardware.safetyStatus || hazard.overall_status;

  const safetyBadgeVariant: BadgeVariant =
    safetyLabel === 'CRITICAL'
      ? 'critical'
      : safetyLabel === 'DANGER'
      ? 'danger'
      : safetyLabel === 'CAUTION'
      ? 'warning'
      : safetyLabel === 'SAFE'
      ? 'safe'
      : 'offline';

  return (
    <section
      aria-label="ESP32 Hardware, Sensor & Cloud Diagnostics"
      className="bg-white rounded-2xl border border-bomb-beige/80 p-5 sm:p-6 shadow-sm space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-bomb-beige/50 pb-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-cobalt/10 text-cobalt shrink-0">
            <Cloud className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite">
              System &amp; Hardware Diagnostics Console
            </h3>
            <p className="text-xs font-mono text-deep-graphite/65 mt-0.5">
              Browser-based telemetry diagnostics (alternative when Serial Monitor is unavailable)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={deviceOnline ? 'safe' : 'offline'} size="sm" dot>
            {deviceOnline ? 'DEVICE ONLINE' : 'DEVICE OFFLINE'}
          </Badge>
          <Badge variant={backendState.connected ? 'safe' : 'offline'} size="sm">
            {backendState.connected ? 'API ONLINE' : 'API OFFLINE'}
          </Badge>
          <Badge
            variant={
              dataMode === 'SIMULATOR'
                ? 'warning'
                : dataMode === 'HARDWARE_LIVE'
                ? 'safe'
                : 'offline'
            }
            size="sm"
          >
            {dataMode === 'SIMULATOR'
              ? 'SIMULATOR DATA'
              : dataMode === 'HARDWARE_LIVE'
              ? 'LIVE HARDWARE DATA'
              : 'SENSOR OFFLINE'}
          </Badge>
          {deviceOnline && hardware.sensorFault && (
            <Badge variant="warning" size="sm">
              SENSOR FAULT
            </Badge>
          )}
          <Badge variant="sand" size="sm">
            UNCALIBRATED
          </Badge>
        </div>
      </div>

      {/* Diagnostics Matrix Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 text-xs font-mono">
        {/* 1. MQ-7 CO Raw ADC */}
        <div className="p-3.5 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-deep-graphite/65">
            <span className="flex items-center gap-1.5 uppercase font-semibold">
              <Flame className="w-3.5 h-3.5 text-cobalt shrink-0" />
              MQ-7 CO (GPIO 34)
            </span>
            <Badge
              variant={!deviceOnline ? 'offline' : (hardware.coRaw ?? 0) <= 10 ? 'warning' : 'safe'}
              size="sm"
            >
              {!deviceOnline ? 'OFFLINE' : (hardware.coRaw ?? 0) <= 10 ? 'FAULT' : 'ONLINE'}
            </Badge>
          </div>
          <div className="text-base font-bold text-deep-graphite">
            {hardware.coRaw !== null ? `${hardware.coRaw} ADC` : '--'} ({hardware.coMv ?? '--'} mV)
          </div>
          <div className="text-[11px] text-deep-graphite/65">Calibration: UNCALIBRATED</div>
        </div>

        {/* 2. MQ-4 Methane Raw ADC */}
        <div className="p-3.5 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-deep-graphite/65">
            <span className="flex items-center gap-1.5 uppercase font-semibold">
              <Activity className="w-3.5 h-3.5 text-cobalt shrink-0" />
              MQ-4 CH₄ (GPIO 35)
            </span>
            <Badge
              variant={!deviceOnline ? 'offline' : (hardware.methaneRaw ?? 0) <= 10 ? 'warning' : 'safe'}
              size="sm"
            >
              {!deviceOnline ? 'OFFLINE' : (hardware.methaneRaw ?? 0) <= 10 ? 'FAULT' : 'ONLINE'}
            </Badge>
          </div>
          <div className="text-base font-bold text-deep-graphite">
            {hardware.methaneRaw !== null ? `${hardware.methaneRaw} ADC` : '--'} ({hardware.methaneMv ?? '--'} mV)
          </div>
          <div className="text-[11px] text-deep-graphite/65">Calibration: UNCALIBRATED</div>
        </div>

        {/* 3. Water Sensor 1 */}
        <div className="p-3.5 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-deep-graphite/65">
            <span className="flex items-center gap-1.5 uppercase font-semibold">
              <Waves className="w-3.5 h-3.5 text-cobalt shrink-0" />
              Water #1 (16/17)
            </span>
            <Badge variant={deviceOnline && hardware.water1Online ? 'safe' : 'offline'} size="sm">
              {deviceOnline && hardware.water1Online ? 'ONLINE' : 'SENSOR OFFLINE'}
            </Badge>
          </div>
          <div className="text-base font-bold text-deep-graphite">
            {hardware.water1Online && hardware.water1Cm !== null
              ? `${hardware.water1Cm.toFixed(1)} cm`
              : 'SENSOR OFFLINE'}
          </div>
          <div className="text-[11px] text-deep-graphite/65">
            Level: {w1Pct !== null ? `${w1Pct.toFixed(1)}%` : '--'} (Ref 200cm / Depth 180cm)
          </div>
        </div>

        {/* 4. Water Sensor 2 */}
        <div className="p-3.5 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-deep-graphite/65">
            <span className="flex items-center gap-1.5 uppercase font-semibold">
              <Waves className="w-3.5 h-3.5 text-cobalt shrink-0" />
              Water #2 (25/26)
            </span>
            <Badge variant={deviceOnline && hardware.water2Online ? 'safe' : 'offline'} size="sm">
              {deviceOnline && hardware.water2Online ? 'ONLINE' : 'SENSOR OFFLINE'}
            </Badge>
          </div>
          <div className="text-base font-bold text-deep-graphite">
            {hardware.water2Online && hardware.water2Cm !== null
              ? `${hardware.water2Cm.toFixed(1)} cm`
              : 'SENSOR OFFLINE'}
          </div>
          <div className="text-[11px] text-deep-graphite/65">
            Level: {w2Pct !== null ? `${w2Pct.toFixed(1)}%` : '--'} (Ref 200cm / Depth 180cm)
          </div>
        </div>

        {/* 5. RFID & MPU6050 Status */}
        <div className="p-3.5 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-deep-graphite/65">
            <span className="flex items-center gap-1.5 uppercase font-semibold">
              <CreditCard className="w-3.5 h-3.5 text-cobalt shrink-0" />
              RFID (MFRC522)
            </span>
            <Badge variant={deviceOnline && hardware.rfidOnline ? 'safe' : 'offline'} size="sm">
              {deviceOnline && hardware.rfidOnline ? 'ONLINE' : 'OFFLINE'}
            </Badge>
          </div>
          <div className="font-bold text-deep-graphite">
            {hardware.workerPresent && hardware.workerUid && hardware.workerUid !== 'NONE'
              ? `UID: ${hardware.workerUid}`
              : 'No Active Badge'}
          </div>
          <div className="text-[11px] text-deep-graphite/65">VSPI SS:5 RST:21 SCK:18</div>
        </div>

        <div className="p-3.5 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-deep-graphite/65">
            <span className="flex items-center gap-1.5 uppercase font-semibold">
              <Footprints className="w-3.5 h-3.5 text-cobalt shrink-0" />
              MPU6050 IMU
            </span>
            <Badge variant={deviceOnline && hardware.mpuOnline ? 'safe' : 'offline'} size="sm">
              {deviceOnline && hardware.mpuOnline ? 'ONLINE' : 'OFFLINE'}
            </Badge>
          </div>
          <div className="font-bold text-deep-graphite">
            {deviceOnline && hardware.mpuOnline
              ? `|a|=${hardware.accelMagnitude?.toFixed(2) ?? '--'} m/s²`
              : 'SENSOR OFFLINE'}
          </div>
          <div className="text-[11px] text-deep-graphite/65">
            {hardware.imuChip || 'I2C SDA:33 SCL:22'} · Fall: {hardware.fallDetected ? 'YES' : 'NO'}
          </div>
        </div>

        {/* 6. Safety State, LED, Buzzer, Relay & Fan */}
        <div className="p-3.5 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-deep-graphite/65">
            <span className="flex items-center gap-1.5 uppercase font-semibold">
              <BellRing className="w-3.5 h-3.5 text-cobalt shrink-0" />
              Safety &amp; LED
            </span>
            <Badge variant={safetyBadgeVariant} size="sm">
              {safetyLabel}
            </Badge>
          </div>
          <div className="font-bold text-deep-graphite">
            LED: {hardware.ledState || '--'} · Buzzer: {hardware.buzzerOn ? 'ON' : 'OFF'}
          </div>
          <div className="text-[11px] text-deep-graphite/65">
            LED Pins: 13/14/4 · Buzzer: GPIO 32
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-deep-graphite/65">
            <span className="flex items-center gap-1.5 uppercase font-semibold">
              <Fan className="w-3.5 h-3.5 text-cobalt shrink-0" />
              Relay &amp; 12V Fan
            </span>
            <Badge variant={!deviceOnline ? 'offline' : hardware.fanOn ? 'safe' : 'sand'} size="sm">
              {!deviceOnline ? 'OFFLINE' : hardware.fanOn ? 'FAN ON' : 'FAN OFF'}
            </Badge>
          </div>
          <div className="font-bold text-deep-graphite">
            Relay (GPIO 27): {hardware.fanOn ? 'ENERGIZED' : 'DE-ENERGIZED'}
          </div>
          <div className="text-[11px] text-deep-graphite/65">Active-LOW · Non-ATEX 12V DC</div>
        </div>

        {/* 7. Wi-Fi Link Status */}
        <div className="p-3.5 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-deep-graphite/65">
            <span className="flex items-center gap-1.5 uppercase font-semibold">
              {wifiLinked ? (
                <Wifi className="w-3.5 h-3.5 text-safe-green shrink-0" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              )}
              Wi-Fi Link
            </span>
            <Badge variant={wifiLinked ? 'safe' : 'offline'} size="sm">
              {wifiLinked ? 'CONNECTED' : 'DISCONNECTED'}
            </Badge>
          </div>
          <div className="font-bold text-deep-graphite">
            {wifiLinked && hardware.wifiRssi !== null
              ? `Signal: ${hardware.wifiRssi} dBm`
              : hardware.wifiRssi !== null
              ? `Last RSSI: ${hardware.wifiRssi} dBm`
              : 'No Wi-Fi telemetry'}
          </div>
          <div className="text-[11px] text-deep-graphite/65">
            Offline queue: {hardware.queueDepth ?? 0} packet(s)
          </div>
        </div>

        {/* 8. ESP32 Heartbeat & Uptime */}
        <div className="p-3.5 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-deep-graphite/65">
            <span className="flex items-center gap-1.5 uppercase font-semibold">
              <Cpu className="w-3.5 h-3.5 text-cobalt shrink-0" />
              ESP32 Node
            </span>
            <Badge variant={deviceOnline ? 'safe' : 'offline'} size="sm">
              {hardware.connectionStatus}
            </Badge>
          </div>
          <div className="font-bold text-deep-graphite truncate">
            {hardware.deviceId} {hardware.firmwareVersion ? `v${hardware.firmwareVersion}` : ''}
          </div>
          <div className="text-[11px] text-deep-graphite/65">
            Uptime: {deviceOnline ? formatUptime(hardware.uptimeMs) : 'Offline'}
            {hardware.secondsSinceLastSeen !== null && ` · ${hardware.secondsSinceLastSeen.toFixed(1)}s ago`}
          </div>
        </div>

        {/* 9. HTTP API Status */}
        <div className="p-3.5 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-deep-graphite/65">
            <span className="flex items-center gap-1.5 uppercase font-semibold">
              <Server className="w-3.5 h-3.5 text-cobalt shrink-0" />
              Cloud API Sync
            </span>
            <Badge variant={httpOk ? 'safe' : httpCode === null ? 'offline' : 'danger'} size="sm">
              {httpCode !== null ? `HTTP ${httpCode}` : 'NO DATA'}
            </Badge>
          </div>
          <div className="font-bold text-deep-graphite">
            Sent: {hardware.uploadSuccessCount ?? 0} · Failed: {hardware.uploadFailCount ?? 0}
          </div>
          <div className="text-[11px] text-deep-graphite/65">
            <Clock className="w-3 h-3 inline mr-1" />
            {formatTs(hardware.lastSuccessfulUploadAt)}
          </div>
        </div>

        {/* 10. Last Upload Failure / Error */}
        <div
          className={`p-3.5 rounded-xl border space-y-1.5 ${
            hasFailure
              ? 'bg-amber-500/5 border-amber-500/30'
              : 'bg-warm-ivory/80 border-bomb-beige/60'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] text-deep-graphite/65">
            <span className="flex items-center gap-1.5 uppercase font-semibold">
              {hasFailure ? (
                <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-safe-green shrink-0" />
              )}
              Last Upload Error
            </span>
          </div>
          <div className="font-bold text-deep-graphite break-words">
            {hardware.lastUploadError || 'None recorded'}
          </div>
          <div className="text-[11px] text-deep-graphite/65">
            {hardware.lastUploadFailureAt ? `At ${formatTs(hardware.lastUploadFailureAt)}` : 'Link healthy'}
          </div>
        </div>
      </div>
    </section>
  );
};
