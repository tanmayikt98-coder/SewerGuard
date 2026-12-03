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
  Wifi,
  WifiOff,
  Cpu,
  Server,
  Users,
} from 'lucide-react';
import { useSewer } from '../context/SewerContext';
import { StatCard, type CardSafetyStatus } from '../components/common/StatCard';
import { Badge, type BadgeVariant } from '../components/common/Badge';
import { ManholeVisualizer } from '../components/manhole/ManholeVisualizer';
import { DeviceDiagnosticsPanel } from '../components/diagnostics/DeviceDiagnosticsPanel';
import { calculateWaterLevelPct, classifyWaterSensorState } from '../utils/waterLevel';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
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
    rfidWorkers,
    workerScans,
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

  const w1Pct = calculateWaterLevelPct(water.water1Cm, water.water1Online);
  const w2Pct = calculateWaterLevelPct(water.water2Cm, water.water2Online);
  const w1Tier = classifyWaterSensorState(water.water1Cm, water.water1Online);
  const w2Tier = classifyWaterSensorState(water.water2Cm, water.water2Online);

  const isCritical =
    dataMode === 'SIMULATOR'
      ? systemStatus === 'CRITICAL'
      : hardware.deviceOnline &&
        (Boolean(hardware.statusReason?.includes('CRITICAL')) ||
          hardware.fallDetected ||
          hardware.workerEmergency ||
          (hardware.coRaw ?? 0) >= 3400 ||
          (hardware.methaneRaw ?? 0) >= 3400 ||
          w1Tier === 'CRITICAL' ||
          w2Tier === 'CRITICAL');

  const isEmergency =
    dataMode !== 'SIMULATOR'
      ? hardware.deviceOnline &&
        (isCritical ||
          hardware.safetyStatus === 'DANGER' ||
          hardware.fallDetected ||
          hardware.gasDanger ||
          hardware.waterDanger)
      : hazard.overall_status === 'DANGER' || systemStatus === 'CRITICAL' || systemStatus === 'EVACUATE';

  const displaySafetyLabel =
    dataMode === 'HARDWARE_OFFLINE'
      ? 'OFFLINE'
      : isCritical
      ? 'CRITICAL'
      : dataMode === 'SIMULATOR'
      ? hazard.overall_status
      : hardware.safetyStatus || hazard.overall_status;

  const safetyVariant: BadgeVariant =
    displaySafetyLabel === 'CRITICAL'
      ? 'critical'
      : displaySafetyLabel === 'DANGER'
      ? 'danger'
      : displaySafetyLabel === 'CAUTION'
      ? 'warning'
      : displaySafetyLabel === 'SAFE'
      ? 'safe'
      : 'offline';

  const latestTsText =
    dataMode === 'SIMULATOR'
      ? climate.recordedAt
        ? new Date(climate.recordedAt).toLocaleString()
        : 'Simulator Active'
      : hardware.recordedAt
      ? new Date(hardware.recordedAt).toLocaleString()
      : 'Awaiting first ESP32 reading';

  const mapWaterCardStatus = (tier: ReturnType<typeof classifyWaterSensorState>): CardSafetyStatus => {
    if (!hardware.deviceOnline || tier === 'OFFLINE') return 'offline';
    if (tier === 'CRITICAL') return 'critical';
    if (tier === 'DANGER') return 'danger';
    if (tier === 'CAUTION') return 'warning';
    return 'safe';
  };

  const mapGasCardStatus = (raw: number | null, simTier: string): CardSafetyStatus => {
    if (dataMode === 'SIMULATOR') {
      return simTier === 'DANGER' ? 'danger' : simTier === 'CAUTION' ? 'warning' : 'safe';
    }
    if (!hardware.deviceOnline) return 'offline';
    if (raw === null || raw <= 10) return 'warning';
    if (raw >= 3400) return 'critical';
    if (raw >= 3000 || simTier === 'DANGER') return 'danger';
    if (raw >= 2000 || simTier === 'CAUTION') return 'warning';
    return 'safe';
  };

  const unresolvedAlerts = alerts.filter((a) => !a.resolved);

  return (
    <div className="space-y-8">
      {/* ACTIVE EMERGENCY ALERT BANNER */}
      {isEmergency && (
        <div
          className={`rounded-2xl border-2 p-5 shadow-lg ${
            isCritical
              ? 'bg-red-700 border-red-900 text-white'
              : 'bg-emergency-red border-emergency-red-dark text-white'
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <BellRing className="w-7 h-7 shrink-0 mt-0.5 animate-bounce" />
              <div className="space-y-1">
                <div className="text-[11px] font-mono uppercase tracking-widest text-white/85 font-bold">
                  {dataMode === 'SIMULATOR'
                    ? 'SIMULATOR EMERGENCY ACTIVE'
                    : isCritical
                    ? 'REAL HARDWARE CRITICAL EMERGENCY'
                    : 'REAL HARDWARE DANGER ALERT'}
                </div>
                <h3 className="text-lg sm:text-xl font-extrabold editorial-header">
                  {dataMode === 'SIMULATOR'
                    ? hazard.summary_messages.join(' ')
                    : hardware.statusReason || 'Critical Safety Threshold Exceeded'}
                </h3>
                {dataMode !== 'SIMULATOR' && (
                  <p className="text-xs font-mono text-white/90">
                    CO Raw: {hardware.coRaw ?? '--'} | CH₄ Raw: {hardware.methaneRaw ?? '--'} | W1:{' '}
                    {hardware.water1Online && hardware.water1Cm !== null
                      ? `${hardware.water1Cm.toFixed(1)}cm (${w1Pct ?? '--'}%)`
                      : 'OFFLINE'}{' '}
                    | W2:{' '}
                    {hardware.water2Online && hardware.water2Cm !== null
                      ? `${hardware.water2Cm.toFixed(1)}cm (${w2Pct ?? '--'}%)`
                      : 'OFFLINE'}{' '}
                    | Buzzer: {hardware.buzzerOn ? 'ON' : 'OFF'} | Fan: {hardware.fanOn ? 'ON' : 'OFF'}
                  </p>
                )}
              </div>
            </div>
            <button
              onClick={() => onNavigate('emergency-alerts')}
              className="px-4 py-2.5 rounded-xl bg-white text-emergency-red font-mono text-xs font-bold shrink-0 shadow hover:bg-warm-ivory transition-colors"
            >
              Open Emergency Console
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          SECTION 1: SYSTEM OVERVIEW
         ===================================================================== */}
      <section aria-label="System Overview" className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-mono uppercase tracking-widest font-bold text-cobalt">
              Section 1 // System Overview
            </h3>
            <p className="text-xs font-mono text-deep-graphite/60">
              Real-time node health, connectivity, and centralized safety envelope
            </p>
          </div>
        </div>

        <div
          className={`rounded-2xl border p-5 sm:p-6 transition-all duration-300 shadow-sm ${
            isEmergency
              ? 'bg-emergency-red/10 border-emergency-red/50 text-deep-graphite'
              : displaySafetyLabel === 'CAUTION'
              ? 'bg-amber-500/10 border-amber-500/40 text-deep-graphite'
              : 'bg-white border-bomb-beige/80 text-deep-graphite'
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-start gap-4 min-w-0">
              <div
                className={`p-3.5 rounded-2xl shrink-0 ${
                  isCritical
                    ? 'bg-red-700 text-white'
                    : isEmergency
                    ? 'bg-emergency-red text-white'
                    : displaySafetyLabel === 'CAUTION'
                    ? 'bg-amber-500 text-white'
                    : displaySafetyLabel === 'OFFLINE'
                    ? 'bg-slate-500 text-white'
                    : 'bg-safe-green text-white'
                }`}
              >
                {isEmergency ? <ShieldAlert className="w-7 h-7" /> : <ShieldCheck className="w-7 h-7" />}
              </div>

              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono tracking-widest text-deep-graphite/65 uppercase font-semibold">
                    {dataMode === 'SIMULATOR' ? 'SIMULATOR BENCH' : `NODE: ${hardware.deviceId}`}
                  </span>
                  <Badge variant={safetyVariant} size="sm" dot>
                    SAFETY: {displaySafetyLabel}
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
                      : 'DEVICE OFFLINE'}
                  </Badge>
                  {dataMode === 'HARDWARE_LIVE' && hardware.sensorFault && (
                    <Badge variant="warning" size="sm">
                      SENSOR FAULT
                    </Badge>
                  )}
                </div>

                <h2 className="text-xl sm:text-2xl lg:text-3xl font-extrabold editorial-header tracking-tight text-deep-graphite">
                  {isCritical
                    ? 'CRITICAL EMERGENCY ACTIVE'
                    : isEmergency
                    ? 'HAZARD DANGER DETECTED'
                    : dataMode === 'HARDWARE_OFFLINE'
                    ? 'ESP32 HARDWARE OFFLINE'
                    : displaySafetyLabel === 'CAUTION'
                    ? 'SYSTEM CAUTION ADVISORY'
                    : 'ALL SYSTEMS SAFE & NOMINAL'}
                </h2>

                <p className="text-xs font-mono text-deep-graphite/75 max-w-3xl break-words">
                  {dataMode === 'HARDWARE_OFFLINE'
                    ? 'No hardware reading received in the last 15 seconds. Local ESP32 safety continues independently underground.'
                    : hazard.summary_messages.join(' ')}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {dataMode === 'SIMULATOR' ? (
                <button
                  onClick={exitSimulatorMode}
                  className="px-3.5 py-2.5 rounded-xl bg-cobalt hover:bg-cobalt-600 text-white text-xs font-mono font-bold flex items-center gap-1.5 shadow-sm transition-all"
                >
                  <Cpu className="w-3.5 h-3.5" />
                  <span>Return to Live Hardware</span>
                </button>
              ) : simulatorRunning ? (
                <button
                  onClick={() => stopSimulator()}
                  className="px-3.5 py-2.5 rounded-xl bg-emergency-red hover:bg-emergency-red-dark text-white text-xs font-mono font-bold flex items-center gap-1.5 shadow-sm transition-all"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop Sim</span>
                </button>
              ) : (
                <button
                  onClick={() => startSimulator('normal')}
                  className="px-3.5 py-2.5 rounded-xl bg-safe-green hover:bg-safe-green-dark text-white text-xs font-mono font-bold flex items-center gap-1.5 shadow-sm transition-all"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Run Demo Sim</span>
                </button>
              )}

              <button
                onClick={() => onNavigate('live-monitoring')}
                className="px-4 py-2.5 rounded-xl bg-cobalt hover:bg-cobalt-600 text-white text-xs font-mono font-semibold flex items-center gap-1.5 shadow-sm transition-all"
              >
                <span>Live Telemetry</span>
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

          {/* 5-Cell System Overview Strip */}
          <div className="mt-5 pt-4 border-t border-bomb-beige/50 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs font-mono">
            <div className="p-3 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-deep-graphite/70">
                <Cpu className="w-3.5 h-3.5 text-cobalt shrink-0" /> Device
              </span>
              <Badge variant={backendState.deviceOnline ? 'safe' : 'offline'} size="sm">
                {backendState.deviceOnline ? 'ONLINE' : 'OFFLINE'}
              </Badge>
            </div>

            <div className="p-3 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-deep-graphite/70">
                <Server className="w-3.5 h-3.5 text-cobalt shrink-0" /> Cloud API
              </span>
              <Badge variant={backendState.connected ? 'safe' : 'offline'} size="sm">
                {backendState.connected ? 'ONLINE' : 'OFFLINE'}
              </Badge>
            </div>

            <div className="p-3 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-deep-graphite/70">
                {hardware.deviceOnline && hardware.wifiConnected ? (
                  <Wifi className="w-3.5 h-3.5 text-safe-green shrink-0" />
                ) : (
                  <WifiOff className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                )}
                Wi-Fi
              </span>
              <span className="font-bold text-deep-graphite">
                {hardware.deviceOnline && hardware.wifiConnected
                  ? `${hardware.wifiRssi ?? '--'} dBm`
                  : 'OFFLINE'}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-deep-graphite/70">
                <BellRing className="w-3.5 h-3.5 text-cobalt shrink-0" /> Alerts
              </span>
              <Badge variant={unresolvedAlerts.length > 0 ? 'danger' : 'safe'} size="sm">
                {unresolvedAlerts.length} ACTIVE
              </Badge>
            </div>

            <div className="p-3 rounded-xl bg-warm-ivory/80 border border-bomb-beige/60 flex flex-col justify-center">
              <span className="text-[10px] text-deep-graphite/60 flex items-center gap-1">
                <Clock className="w-3 h-3 text-cobalt shrink-0" /> Last Updated
              </span>
              <span className="font-bold text-deep-graphite break-words mt-0.5" title={latestTsText}>
                {latestTsText}
              </span>
            </div>
          </div>

          <div className="mt-3 flex items-start gap-2 text-[11px] font-mono text-deep-graphite/70">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong className="text-deep-graphite font-semibold">SAFETY NOTICE:</strong> {hazard.disclaimer}
            </span>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: LIVE SENSOR MONITORING (Balanced 3-col Grid)
         ===================================================================== */}
      <section aria-label="Live Sensor Monitoring" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-mono uppercase tracking-widest font-bold text-cobalt">
              Section 2 // Live Sensor Monitoring
            </h3>
            <p className="text-xs font-mono text-deep-graphite/60">
              Individual sensor channels with GPIO mapping, measurement units, and calibration state
            </p>
          </div>
          <Badge variant={dataMode === 'SIMULATOR' ? 'warning' : hardware.deviceOnline ? 'safe' : 'offline'} size="sm">
            {dataMode === 'SIMULATOR' ? 'SIMULATOR STREAM' : hardware.deviceOnline ? 'HARDWARE STREAM' : 'OFFLINE'}
          </Badge>
        </div>

        {dataMode === 'SIMULATOR' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 lg:gap-5">
            <StatCard
              label="CO Sensor (Simulated MQ-7)"
              value={gas.co ?? '--'}
              unit="ppm"
              sensorId="SIM-MQ7"
              dataSource="SIMULATED"
              icon={Flame}
              status={mapGasCardStatus(null, hazard.co_status)}
              badgeText={hazard.co_status}
              calibrationStatus="SIMULATED PPM"
              subValue="Demonstration threshold: Caution >=35 ppm, Danger >100 ppm"
            />
            <StatCard
              label="Methane Sensor (Simulated MQ-4)"
              value={gas.methaneLelPct !== null ? `${gas.methaneLelPct}%` : '--'}
              unit="LEL"
              secondaryMetric={`${gas.methane ?? '--'} ppm CH₄`}
              sensorId="SIM-MQ4"
              dataSource="SIMULATED"
              icon={Activity}
              status={mapGasCardStatus(null, hazard.methane_status)}
              badgeText={hazard.methane_status}
              calibrationStatus="SIMULATED PPM"
              subValue="Demonstration threshold: Caution >=5000 ppm, Danger >10000 ppm"
            />
            <StatCard
              label="Hydrogen Sulfide (Simulated)"
              value={gas.h2s ?? '--'}
              unit="ppm"
              sensorId="SIM-H2S"
              dataSource="SIMULATED"
              icon={Wind}
              status={hazard.h2s_status === 'DANGER' ? 'danger' : hazard.h2s_status === 'CAUTION' ? 'warning' : 'safe'}
              badgeText={hazard.h2s_status}
              calibrationStatus="SIMULATOR ONLY"
              subValue="No physical H₂S sensor fitted on ESP32 hardware"
            />
            <StatCard
              label="Oxygen (Simulated O₂)"
              value={gas.oxygen !== null ? `${gas.oxygen}%` : '--'}
              unit="Vol"
              sensorId="SIM-O2"
              dataSource="SIMULATED"
              icon={Activity}
              status={hazard.oxygen_status === 'DANGER' ? 'danger' : hazard.oxygen_status === 'CAUTION' ? 'warning' : 'safe'}
              badgeText={hazard.oxygen_status}
              calibrationStatus="SIMULATOR ONLY"
              subValue="No physical oxygen sensor is installed on hardware"
            />
            <StatCard
              label="Water Clearance (Simulated)"
              value={water.distanceCm ?? '--'}
              unit="cm"
              secondaryMetric={`Water Level: ${w1Pct ?? '--'}% | Depth: ${water.waterDepthCm ?? '--'} cm`}
              sensorId="SIM-SONAR"
              dataSource="SIMULATED"
              icon={Waves}
              status={hazard.water_status === 'DANGER' ? 'danger' : hazard.water_status === 'CAUTION' ? 'warning' : 'safe'}
              badgeText={hazard.water_status}
              subValue="Simulated top-down ultrasonic distance and flood surge level"
            />
            <StatCard
              label="Ambient Climate (Simulated)"
              value={climate.temperatureC !== null ? `${climate.temperatureC}°C` : '--'}
              unit=""
              secondaryMetric={`Humidity: ${climate.humidityPct ?? '--'}% RH`}
              sensorId="SIM-CLIM"
              dataSource="SIMULATED"
              icon={Thermometer}
              status="safe"
              badgeText="DEMO"
              subValue="Simulated ambient temperature and humidity"
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 lg:gap-5">
            {/* 1. MQ-7 Carbon Monoxide */}
            <StatCard
              label="Carbon Monoxide Sensor (MQ-7)"
              value={gas.coRaw !== null ? gas.coRaw : '--'}
              unit="ADC"
              secondaryMetric={`ADC Pin: ${gas.coMv ?? '--'} mV (5V -> 3.3V divider)`}
              calibrationStatus="UNCALIBRATED"
              sensorId="GPIO 34 · ADC1_CH6"
              dataSource={gas.dataSource}
              icon={Flame}
              status={mapGasCardStatus(gas.coRaw, hazard.co_status)}
              badgeText={
                !hardware.deviceOnline
                  ? 'OFFLINE'
                  : (gas.coRaw ?? 0) <= 10
                  ? 'SENSOR FAULT'
                  : (gas.coRaw ?? 0) >= 3400
                  ? 'CRITICAL'
                  : hazard.co_status
              }
              subValue="Raw 12-bit ADC (0–4095). Caution >=2000, Danger >=3000, Critical >=3400."
            />

            {/* 2. MQ-4 Methane */}
            <StatCard
              label="Methane Gas Sensor (MQ-4)"
              value={gas.methaneRaw !== null ? gas.methaneRaw : '--'}
              unit="ADC"
              secondaryMetric={`ADC Pin: ${gas.methaneMv ?? '--'} mV (5V -> 3.3V divider)`}
              calibrationStatus="UNCALIBRATED"
              sensorId="GPIO 35 · ADC1_CH7"
              dataSource={gas.dataSource}
              icon={Activity}
              status={mapGasCardStatus(gas.methaneRaw, hazard.methane_status)}
              badgeText={
                !hardware.deviceOnline
                  ? 'OFFLINE'
                  : (gas.methaneRaw ?? 0) <= 10
                  ? 'SENSOR FAULT'
                  : (gas.methaneRaw ?? 0) >= 3400
                  ? 'CRITICAL'
                  : hazard.methane_status
              }
              subValue="Raw 12-bit ADC (0–4095, not ppm). Requires preheating & R0 calibration."
            />

            {/* 3. JSN-SR04T Water Sensor #1 */}
            <StatCard
              label="Water Sensor #1 (JSN-SR04T)"
              value={
                hardware.deviceOnline && water.water1Online && water.water1Cm !== null
                  ? water.water1Cm.toFixed(1)
                  : 'OFFLINE'
              }
              unit={hardware.deviceOnline && water.water1Online && water.water1Cm !== null ? 'cm' : ''}
              secondaryMetric={
                hardware.deviceOnline && water.water1Online && w1Pct !== null
                  ? `Water Level: ${w1Pct.toFixed(1)}%`
                  : 'Water Level: SENSOR OFFLINE'
              }
              sensorId="TRIG GPIO 16 · ECHO GPIO 17"
              dataSource={hardware.deviceOnline && water.water1Online ? 'HARDWARE_LIVE' : 'HARDWARE_OFFLINE'}
              icon={Waves}
              status={mapWaterCardStatus(w1Tier)}
              badgeText={
                !hardware.deviceOnline || !water.water1Online
                  ? 'SENSOR OFFLINE'
                  : w1Tier
              }
              subValue="Formula: ((200cm - dist) / 180cm) × 100. Water rises -> distance decreases."
            />

            {/* 4. JSN-SR04T Water Sensor #2 */}
            <StatCard
              label="Water Sensor #2 (JSN-SR04T)"
              value={
                hardware.deviceOnline && water.water2Online && water.water2Cm !== null
                  ? water.water2Cm.toFixed(1)
                  : 'OFFLINE'
              }
              unit={hardware.deviceOnline && water.water2Online && water.water2Cm !== null ? 'cm' : ''}
              secondaryMetric={
                hardware.deviceOnline && water.water2Online && w2Pct !== null
                  ? `Water Level: ${w2Pct.toFixed(1)}%`
                  : 'Water Level: SENSOR OFFLINE'
              }
              sensorId="TRIG GPIO 25 · ECHO GPIO 26"
              dataSource={hardware.deviceOnline && water.water2Online ? 'HARDWARE_LIVE' : 'HARDWARE_OFFLINE'}
              icon={Waves}
              status={mapWaterCardStatus(w2Tier)}
              badgeText={
                !hardware.deviceOnline || !water.water2Online
                  ? 'SENSOR OFFLINE'
                  : w2Tier
              }
              subValue="Independent redundant ultrasonic transducer with 5-sample median filter."
            />

            {/* 5. MPU6050 Movement & Fall */}
            <StatCard
              label="Worker Motion & Fall (MPU6050)"
              value={
                !hardware.deviceOnline || !hardware.mpuOnline
                  ? 'OFFLINE'
                  : hardware.fallDetected
                  ? 'FALL'
                  : workerMovement.isMoving
                  ? 'MOVING'
                  : 'STEADY'
              }
              unit=""
              secondaryMetric={
                hardware.deviceOnline && hardware.mpuOnline
                  ? `|a| = ${hardware.accelMagnitude?.toFixed(2) ?? '--'} m/s² · Die: ${hardware.imuTempC?.toFixed(1) ?? '--'}°C`
                  : 'I2C communication not detected'
              }
              sensorId="I2C SDA GPIO 33 · SCL GPIO 22"
              dataSource={hardware.deviceOnline && hardware.mpuOnline ? 'HARDWARE_LIVE' : 'HARDWARE_OFFLINE'}
              icon={Footprints}
              status={
                !hardware.deviceOnline || !hardware.mpuOnline
                  ? 'offline'
                  : hardware.fallDetected
                  ? 'critical'
                  : 'safe'
              }
              badgeText={
                !hardware.deviceOnline || !hardware.mpuOnline
                  ? 'SENSOR OFFLINE'
                  : hardware.fallDetected
                  ? 'CRITICAL FALL'
                  : 'ONLINE'
              }
              subValue="Disconnected IMU is reported OFFLINE and never classified as normal movement."
            />

            {/* 6. Hardware Sensor Inventory Notice (No fake O2) */}
            <StatCard
              label="Oxygen & Ambient Climate"
              value="NOT FITTED"
              unit=""
              secondaryMetric="No physical O₂ or DHT22 sensor installed"
              sensorId="HARDWARE INVENTORY"
              dataSource={gas.dataSource}
              icon={Thermometer}
              status="neutral"
              badgeText="NO O₂ SENSOR"
              subValue="SewerGuard never fabricates oxygen percentages without physical hardware."
            />
          </div>
        )}
      </section>

      {/* =====================================================================
          SECTION 3: SAFETY AND EMERGENCY RESPONSE
         ===================================================================== */}
      <section aria-label="Safety and Emergency Response" className="space-y-4">
        <div>
          <h3 className="text-xs font-mono uppercase tracking-widest font-bold text-cobalt">
            Section 3 // Safety &amp; Emergency Response
          </h3>
          <p className="text-xs font-mono text-deep-graphite/60">
            Centralized safety evaluator priority (CRITICAL &gt; DANGER &gt; CAUTION &gt; SAFE) and physical actuators
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-bomb-beige/80 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 font-mono text-xs">
            {/* Safety State */}
            <div className="p-4 rounded-xl bg-warm-ivory border border-bomb-beige/60 space-y-1.5">
              <span className="text-[10px] uppercase text-deep-graphite/60 font-semibold">Safety State</span>
              <div>
                <Badge variant={safetyVariant} size="md" dot>
                  {displaySafetyLabel}
                </Badge>
              </div>
              <p className="text-[11px] text-deep-graphite/65">
                {hardware.sensorFault ? 'Fault active (never SAFE)' : 'Evaluator active'}
              </p>
            </div>

            {/* 3-Colour LED Status */}
            <div className="p-4 rounded-xl bg-warm-ivory border border-bomb-beige/60 space-y-1.5">
              <span className="text-[10px] uppercase text-deep-graphite/60 font-semibold">
                Status LED (GPIO 13/14/4)
              </span>
              <div className="text-base font-bold flex items-center gap-2 text-deep-graphite">
                <span
                  className={`w-3.5 h-3.5 rounded-full inline-block shrink-0 ${
                    !hardware.deviceOnline
                      ? 'bg-slate-400'
                      : hardware.ledState === 'RED'
                      ? 'bg-emergency-red'
                      : hardware.ledState === 'YELLOW'
                      ? 'bg-amber-400'
                      : hardware.ledState === 'GREEN'
                      ? 'bg-safe-green'
                      : hardware.ledState === 'BLUE'
                      ? 'bg-cobalt'
                      : 'bg-slate-400'
                  }`}
                />
                <span>{hardware.deviceOnline ? hardware.ledState || '--' : 'OFFLINE'}</span>
              </div>
              <p className="text-[11px] text-deep-graphite/65">Single active status LED policy</p>
            </div>

            {/* Buzzer Status */}
            <div className="p-4 rounded-xl bg-warm-ivory border border-bomb-beige/60 space-y-1.5">
              <span className="text-[10px] uppercase text-deep-graphite/60 font-semibold">
                Buzzer (GPIO 32)
              </span>
              <div>
                <Badge
                  variant={!hardware.deviceOnline ? 'offline' : hardware.buzzerOn ? 'critical' : 'safe'}
                  size="md"
                >
                  {!hardware.deviceOnline ? 'OFFLINE' : hardware.buzzerOn ? 'ON (ALARM)' : 'OFF'}
                </Badge>
              </div>
              <p className="text-[11px] text-deep-graphite/65">Sounds on DANGER / CRITICAL</p>
            </div>

            {/* Relay Status */}
            <div className="p-4 rounded-xl bg-warm-ivory border border-bomb-beige/60 space-y-1.5">
              <span className="text-[10px] uppercase text-deep-graphite/60 font-semibold">
                Relay Module (GPIO 27)
              </span>
              <div>
                <Badge
                  variant={!hardware.deviceOnline ? 'offline' : hardware.fanOn ? 'safe' : 'sand'}
                  size="md"
                >
                  {!hardware.deviceOnline ? 'OFFLINE' : hardware.fanOn ? 'ENERGIZED' : 'DE-ENERGIZED'}
                </Badge>
              </div>
              <p className="text-[11px] text-deep-graphite/65">Active-LOW · Safe boot state</p>
            </div>

            {/* 12V Fan Status */}
            <div className="p-4 rounded-xl bg-warm-ivory border border-bomb-beige/60 space-y-1.5">
              <span className="text-[10px] uppercase text-deep-graphite/60 font-semibold">
                12V DC Exhaust Fan
              </span>
              <div className="flex items-center gap-2">
                <Fan className={`w-4 h-4 text-cobalt ${fan.exhaustActive ? 'animate-spin' : ''}`} />
                <span className={`text-base font-bold ${fan.exhaustActive ? 'text-safe-green' : 'text-deep-graphite'}`}>
                  {fan.exhaustActive ? 'RUNNING (ON)' : 'STANDBY (OFF)'}
                </span>
              </div>
              <p className="text-[11px] text-deep-graphite/65">Auto-purge on gas warning/danger</p>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] font-mono text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              <strong>EXPLOSIVE ATMOSPHERE NOTICE:</strong> Standard 12V DC fans and open relay modules are NOT
              ATEX/IECEx explosion-proof certified for potentially explosive methane concentrations.
            </span>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: WORKER MANAGEMENT & RFID ENTRY HISTORY
         ===================================================================== */}
      <section aria-label="Worker Management" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-mono uppercase tracking-widest font-bold text-cobalt">
              Section 4 // Worker Management &amp; RFID Entry Control
            </h3>
            <p className="text-xs font-mono text-deep-graphite/60">
              MFRC522 badge authentication (ENTRY APPROVED / ENTRY DENIED) and registered worker roster
            </p>
          </div>
          <button
            onClick={() => onNavigate('rfid-management')}
            className="text-xs font-mono font-bold text-cobalt hover:underline flex items-center gap-1"
          >
            <span>Manage Workers &amp; RFID</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* RFID Authentication Status Card */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-bomb-beige/40 pb-3">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-cobalt" />
                <h4 className="text-xs font-mono uppercase font-bold tracking-wider text-deep-graphite">
                  MFRC522 Reader &amp; Latest Scan
                </h4>
              </div>
              <Badge variant={hardware.deviceOnline && hardware.rfidOnline ? 'safe' : 'offline'} size="sm">
                {hardware.deviceOnline && hardware.rfidOnline ? 'READER ONLINE' : 'READER OFFLINE'}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs font-mono">
              <div className="p-3 rounded-xl bg-warm-ivory border border-bomb-beige/60">
                <span className="text-[10px] text-deep-graphite/60 uppercase flex items-center gap-1">
                  <Users className="w-3 h-3 text-cobalt" /> Registered
                </span>
                <div className="text-xl font-bold text-deep-graphite mt-0.5">{rfidWorkers.length} Workers</div>
              </div>
              <div className="p-3 rounded-xl bg-warm-ivory border border-bomb-beige/60">
                <span className="text-[10px] text-deep-graphite/60 uppercase flex items-center gap-1">
                  <KeyRound className="w-3 h-3 text-cobalt" /> Presence
                </span>
                <div className="mt-1">
                  <Badge variant={hardware.workerPresent ? 'safe' : 'sand'} size="sm">
                    {hardware.workerPresent ? `IN: ${hardware.workerUid}` : 'NONE'}
                  </Badge>
                </div>
              </div>
            </div>

            {lastScan ? (
              <div
                className={`p-3.5 rounded-xl border text-xs font-mono space-y-1.5 ${
                  lastScan.success
                    ? 'bg-safe-green/10 border-safe-green/35'
                    : 'bg-emergency-red/10 border-emergency-red/35'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold flex items-center gap-1.5 text-deep-graphite">
                    {lastScan.success ? (
                      <CheckCircle2 className="w-4 h-4 text-safe-green shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-emergency-red shrink-0" />
                    )}
                    {lastScan.success ? 'ENTRY APPROVED' : 'ENTRY DENIED'}
                  </span>
                  <Badge variant={lastScan.success ? 'safe' : 'danger'} size="sm">
                    {lastScan.scannedUid}
                  </Badge>
                </div>
                <p className="text-deep-graphite/80">{lastScan.message}</p>
                <div className="text-[10px] text-deep-graphite/60">Scanned at {lastScan.timestamp}</div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-warm-ivory/60 border border-bomb-beige/50 text-center text-xs font-mono text-deep-graphite/55">
                No RFID badge scans recorded yet. Tap card on MFRC522 or use RFID Management.
              </div>
            )}
          </div>

          {/* Worker Entry History & Safety Interlock */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between border-b border-bomb-beige/40 pb-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-cobalt" />
                <h4 className="text-xs font-mono uppercase font-bold tracking-wider text-deep-graphite">
                  Recent Worker Entry &amp; RFID Scan History
                </h4>
              </div>
              <Badge
                variant={
                  entryAuth.status === 'AUTHORIZED'
                    ? 'safe'
                    : entryAuth.status === 'DENIED' || entryAuth.status === 'EMERGENCY_LOCKDOWN'
                    ? 'danger'
                    : 'offline'
                }
                size="sm"
              >
                INTERLOCK: {entryAuth.status}
              </Badge>
            </div>

            {workerScans.length === 0 ? (
              <div className="py-6 text-center text-xs font-mono text-deep-graphite/50 bg-warm-ivory/50 rounded-xl border border-bomb-beige/40">
                No entry scan attempts recorded in database yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-bomb-beige/60 text-[10px] uppercase text-deep-graphite/60">
                      <th className="py-2 pr-3">Time</th>
                      <th className="py-2 pr-3">UID</th>
                      <th className="py-2 pr-3">Worker</th>
                      <th className="py-2">Decision</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-bomb-beige/30">
                    {workerScans.slice(0, 5).map((scan) => {
                      const approved = scan.result === 'authorized';
                      return (
                        <tr key={scan.id}>
                          <td className="py-2 pr-3 text-deep-graphite/70 whitespace-nowrap">
                            {new Date(scan.scanned_at).toLocaleTimeString()}
                          </td>
                          <td className="py-2 pr-3 font-bold text-deep-graphite">{scan.rfid_uid}</td>
                          <td className="py-2 pr-3 text-deep-graphite/85">
                            {scan.worker_name || 'Unknown Card'}
                          </td>
                          <td className="py-2">
                            <Badge variant={approved ? 'safe' : 'danger'} size="sm">
                              {approved ? 'ENTRY APPROVED' : 'ENTRY DENIED'}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="p-2.5 rounded-xl text-[11px] font-mono border bg-warm-ivory border-bomb-beige/60 text-deep-graphite/80">
              {entryAuth.safetyNotice}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 5: WORKER MOVEMENT MONITORING
         ===================================================================== */}
      <section aria-label="Worker Movement Monitoring" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-mono uppercase tracking-widest font-bold text-cobalt">
              Section 5 // Worker Movement &amp; Shaft Monitoring
            </h3>
            <p className="text-xs font-mono text-deep-graphite/60">
              MPU6050 6-DOF inertial motion tracking, fall detection, and real-time shaft water visualizer
            </p>
          </div>
          <button
            onClick={() => onNavigate('worker-movement')}
            className="text-xs font-mono font-bold text-cobalt hover:underline flex items-center gap-1"
          >
            <span>Open Full IMU Monitor</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <ManholeVisualizer />
      </section>

      {/* =====================================================================
          SECTION 6: SENSOR HISTORY, ANALYTICS & DIAGNOSTICS
         ===================================================================== */}
      <section aria-label="Sensor History and Analytics" className="space-y-5">
        <div>
          <h3 className="text-xs font-mono uppercase tracking-widest font-bold text-cobalt">
            Section 6 // Sensor History, Analytics &amp; Diagnostics
          </h3>
          <p className="text-xs font-mono text-deep-graphite/60">
            Time-series telemetry trends, incident alerts log, and full browser diagnostics
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h4 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-cobalt" />
                  <span>
                    {dataMode === 'SIMULATOR'
                      ? 'Simulated Gas Telemetry (PPM)'
                      : 'Live Hardware Gas ADC Trend'}
                  </span>
                </h4>
                <p className="text-xs font-mono text-deep-graphite/55">
                  {dataMode === 'SIMULATOR'
                    ? 'Demonstration simulator trend buffer'
                    : 'Filtered hardware-only stream from /api/sensors/history?source=hardware'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
                <span className="flex items-center gap-1.5 text-cobalt">
                  <span className="w-2.5 h-2.5 rounded-full bg-cobalt" />
                  {dataMode === 'SIMULATOR' ? 'CO (ppm)' : 'MQ-7 CO (ADC)'}
                </span>
                <span className="flex items-center gap-1.5 text-emergency-red">
                  <span className="w-2.5 h-2.5 rounded-full bg-emergency-red" />
                  {dataMode === 'SIMULATOR' ? 'CH₄ (ppm)' : 'MQ-4 CH₄ (ADC)'}
                </span>
              </div>
            </div>

            <div className="h-56 w-full">
              {history.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs font-mono text-deep-graphite/50 bg-warm-ivory/40 rounded-xl border border-bomb-beige/40 p-4 text-center">
                  No hardware telemetry samples recorded yet. Connect ESP32 to stream live readings.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={history} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="coGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2346C7" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#2346C7" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="ch4Grad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#D64545" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#D64545" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E8D5B5" opacity={0.5} />
                    <XAxis dataKey="time" stroke="#252A35" opacity={0.5} tick={{ fontSize: 10, fontFamily: 'monospace' }} />
                    <YAxis stroke="#252A35" opacity={0.5} tick={{ fontSize: 10, fontFamily: 'monospace' }} />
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
                      name={dataMode === 'SIMULATOR' ? 'CO (ppm)' : 'MQ-7 CO (ADC)'}
                      stroke="#2346C7"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#coGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey={dataMode === 'SIMULATOR' ? 'methane' : 'methaneRaw'}
                      name={dataMode === 'SIMULATOR' ? 'CH4 (ppm)' : 'MQ-4 CH4 (ADC)'}
                      stroke="#D64545"
                      strokeWidth={1.75}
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
                  <h4 className="text-xs font-mono uppercase font-bold tracking-wider text-deep-graphite">
                    Emergency Alert History
                  </h4>
                </div>
                <button
                  onClick={() => onNavigate('emergency-alerts')}
                  className="text-xs font-mono text-cobalt hover:underline font-semibold"
                >
                  View All ({alerts.length})
                </button>
              </div>

              <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {alerts.length === 0 ? (
                  <div className="py-8 text-center text-xs font-mono text-deep-graphite/45">
                    No active or past emergency incidents logged.
                  </div>
                ) : (
                  alerts.slice(0, 5).map((alert) => (
                    <div
                      key={alert.id}
                      className={`p-3 rounded-xl border text-xs font-mono transition-all ${
                        alert.resolved
                          ? 'bg-warm-ivory/60 border-bomb-beige/50 text-deep-graphite/70'
                          : alert.severity === 'CRITICAL'
                          ? 'bg-emergency-red/10 border-emergency-red/40 text-emergency-red-dark'
                          : 'bg-amber-500/10 border-amber-500/40 text-amber-900'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1 gap-2">
                        <span className="font-bold flex items-center gap-1.5 truncate">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              alert.resolved
                                ? 'bg-safe-green'
                                : alert.severity === 'CRITICAL'
                                ? 'bg-emergency-red'
                                : 'bg-amber-500'
                            }`}
                          />
                          {alert.title}
                        </span>
                        <span className="text-[10px] text-deep-graphite/55 shrink-0">{alert.timestamp}</span>
                      </div>
                      <p className="text-[11px] text-deep-graphite/75 line-clamp-2">{alert.message}</p>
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

        {/* Full Browser Diagnostics Console */}
        <DeviceDiagnosticsPanel />
      </section>
    </div>
  );
};
