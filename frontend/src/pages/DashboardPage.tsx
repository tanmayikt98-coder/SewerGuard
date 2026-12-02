import React from 'react';
import {
  Flame,
  Wind,
  Waves,
  Footprints,
  CreditCard,
  KeyRound,
  Fan,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  ArrowRight,
  TrendingUp,
  Clock,
  CheckCircle2,
  XCircle,
  Activity,
  Thermometer,
  Info,
  Play,
  Square,
  BellRing,
  WifiOff,
  Cpu,
} from 'lucide-react';
import { useSewer } from '../context/SewerContext';
import { StatCard } from '../components/common/StatCard';
import { Badge } from '../components/common/Badge';
import { ManholeVisualizer } from '../components/manhole/ManholeVisualizer';
import { DeviceDiagnosticsPanel } from '../components/diagnostics/DeviceDiagnosticsPanel';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';

export const DashboardPage: React.FC<{ onNavigate: (page: any) => void }> = ({ onNavigate }) => {
  const {
    systemStatus,
    gas,
    water,
    climate,
    hazard,
    hardware,
    dataMode,
    backendState,
    workerMovement,
    lastScan,
    entryAuth,
    fan,
    alerts,
    history,
    simulatorRunning,
    startSimulator,
    stopSimulator,
    exitSimulatorMode,
  } = useSewer();

  const statusConfig = {
    SECURE: {
      label: 'SYSTEM SECURE',
      sub: 'All connected sensors within configured safety limits',
      variant: 'safe' as const,
      icon: ShieldCheck,
    },
    ENTRY_GRANTED: {
      label: 'ENTRY AUTHORIZED',
      sub: 'Active underground inspection with verified hardware & RFID badge',
      variant: 'cobalt' as const,
      icon: ShieldCheck,
    },
    WARNING: {
      label: 'ELEVATED RISK / CAUTION',
      sub: 'Warning threshold or offline/degraded sensor detected',
      variant: 'warning' as const,
      icon: AlertTriangle,
    },
    CRITICAL: {
      label: 'CRITICAL EMERGENCY',
      sub: 'Hazard detected! Evacuate personnel immediately',
      variant: 'danger' as const,
      icon: ShieldAlert,
    },
    EVACUATE: {
      label: 'EVACUATION PROTOCOL',
      sub: 'Critical local hardware emergency active!',
      variant: 'danger' as const,
      icon: ShieldAlert,
    },
  }[systemStatus];

  const StatusIcon = statusConfig.icon;
  const hazardVariant = hazard.overall_status === 'DANGER' ? 'danger' : hazard.overall_status === 'CAUTION' ? 'warning' : 'safe';
  const isEmergency = dataMode !== 'SIMULATOR'
    ? hardware.deviceOnline && (hardware.safetyStatus === 'DANGER' || hardware.fallDetected || hardware.gasDanger || hardware.waterDanger)
    : hazard.overall_status === 'DANGER' || systemStatus === 'CRITICAL' || systemStatus === 'EVACUATE';

  const latestTsText = dataMode === 'SIMULATOR'
    ? (climate.recordedAt ? new Date(climate.recordedAt).toLocaleString() : 'Simulator Active')
    : (hardware.recordedAt ? new Date(hardware.recordedAt).toLocaleString() : 'No hardware packet received yet');

  return (
    <div className="space-y-6">
      {/* 0. PROMINENT EMERGENCY WARNING BANNER (When hardware or sim DANGER is active) */}
      {isEmergency && (
        <div className="rounded-2xl border-2 border-emergency-red bg-emergency-red text-white p-5 shadow-lg animate-pulse">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <BellRing className="w-7 h-7 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-mono uppercase tracking-widest text-white/80 font-bold">
                  {dataMode === 'SIMULATOR' ? 'SIMULATOR EMERGENCY ACTIVE' : 'REAL HARDWARE EMERGENCY ALERT'}
                </div>
                <h3 className="text-xl font-extrabold editorial-header">
                  DANGER: {dataMode === 'SIMULATOR' ? hazard.summary_messages.join(' ') : (hardware.statusReason || 'Critical Safety Threshold Exceeded')}
                </h3>
                {dataMode !== 'SIMULATOR' && (
                  <p className="text-xs font-mono text-white/90 mt-1">
                    CO Raw: {hardware.coRaw ?? '--'} | Methane Raw: {hardware.methaneRaw ?? '--'} | W1: {hardware.water1Online && hardware.water1Cm !== null ? `${hardware.water1Cm.toFixed(1)}cm` : 'OFFLINE'} | W2: {hardware.water2Online && hardware.water2Cm !== null ? `${hardware.water2Cm.toFixed(1)}cm` : 'OFFLINE'} | Buzzer: {hardware.buzzerOn ? 'ON' : 'OFF'} | Fan Relay: {hardware.fanOn ? 'ON' : 'OFF'}
                  </p>
                )}
              </div>
            </div>
            <button
              onClick={() => onNavigate('emergency-alerts')}
              className="px-4 py-2 rounded-xl bg-white text-emergency-red font-mono text-xs font-bold shrink-0 shadow"
            >
              View Emergency Log
            </button>
          </div>
        </div>
      )}

      {/* 0B. DEVICE OFFLINE / SENSOR ERROR NOTICE */}
      {dataMode === 'HARDWARE_OFFLINE' && (
        <div className="rounded-2xl border border-amber-500/50 bg-amber-500/10 text-amber-950 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <WifiOff className="w-5 h-5 text-amber-700 shrink-0" />
            <div className="text-xs font-mono">
              <span className="font-bold uppercase tracking-wider">ESP32 DEVICE OFFLINE:</span>{' '}
              No hardware reading received in the last 15 seconds. Local ESP32 safety continues underground independently of the website.
              {hardware.recordedAt && (
                <span className="block text-[11px] text-amber-900/80 mt-0.5">
                  Last known hardware reading: {new Date(hardware.recordedAt).toLocaleString()}
                </span>
              )}
            </div>
          </div>
          <Badge variant="warning" size="sm">DEVICE OFFLINE</Badge>
        </div>
      )}

      {dataMode === 'HARDWARE_LIVE' && hardware.sensorFault && (
        <div className="rounded-2xl border border-amber-500/60 bg-amber-500/10 text-amber-950 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
            <div className="text-xs font-mono">
              <span className="font-bold uppercase tracking-wider">SENSOR ERROR DETECTED:</span>{' '}
              {hardware.statusReason || 'One or more sensors are offline, disconnected, or reporting out-of-range values.'}
            </div>
          </div>
          <Badge variant="warning" size="sm">SENSOR ERROR</Badge>
        </div>
      )}

      {/* 1. HERO SYSTEM STATUS & HAZARD CLASSIFICATION BANNER */}
      <div
        className={`rounded-2xl border p-6 transition-all duration-300 shadow-sm ${
          isEmergency
            ? 'bg-emergency-red/10 border-emergency-red/50 text-emergency-red-dark'
            : hazard.overall_status === 'CAUTION' || systemStatus === 'WARNING'
            ? 'bg-amber-500/10 border-amber-500/40 text-amber-900'
            : 'bg-white border-bomb-beige/80 text-deep-graphite'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div
              className={`p-3.5 rounded-2xl ${
                isEmergency
                  ? 'bg-emergency-red text-white animate-pulse'
                  : hazard.overall_status === 'CAUTION' || systemStatus === 'WARNING'
                  ? 'bg-amber-500 text-white'
                  : 'bg-cobalt text-white'
              }`}
            >
              <StatusIcon className="w-8 h-8" />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="text-xs font-mono tracking-widest text-deep-graphite/60 uppercase">
                  {dataMode === 'SIMULATOR' ? 'SIMULATOR BENCH' : `NODE: ${hardware.deviceId}`}
                </span>
                <Badge variant={backendState.deviceOnline ? 'safe' : 'danger'} size="sm" dot>
                  {backendState.deviceOnline ? 'DEVICE ONLINE' : 'DEVICE OFFLINE'}
                </Badge>
                <Badge variant={dataMode === 'SIMULATOR' ? 'warning' : dataMode === 'HARDWARE_LIVE' ? 'cobalt' : 'sand'} size="sm">
                  {dataMode === 'SIMULATOR' ? 'SIMULATOR DATA' : dataMode === 'HARDWARE_LIVE' ? 'LIVE HARDWARE DATA' : 'DEVICE OFFLINE'}
                </Badge>
                {dataMode === 'HARDWARE_LIVE' && hardware.sensorFault && (
                  <Badge variant="warning" size="sm">
                    SENSOR ERROR
                  </Badge>
                )}
                <Badge variant={hazardVariant} size="sm">
                  STATUS: {dataMode === 'SIMULATOR' ? hazard.overall_status : (hardware.safetyStatus || hazard.overall_status)}
                </Badge>
              </div>
              <h2 className="text-2xl lg:text-3xl font-extrabold editorial-header tracking-tight text-deep-graphite">
                {isEmergency
                  ? 'CRITICAL HAZARD DETECTED'
                  : dataMode === 'HARDWARE_OFFLINE'
                  ? 'AWAITING ESP32 HARDWARE CONNECTION'
                  : hazard.overall_status === 'CAUTION'
                  ? 'SYSTEM CAUTION ADVISORY'
                  : statusConfig.label}
              </h2>
              <p className="text-xs font-mono text-deep-graphite/70 mt-1 max-w-2xl">
                {hazard.summary_messages.join(' ')}
              </p>
              <p className="text-[11px] font-mono text-deep-graphite/60 mt-1 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-cobalt" />
                <span>Latest reading timestamp: {latestTsText}</span>
                {dataMode === 'HARDWARE_LIVE' && hardware.wifiRssi !== null && (
                  <span className="ml-2">| Wi-Fi RSSI: {hardware.wifiRssi} dBm</span>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {dataMode === 'SIMULATOR' ? (
              <button
                onClick={exitSimulatorMode}
                className="px-3.5 py-2.5 rounded-xl bg-cobalt hover:bg-cobalt-light text-white text-xs font-mono font-bold flex items-center gap-1.5 shadow-sm transition-all"
              >
                <Cpu className="w-3.5 h-3.5" />
                <span>Live Hardware</span>
              </button>
            ) : simulatorRunning ? (
              <button
                onClick={() => stopSimulator()}
                className="px-3.5 py-2.5 rounded-xl bg-emergency-red hover:bg-emergency-red/80 text-white text-xs font-mono font-bold flex items-center gap-1.5 shadow-sm transition-all"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop Sim</span>
              </button>
            ) : (
              <button
                onClick={() => startSimulator('normal')}
                className="px-3.5 py-2.5 rounded-xl bg-safe-green hover:bg-safe-green/80 text-white text-xs font-mono font-bold flex items-center gap-1.5 shadow-sm transition-all"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Start Sim</span>
              </button>
            )}

            <button
              onClick={() => onNavigate('live-monitoring')}
              className="px-4 py-2.5 rounded-xl bg-cobalt hover:bg-cobalt-light text-white text-xs font-mono font-semibold flex items-center gap-1.5 shadow-sm transition-all"
            >
              <span>View Telemetry</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onNavigate('entry-authorization')}
              className="px-4 py-2.5 rounded-xl border border-bomb-beige bg-white hover:bg-bomb-beige/30 text-deep-graphite text-xs font-mono font-semibold transition-all"
            >
              <span>Entry Check</span>
            </button>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-current/15 flex items-center gap-2 text-[11px] font-mono text-deep-graphite/70">
          <Info className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong className="text-deep-graphite font-semibold">SAFETY CONTRACT:</strong> {hazard.disclaimer}
          </span>
        </div>
      </div>

      {/* 2. PRIMARY TELEMETRY SENSOR GRID */}
      {dataMode === 'SIMULATOR' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
          <StatCard
            label="Carbon Monoxide (CO)"
            value={gas.co ?? '--'}
            unit="ppm"
            sensorId="SIM-MQ7"
            dataSource="SIMULATED"
            icon={Flame}
            status={hazard.co_status === 'DANGER' ? 'danger' : hazard.co_status === 'CAUTION' ? 'warning' : 'safe'}
            badgeText={hazard.co_status}
            subValue="Safe <35 | Danger >100 ppm"
          />
          <StatCard
            label="Hydrogen Sulfide (H₂S)"
            value={gas.h2s ?? '--'}
            unit="ppm"
            sensorId="SIM-H2S"
            dataSource="SIMULATED"
            icon={Wind}
            status={hazard.h2s_status === 'DANGER' ? 'danger' : hazard.h2s_status === 'CAUTION' ? 'warning' : 'safe'}
            badgeText={hazard.h2s_status}
            subValue="Simulator only"
          />
          <StatCard
            label="Methane (CH₄)"
            value={gas.methaneLelPct !== null ? `${gas.methaneLelPct}%` : '--'}
            unit="LEL"
            sensorId="SIM-MQ4"
            dataSource="SIMULATED"
            icon={Activity}
            status={hazard.methane_status === 'DANGER' ? 'danger' : hazard.methane_status === 'CAUTION' ? 'warning' : 'safe'}
            badgeText={hazard.methane_status}
            subValue={`${gas.methane ?? '--'} ppm (Simulated)`}
          />
          <StatCard
            label="Oxygen (O₂ Vol)"
            value={gas.oxygen !== null ? `${gas.oxygen}%` : '--'}
            unit=""
            sensorId="SIM-O2"
            dataSource="SIMULATED"
            icon={Activity}
            status={hazard.oxygen_status === 'DANGER' ? 'danger' : hazard.oxygen_status === 'CAUTION' ? 'warning' : 'safe'}
            badgeText={hazard.oxygen_status}
            subValue="Simulator only (No O₂ sensor)"
          />
          <StatCard
            label="Water Clearance"
            value={water.distanceCm ?? '--'}
            unit="cm"
            sensorId="SIM-SONAR"
            dataSource="SIMULATED"
            icon={Waves}
            status={hazard.water_status === 'DANGER' ? 'danger' : hazard.water_status === 'CAUTION' ? 'warning' : 'safe'}
            badgeText={hazard.water_status}
            subValue={`Depth: ${water.waterDepthCm ?? '--'} cm`}
          />
          <StatCard
            label="Simulated Climate"
            value={climate.temperatureC !== null ? `${climate.temperatureC}°C` : '--'}
            unit=""
            sensorId="SIM-CLIM"
            dataSource="SIMULATED"
            icon={Thermometer}
            status="safe"
            badgeText="DEMO"
            subValue={`Humidity: ${climate.humidityPct ?? '--'}%`}
          />
          <StatCard
            label="Worker Motion"
            value={workerMovement.fallDetected ? 'FALL' : workerMovement.isMoving ? 'ACTIVE' : 'STILL'}
            unit=""
            sensorId="SIM-IMU"
            dataSource="SIMULATED"
            icon={Footprints}
            status={workerMovement.fallDetected ? 'danger' : 'safe'}
            badgeText={workerMovement.posture}
            subValue="Simulator mode"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
          {/* CO Sensor MQ-7 (Raw ADC) */}
          <StatCard
            label="CO Gas (MQ-7)"
            value={gas.coRaw !== null ? gas.coRaw : '--'}
            unit="ADC"
            sensorId="GPIO34"
            dataSource={gas.dataSource}
            icon={Flame}
            status={
              !hardware.deviceOnline
                ? 'neutral'
                : hazard.co_status === 'DANGER'
                ? 'danger'
                : hazard.co_status === 'CAUTION' || (gas.coRaw ?? 0) <= 10
                ? 'warning'
                : 'safe'
            }
            badgeText={
              !hardware.deviceOnline
                ? 'OFFLINE'
                : (gas.coRaw ?? 0) <= 10
                ? 'SENSOR ERROR'
                : hazard.co_status
            }
            subValue={`${gas.coMv ?? '--'} mV | Raw 0-4095 (Not ppm)`}
          />

          {/* Methane Sensor MQ-4 (Raw ADC) */}
          <StatCard
            label="Methane (MQ-4)"
            value={gas.methaneRaw !== null ? gas.methaneRaw : '--'}
            unit="ADC"
            sensorId="GPIO35"
            dataSource={gas.dataSource}
            icon={Activity}
            status={
              !hardware.deviceOnline
                ? 'neutral'
                : hazard.methane_status === 'DANGER'
                ? 'danger'
                : hazard.methane_status === 'CAUTION' || (gas.methaneRaw ?? 0) <= 10
                ? 'warning'
                : 'safe'
            }
            badgeText={
              !hardware.deviceOnline
                ? 'OFFLINE'
                : (gas.methaneRaw ?? 0) <= 10
                ? 'SENSOR ERROR'
                : hazard.methane_status
            }
            subValue={`${gas.methaneMv ?? '--'} mV | Raw 0-4095 (Not ppm)`}
          />

          {/* Ultrasonic #1 JSN-SR04T */}
          <StatCard
            label="Water Sensor #1"
            value={water.water1Online && water.water1Cm !== null ? water.water1Cm.toFixed(1) : '--'}
            unit="cm"
            sensorId="JSN1-16/17"
            dataSource={water.dataSource}
            icon={Waves}
            status={
              !hardware.deviceOnline || !water.water1Online
                ? 'warning'
                : (water.water1Cm ?? 999) < 23
                ? 'danger'
                : (water.water1Cm ?? 999) < 35
                ? 'warning'
                : 'safe'
            }
            badgeText={!hardware.deviceOnline ? 'OFFLINE' : water.water1Online ? 'ONLINE' : 'SENSOR OFF'}
            subValue={`Clearance | Danger <23 cm`}
          />

          {/* Ultrasonic #2 JSN-SR04T */}
          <StatCard
            label="Water Sensor #2"
            value={water.water2Online && water.water2Cm !== null ? water.water2Cm.toFixed(1) : '--'}
            unit="cm"
            sensorId="JSN2-25/26"
            dataSource={water.dataSource}
            icon={Waves}
            status={
              !hardware.deviceOnline || !water.water2Online
                ? 'warning'
                : (water.water2Cm ?? 999) < 23
                ? 'danger'
                : (water.water2Cm ?? 999) < 35
                ? 'warning'
                : 'safe'
            }
            badgeText={!hardware.deviceOnline ? 'OFFLINE' : water.water2Online ? 'ONLINE' : 'SENSOR OFF'}
            subValue={`Clearance | Danger <23 cm`}
          />

          {/* IMU Fall & Motion */}
          <StatCard
            label="IMU & Fall Status"
            value={
              !hardware.deviceOnline
                ? '--'
                : hardware.fallDetected
                ? 'FALL'
                : hardware.mpuOnline
                ? 'OK'
                : 'OFFLINE'
            }
            unit=""
            sensorId="MPU-33/22"
            dataSource={workerMovement.dataSource}
            icon={Footprints}
            status={
              !hardware.deviceOnline
                ? 'neutral'
                : hardware.fallDetected
                ? 'danger'
                : hardware.mpuOnline
                ? 'safe'
                : 'warning'
            }
            badgeText={hardware.fallDetected ? 'DANGER' : hardware.mpuOnline ? 'ONLINE' : 'OFFLINE'}
            subValue={`|a|=${hardware.accelMagnitude?.toFixed(2) ?? '--'} m/s² (${hardware.imuChip || 'IMU'})`}
          />

          {/* Buzzer & Fan Relay */}
          <StatCard
            label="Safety Actuators"
            value={hardware.deviceOnline ? (hardware.buzzerOn ? 'SIREN ON' : 'QUIET') : '--'}
            unit=""
            sensorId="GPIO32/27"
            dataSource={gas.dataSource}
            icon={BellRing}
            status={!hardware.deviceOnline ? 'neutral' : hardware.buzzerOn ? 'danger' : hardware.fanOn ? 'warning' : 'safe'}
            badgeText={`FAN ${hardware.fanOn ? 'ON' : 'OFF'}`}
            subValue={`LED: ${hardware.ledState || '--'} | Relay GPIO27`}
          />

          {/* Unavailable Sensors Honest Card */}
          <StatCard
            label="O₂ / Temp / RH"
            value="N/A"
            unit=""
            sensorId="NO-SENSOR"
            dataSource={gas.dataSource}
            icon={Thermometer}
            status="neutral"
            badgeText="NOT FITTED"
            subValue={`No O₂/DHT22 | IMU Die: ${hardware.imuTempC !== null ? `${hardware.imuTempC.toFixed(1)}°C` : '--'}`}
          />
        </div>
      )}

      {/* 2B. BROWSER-ACCESSIBLE ESP32 CLOUD & WI-FI DIAGNOSTICS */}
      <DeviceDiagnosticsPanel />

      {/* 3. CENTRAL SHAFT VISUALIZER & RFID / FAN DUAL COLUMN */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8">
          <ManholeVisualizer />
        </div>

        <div className="lg:col-span-4 space-y-4">
          {/* RFID Scan Information Card */}
          <div className="bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3 border-b border-bomb-beige/40 pb-2.5">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-cobalt" />
                <h4 className="text-xs font-mono uppercase font-bold tracking-wider text-deep-graphite">
                  Worker RFID Status
                </h4>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className={`text-[9px] font-mono px-1.5 py-0.5 rounded uppercase font-semibold ${
                    hardware.rfidOnline
                      ? 'bg-safe-green/15 text-safe-green border border-safe-green/30'
                      : 'bg-amber-500/15 text-amber-700 border border-amber-500/30'
                  }`}
                >
                  {hardware.rfidOnline ? 'MFRC522 ONLINE' : 'MFRC522'}
                </span>
              </div>
            </div>

            <div className="mb-3 p-2.5 rounded-xl bg-cobalt/10 border border-cobalt/30 text-xs font-mono">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-cobalt font-bold uppercase">Worker Presence</span>
                <Badge variant={hardware.workerPresent ? 'safe' : 'sand'} size="sm">
                  {hardware.workerPresent ? 'PRESENT' : 'NONE'}
                </Badge>
              </div>
              <div className="font-bold text-deep-graphite mt-1">
                {hardware.workerPresent && hardware.workerUid && hardware.workerUid !== 'NONE'
                  ? `${entryAuth.authorizedWorker?.name || 'Tag Detected'} (UID: ${hardware.workerUid})`
                  : 'No worker badge currently checked in'}
              </div>
            </div>

            {lastScan ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm ${
                      lastScan.success
                        ? 'bg-safe-green/15 text-safe-green border border-safe-green/30'
                        : 'bg-emergency-red/15 text-emergency-red border border-emergency-red/30'
                    }`}
                  >
                    {lastScan.success ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
                  </div>
                  <div>
                    <h5 className="font-bold text-sm text-deep-graphite">
                      {lastScan.worker ? lastScan.worker.name : 'Unknown Card'}
                    </h5>
                    <p className="text-[11px] font-mono text-deep-graphite/60">
                      UID: {lastScan.scannedUid}
                    </p>
                  </div>
                </div>

                <div className="bg-warm-ivory p-3 rounded-xl border border-bomb-beige/50 text-xs font-mono">
                  <div className="text-[10px] text-deep-graphite/50 mb-0.5">SCAN RESULT:</div>
                  <div className={lastScan.success ? 'text-safe-green font-semibold' : 'text-emergency-red font-semibold'}>
                    {lastScan.message}
                  </div>
                  <div className="text-[10px] text-deep-graphite/50 mt-1 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>Scanned at {lastScan.timestamp}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-6 text-center text-xs font-mono text-deep-graphite/50">
                Awaiting physical RFID badge scan on MFRC522...
              </div>
            )}
          </div>

          {/* Entry Authorization Status Card */}
          <div className="bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3 border-b border-bomb-beige/40 pb-2.5">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-cobalt" />
                <h4 className="text-xs font-mono uppercase font-bold tracking-wider text-deep-graphite">
                  Safety Interlock Summary
                </h4>
              </div>
              <Badge
                variant={
                  entryAuth.status === 'AUTHORIZED'
                    ? 'safe'
                    : entryAuth.status === 'DENIED' || entryAuth.status === 'EMERGENCY_LOCKDOWN' || entryAuth.status === 'LOCKED'
                    ? 'danger'
                    : 'warning'
                }
                size="sm"
              >
                {entryAuth.status}
              </Badge>
            </div>

            <div className="space-y-2 text-xs font-mono">
              <div className="flex items-center justify-between py-1 border-b border-bomb-beige/30">
                <span className="text-deep-graphite/70">Device Link</span>
                <span className={backendState.deviceOnline ? 'text-safe-green font-bold' : 'text-emergency-red font-bold'}>
                  {backendState.deviceOnline ? 'DEVICE ONLINE' : 'DEVICE OFFLINE'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-bomb-beige/30">
                <span className="text-deep-graphite/70">Sensor Validity</span>
                <span className={!backendState.deviceOnline ? 'text-deep-graphite/60' : hardware.sensorFault ? 'text-amber-700 font-bold' : 'text-safe-green font-bold'}>
                  {!backendState.deviceOnline
                    ? 'OFFLINE'
                    : `Gas:${hardware.gasSensorsValid !== false ? 'OK' : 'ERR'} | W1:${hardware.water1Online ? 'OK' : 'ERR'} | W2:${hardware.water2Online ? 'OK' : 'ERR'}`}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-bomb-beige/30">
                <span className="text-deep-graphite/70">Water Clearance</span>
                <span className={water.distanceCm !== null && water.distanceCm >= 35 ? 'text-safe-green' : 'text-amber-700'}>
                  {water.distanceCm !== null ? `${water.distanceCm} cm` : 'OFFLINE'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-bomb-beige/30">
                <span className="text-deep-graphite/70">Buzzer (GPIO 32)</span>
                <span className={hardware.buzzerOn ? 'text-emergency-red font-bold' : 'text-safe-green'}>
                  {hardware.buzzerOn ? 'ACTIVE (ALARM)' : 'OFF'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-deep-graphite/70">Exhaust Fan (GPIO 27)</span>
                <span className={fan.exhaustActive ? 'text-cobalt font-bold' : 'text-deep-graphite/70'}>
                  {fan.exhaustActive ? 'ON (RUNNING)' : 'OFF'}
                </span>
              </div>
            </div>

            <div className="mt-3 p-2.5 rounded-xl text-[11px] font-mono border bg-warm-ivory border-bomb-beige/60 text-deep-graphite/80">
              {entryAuth.safetyNotice}
            </div>
          </div>

          {/* Fan & Ventilation Quick Card */}
          <div className="bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3 border-b border-bomb-beige/40 pb-2.5">
              <div className="flex items-center gap-2">
                <Fan className={`w-4 h-4 text-cobalt ${fan.exhaustActive ? 'animate-spin' : ''}`} />
                <h4 className="text-xs font-mono uppercase font-bold tracking-wider text-deep-graphite">
                  12V Exhaust Fan Relay
                </h4>
              </div>
              <span
                className={`text-[9px] font-mono px-1.5 py-0.5 rounded border font-semibold ${
                  fan.isPhysical
                    ? 'bg-safe-green/15 text-safe-green border-safe-green/30'
                    : 'bg-amber-500/15 text-amber-800 border-amber-500/30'
                }`}
              >
                {fan.isPhysical ? 'PHYSICAL HARDWARE' : 'OFFLINE / SOFTWARE'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs font-mono">
              <div className="bg-warm-ivory p-2.5 rounded-xl border border-bomb-beige/50">
                <div className="text-[10px] text-deep-graphite/50">RELAY STATE</div>
                <div className={`text-lg font-bold ${fan.exhaustActive ? 'text-safe-green' : 'text-deep-graphite'}`}>
                  {fan.exhaustActive ? 'ON' : 'OFF'}
                </div>
              </div>
              <div className="bg-warm-ivory p-2.5 rounded-xl border border-bomb-beige/50">
                <div className="text-[10px] text-deep-graphite/50">RGB LED (13/14/4)</div>
                <div className="text-lg font-bold flex items-center gap-1.5 text-deep-graphite">
                  <span
                    className={`w-3 h-3 rounded-full inline-block ${
                      hardware.ledState === 'RED'
                        ? 'bg-emergency-red'
                        : hardware.ledState === 'YELLOW'
                        ? 'bg-amber-400'
                        : hardware.ledState === 'FAULT'
                        ? 'bg-purple-500'
                        : hardware.ledState === 'GREEN'
                        ? 'bg-safe-green'
                        : hardware.ledState === 'BLUE'
                        ? 'bg-cobalt'
                        : 'bg-gray-400'
                    }`}
                  />
                  <span>{hardware.ledState || '--'}</span>
                </div>
              </div>
            </div>

            <div className="mt-2.5 p-2 rounded-lg bg-warm-ivory border border-bomb-beige/60 text-[10px] font-mono text-deep-graphite/70">
              {fan.hardwareNote}
            </div>
          </div>
        </div>
      </div>

      {/* 4. REAL-TIME MINI TRENDS & EMERGENCY ALERTS HISTORY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-cobalt" />
                <span>
                  {dataMode === 'SIMULATOR'
                    ? 'Simulated Gas Telemetry (PPM)'
                    : 'Live Hardware Gas ADC & Water Trend'}
                </span>
              </h3>
              <p className="text-xs font-mono text-deep-graphite/50">
                {dataMode === 'SIMULATOR'
                  ? 'Demonstration simulator trend buffer'
                  : 'Filtered hardware-only stream from /api/sensors/history?source=hardware'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
              {dataMode === 'SIMULATOR' ? (
                <>
                  <span className="flex items-center gap-1.5 text-cobalt">
                    <span className="w-2.5 h-2.5 rounded-full bg-cobalt" /> CO (ppm)
                  </span>
                  <span className="flex items-center gap-1.5 text-emergency-red">
                    <span className="w-2.5 h-2.5 rounded-full bg-emergency-red" /> CH₄ (ppm)
                  </span>
                </>
              ) : (
                <>
                  <span className="flex items-center gap-1.5 text-cobalt">
                    <span className="w-2.5 h-2.5 rounded-full bg-cobalt" /> MQ-7 CO (ADC)
                  </span>
                  <span className="flex items-center gap-1.5 text-emergency-red">
                    <span className="w-2.5 h-2.5 rounded-full bg-emergency-red" /> MQ-4 CH₄ (ADC)
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="h-48 w-full">
            {history.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs font-mono text-deep-graphite/50 bg-warm-ivory/40 rounded-xl border border-bomb-beige/40">
                No hardware telemetry samples recorded yet. Connect ESP32 to stream live readings.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={history} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="coGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2346C7" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#2346C7" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="ch4Grad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#D64545" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#D64545" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="time" stroke="#252A35" opacity={0.4} tick={{ fontSize: 10, fontFamily: 'monospace' }} />
                  <YAxis stroke="#252A35" opacity={0.4} tick={{ fontSize: 10, fontFamily: 'monospace' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#252A35',
                      color: '#F5F0E6',
                      borderRadius: '8px',
                      border: '1px solid #E8D5B5',
                      fontSize: '11px',
                      fontFamily: 'monospace',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey={dataMode === 'SIMULATOR' ? 'co' : 'coRaw'}
                    name={dataMode === 'SIMULATOR' ? 'CO (ppm)' : 'CO Raw ADC'}
                    stroke="#2346C7"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#coGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey={dataMode === 'SIMULATOR' ? 'methane' : 'methaneRaw'}
                    name={dataMode === 'SIMULATOR' ? 'CH4 (ppm)' : 'Methane Raw ADC'}
                    stroke="#D64545"
                    strokeWidth={1.5}
                    fillOpacity={1}
                    fill="url(#ch4Grad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Emergency Alert History */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3 border-b border-bomb-beige/40 pb-2.5">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-emergency-red" />
                <h3 className="text-xs font-mono uppercase font-bold tracking-wider text-deep-graphite">
                  Emergency Alert History
                </h3>
              </div>
              <button
                onClick={() => onNavigate('emergency-alerts')}
                className="text-xs font-mono text-cobalt hover:underline"
              >
                View All ({alerts.length})
              </button>
            </div>

            <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
              {alerts.length === 0 ? (
                <div className="py-8 text-center text-xs font-mono text-deep-graphite/40">
                  No active or past emergency incidents logged.
                </div>
              ) : (
                alerts.slice(0, 4).map((alert) => (
                  <div
                    key={alert.id}
                    className={`p-3 rounded-xl border text-xs font-mono transition-all ${
                      alert.severity === 'CRITICAL'
                        ? 'bg-emergency-red/5 border-emergency-red/30 text-emergency-red-dark'
                        : 'bg-warm-ivory border-bomb-beige/60 text-deep-graphite'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1 gap-2">
                      <span className="font-bold flex items-center gap-1.5 truncate">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            alert.severity === 'CRITICAL' ? 'bg-emergency-red' : 'bg-amber-500'
                          }`}
                        />
                        {alert.title}
                      </span>
                      <span className="text-[10px] text-deep-graphite/50 shrink-0">{alert.timestamp}</span>
                    </div>
                    <p className="text-[11px] text-deep-graphite/70 line-clamp-2">{alert.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-bomb-beige/40 mt-3 flex items-center justify-between text-xs font-mono text-deep-graphite/60">
            <span>Local ESP32 Safety: Independent</span>
            <span className="text-safe-green font-bold">Auto-Sync Ready</span>
          </div>
        </div>
      </div>
    </div>
  );
};
