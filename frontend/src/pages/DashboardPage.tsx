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
} from 'lucide-react';
import { useSewer } from '../context/SewerContext';
import { StatCard } from '../components/common/StatCard';
import { Badge } from '../components/common/Badge';
import { ManholeVisualizer } from '../components/manhole/ManholeVisualizer';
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
    workerMovement,
    lastScan,
    entryAuth,
    fan,
    alerts,
    history,
    simulatorRunning,
    startSimulator,
    stopSimulator,
  } = useSewer();

  // Status badge style
  const statusConfig = {
    SECURE: {
      label: 'SYSTEM SECURE',
      sub: 'All atmospheric and environmental parameters within safe limits',
      variant: 'safe' as const,
      icon: ShieldCheck,
    },
    ENTRY_GRANTED: {
      label: 'ENTRY AUTHORIZED',
      sub: 'Active underground inspection in progress with surface lock released',
      variant: 'cobalt' as const,
      icon: ShieldCheck,
    },
    WARNING: {
      label: 'ELEVATED RISK',
      sub: 'Advisory threshold exceeded. Automated ventilation monitoring active',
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
      sub: 'Atmosphere lethal or flood surge imminent. Solenoid sealed for safety',
      variant: 'danger' as const,
      icon: ShieldAlert,
    },
  }[systemStatus];

  const StatusIcon = statusConfig.icon;

  // Hazard classification style
  const hazardVariant = hazard.overall_status === 'DANGER' ? 'danger' : hazard.overall_status === 'CAUTION' ? 'warning' : 'safe';

  return (
    <div className="space-y-6">
      {/* 1. HERO SYSTEM STATUS & HAZARD CLASSIFICATION BANNER */}
      <div
        className={`rounded-2xl border p-6 transition-all duration-300 shadow-sm ${
          hazard.overall_status === 'DANGER' || systemStatus === 'CRITICAL' || systemStatus === 'EVACUATE'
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
                hazard.overall_status === 'DANGER' || systemStatus === 'CRITICAL' || systemStatus === 'EVACUATE'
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
                  MANHOLE SECTOR #04
                </span>
                <Badge variant={statusConfig.variant} size="sm" dot>
                  {statusConfig.label}
                </Badge>
                <Badge variant={hazardVariant} size="sm">
                  HAZARD: {hazard.overall_status}
                </Badge>
                {gas.dataSource === 'SIMULATED' && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-800 border border-amber-500/30 font-semibold">
                    [DEMO DATA BENCH]
                  </span>
                )}
              </div>
              <h2 className="text-2xl lg:text-3xl font-extrabold editorial-header tracking-tight text-deep-graphite">
                {hazard.overall_status === 'DANGER' ? 'CRITICAL HAZARD DETECTED' : hazard.overall_status === 'CAUTION' ? 'ATMOSPHERIC ADVISORY (CAUTION)' : statusConfig.label}
              </h2>
              <p className="text-xs font-mono text-deep-graphite/70 mt-1 max-w-2xl">
                {hazard.summary_messages.join(' ')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Simulator toggle button */}
            {simulatorRunning ? (
              <button
                onClick={() => stopSimulator()}
                className="px-3.5 py-2.5 rounded-xl bg-emergency-red hover:bg-emergency-red/80 text-white text-xs font-mono font-bold flex items-center gap-1.5 shadow-sm transition-all"
                title="Stop background simulator"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop Sim</span>
              </button>
            ) : (
              <button
                onClick={() => startSimulator('normal')}
                className="px-3.5 py-2.5 rounded-xl bg-safe-green hover:bg-safe-green/80 text-white text-xs font-mono font-bold flex items-center gap-1.5 shadow-sm transition-all"
                title="Start background simulator"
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
              <span>Solenoid Interlock</span>
            </button>
          </div>
        </div>

        {/* Safety Disclaimer Banner */}
        <div className="mt-4 pt-3 border-t border-current/15 flex items-center gap-2 text-[11px] font-mono text-deep-graphite/70">
          <Info className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong className="text-deep-graphite font-semibold">SAFETY CONTRACT:</strong> {hazard.disclaimer}
          </span>
        </div>
      </div>

      {/* 2. PRIMARY TELEMETRY SENSOR GRID — INDIVIDUAL GASES & SENSORS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        {/* Carbon Monoxide CO */}
        <StatCard
          label="Carbon Monoxide (CO)"
          value={gas.co}
          unit="ppm"
          sensorId="MQ7-CO-01"
          dataSource={gas.dataSource}
          icon={Flame}
          status={
            hazard.co_status === 'DANGER'
              ? 'danger'
              : hazard.co_status === 'CAUTION'
              ? 'warning'
              : 'safe'
          }
          badgeText={hazard.co_status}
          subValue={`Safe <35 | Caution 35-100 | Danger >100 ppm`}
        />

        {/* Hydrogen Sulfide H2S */}
        <StatCard
          label="Hydrogen Sulfide (H₂S)"
          value={gas.h2s}
          unit="ppm"
          sensorId="MQ136-H2S-01"
          dataSource={gas.dataSource}
          icon={Wind}
          status={
            hazard.h2s_status === 'DANGER'
              ? 'danger'
              : hazard.h2s_status === 'CAUTION'
              ? 'warning'
              : 'safe'
          }
          badgeText={hazard.h2s_status}
          subValue={`Safe <5 | Caution 5-10 | Danger >10 ppm`}
        />

        {/* Methane CH4 */}
        <StatCard
          label="Methane (CH₄)"
          value={`${gas.methaneLelPct}%`}
          unit="LEL"
          sensorId="MQ4-CH4-01"
          dataSource={gas.dataSource}
          icon={Activity}
          status={
            hazard.methane_status === 'DANGER'
              ? 'danger'
              : hazard.methane_status === 'CAUTION'
              ? 'warning'
              : 'safe'
          }
          badgeText={hazard.methane_status}
          subValue={`${gas.methane} ppm | Safe <10% | Danger >20% LEL`}
        />

        {/* Oxygen Concentration */}
        <StatCard
          label="Oxygen (O₂ Vol)"
          value={`${gas.oxygen}%`}
          unit=""
          sensorId="O2-GALV-01"
          dataSource={gas.dataSource}
          icon={Activity}
          status={
            hazard.oxygen_status === 'DANGER'
              ? 'danger'
              : hazard.oxygen_status === 'CAUTION'
              ? 'warning'
              : 'safe'
          }
          badgeText={hazard.oxygen_status}
          subValue={`Safe 19.5-23.5% | Hypoxia <19%`}
        />

        {/* Water Level Sonar */}
        <StatCard
          label="Water Distance (Sonar)"
          value={water.distanceCm}
          unit="cm"
          sensorId="HC-SR04-01"
          dataSource={water.dataSource}
          icon={Waves}
          status={
            hazard.water_status === 'DANGER'
              ? 'danger'
              : hazard.water_status === 'CAUTION'
              ? 'warning'
              : 'safe'
          }
          badgeText={water.status === 'CRITICAL_FLOOD' ? 'DANGER' : water.status === 'SURGING' ? 'CAUTION' : 'SAFE'}
          subValue={`Depth: ${water.waterDepthCm}cm | Clear: ${water.distanceCm}cm`}
        />

        {/* Ambient Climate */}
        <StatCard
          label="Sewer Climate"
          value={`${climate.temperatureC}°C`}
          unit=""
          sensorId="DHT22-CLIM-01"
          dataSource={climate.dataSource}
          icon={Thermometer}
          status="safe"
          badgeText="STABLE"
          subValue={`Humidity: ${climate.humidityPct}% RH`}
        />

        {/* Worker Motion */}
        <StatCard
          label="Worker Motion"
          value={workerMovement.isMoving ? 'ACTIVE' : `IMMOBILE ${workerMovement.immobileSeconds}s`}
          unit=""
          sensorId="MPU6050-IMU"
          dataSource={workerMovement.dataSource}
          icon={Footprints}
          status={
            workerMovement.fallDetected
              ? 'danger'
              : !workerMovement.isMoving && workerMovement.immobileSeconds > 15
              ? 'warning'
              : 'safe'
          }
          badgeText={workerMovement.fallDetected ? 'FALL DETECTED' : workerMovement.posture}
          subValue={`Heart: ${workerMovement.heartRateBpm} BPM | 3-Axis`}
        />
      </div>

      {/* 3. CENTRAL SHAFT VISUALIZER & RFID / FAN DUAL COLUMN */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 8 Cols: Central Visual Representation with Animated Scanning Rings */}
        <div className="lg:col-span-8">
          <ManholeVisualizer />
        </div>

        {/* Right 4 Cols: RFID Scan, Entry Auth Status & Fan Controls */}
        <div className="lg:col-span-4 space-y-4">
          {/* RFID Scan Information Card */}
          <div className="bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3 border-b border-bomb-beige/40 pb-2.5">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-cobalt" />
                <h4 className="text-xs font-mono uppercase font-bold tracking-wider text-deep-graphite">
                  Latest RFID Scan
                </h4>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className={`text-[9px] font-mono px-1.5 py-0.5 rounded uppercase font-semibold ${
                    lastScan?.source === 'BACKEND'
                      ? 'bg-safe-green/15 text-safe-green border border-safe-green/30'
                      : 'bg-amber-500/15 text-amber-700 border border-amber-500/30'
                  }`}
                >
                  {lastScan?.source === 'BACKEND' ? 'BACKEND VERIFIED' : 'SIMULATED'}
                </span>
                <span className="text-[10px] font-mono text-deep-graphite/50">RC522 PROX</span>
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
                    {lastScan.success ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : (
                      <XCircle className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <h5 className="font-bold text-sm text-deep-graphite">
                      {lastScan.worker ? lastScan.worker.name : 'Unknown Card'}
                    </h5>
                    <p className="text-[11px] font-mono text-deep-graphite/60">
                      UID: {lastScan.worker ? lastScan.worker.rfidUid : 'UNREGISTERED'}
                    </p>
                  </div>
                </div>

                <div className="bg-warm-ivory p-3 rounded-xl border border-bomb-beige/50 text-xs font-mono">
                  <div className="text-[10px] text-deep-graphite/50 mb-0.5">AUTH DECISION:</div>
                  <div
                    className={
                      lastScan.success ? 'text-safe-green font-semibold' : 'text-emergency-red font-semibold'
                    }
                  >
                    {lastScan.message}
                  </div>
                  <div className="text-[10px] text-deep-graphite/50 mt-1 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>Scanned at {lastScan.timestamp}</span>
                  </div>
                </div>

                {lastScan.worker && (
                  <div className="text-[11px] font-mono text-deep-graphite/70 flex flex-wrap gap-1">
                    {lastScan.worker.certifications.map((c, i) => (
                      <span key={i} className="px-2 py-0.5 rounded bg-bomb-beige/30 border border-bomb-beige text-deep-graphite">
                        {c}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="py-6 text-center text-xs font-mono text-deep-graphite/50">
                Awaiting RFID Badge Tap...
              </div>
            )}
          </div>

          {/* Entry Authorization Status Card */}
          <div className="bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3 border-b border-bomb-beige/40 pb-2.5">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-cobalt" />
                <h4 className="text-xs font-mono uppercase font-bold tracking-wider text-deep-graphite">
                  Entry Authorization
                </h4>
              </div>
              <Badge
                variant={
                  entryAuth.status === 'AUTHORIZED'
                    ? 'safe'
                    : entryAuth.status === 'DENIED' || entryAuth.status === 'EMERGENCY_LOCKDOWN'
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
                <span className="text-deep-graphite/70">Atmosphere Hazard</span>
                <span className={hazard.overall_status === 'SAFE' ? 'text-safe-green font-bold' : 'text-emergency-red font-bold'}>
                  {hazard.overall_status}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-bomb-beige/30">
                <span className="text-deep-graphite/70">Water Clearance Sonar</span>
                <span className={water.distanceCm >= 120 ? 'text-safe-green' : 'text-emergency-red'}>
                  {water.distanceCm >= 120 ? 'CLEAR (>120cm)' : 'SURGE RISK'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-bomb-beige/30">
                <span className="text-deep-graphite/70">Ventilation Duct Purge</span>
                <span className={fan.speed > 0 || entryAuth.preChecks.ventilationPurged ? 'text-safe-green' : 'text-amber-600'}>
                  {fan.speed > 0 ? `VENTING (SPD ${fan.speed})` : 'STANDBY'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-deep-graphite/70">Manhole Cover Lock</span>
                <span className={entryAuth.coverSolenoidLocked ? 'text-emergency-red font-bold' : 'text-safe-green font-bold'}>
                  {entryAuth.coverSolenoidLocked ? 'LOCKED (12V SOLENOID)' : 'UNLOCKED (ENTRY OPEN)'}
                </span>
              </div>
            </div>

            {/* Entry Authorization Safety Rule Note */}
            <div className={`mt-3 p-2.5 rounded-xl text-[11px] font-mono border ${
              gas.dataSource === 'SIMULATED'
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : entryAuth.status === 'AUTHORIZED'
                ? 'bg-safe-green/10 border-safe-green/30 text-safe-green'
                : 'bg-warm-ivory border-bomb-beige/60 text-deep-graphite/70'
            }`}>
              <div className="font-semibold text-[10px] uppercase mb-0.5">Authorization Notice:</div>
              {entryAuth.safetyNotice}
            </div>
          </div>

          {/* Fan & Ventilation Quick Card (Hardware vs Software Distinction) */}
          <div className="bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3 border-b border-bomb-beige/40 pb-2.5">
              <div className="flex items-center gap-2">
                <Fan className={`w-4 h-4 text-cobalt ${fan.speed > 0 ? 'animate-spin' : ''}`} />
                <h4 className="text-xs font-mono uppercase font-bold tracking-wider text-deep-graphite">
                  Ventilation Blower
                </h4>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cobalt/10 text-cobalt font-bold">
                  {fan.mode}
                </span>
                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 border border-amber-500/30 font-semibold">
                  SOFTWARE RELAY
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs font-mono">
              <div className="bg-warm-ivory p-2.5 rounded-xl border border-bomb-beige/50">
                <div className="text-[10px] text-deep-graphite/50">RELAY SPEED</div>
                <div className="text-lg font-bold text-deep-graphite">
                  SPEED {fan.speed}
                  <span className="text-xs font-normal text-deep-graphite/60"> / 3</span>
                </div>
              </div>
              <div className="bg-warm-ivory p-2.5 rounded-xl border border-bomb-beige/50">
                <div className="text-[10px] text-deep-graphite/50">AIRFLOW CFM</div>
                <div className="text-lg font-bold text-cobalt">{fan.airflowCfm} CFM</div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between text-[11px] font-mono text-deep-graphite/70">
              <span>RPM: {fan.rpm}</span>
              <span>Power: {fan.powerWatts}W</span>
            </div>

            {/* Hardware Separation Notice */}
            <div className="mt-2.5 p-2 rounded-lg bg-warm-ivory border border-bomb-beige/60 text-[10px] font-mono text-deep-graphite/70">
              <span className="font-semibold text-deep-graphite">Status:</span> {fan.hardwareNote}
            </div>
          </div>
        </div>
      </div>

      {/* 4. REAL-TIME MINI TRENDS & EMERGENCY ALERTS HISTORY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 Cols: Real-time Multi-Gas Telemetry Spark AreaChart */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-cobalt" />
                <span>Atmospheric Telemetry Pulse (CO vs Methane vs H₂S)</span>
              </h3>
              <p className="text-xs font-mono text-deep-graphite/50">
                Continuously streamed historical buffer from backend telemetry
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
              <span className="flex items-center gap-1.5 text-cobalt">
                <span className="w-2.5 h-2.5 rounded-full bg-cobalt" /> CO (ppm)
              </span>
              <span className="flex items-center gap-1.5 text-emergency-red">
                <span className="w-2.5 h-2.5 rounded-full bg-emergency-red" /> CH₄ (ppm)
              </span>
              <span className="flex items-center gap-1.5 text-amber-600">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-600" /> H₂S (ppm)
              </span>
            </div>
          </div>

          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="coGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2346C7" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#2346C7" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="ch4Grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#D64545" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#D64545" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="h2sGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#D97706" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#D97706" stopOpacity={0.0} />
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
                <Area type="monotone" dataKey="co" stroke="#2346C7" strokeWidth={2} fillOpacity={1} fill="url(#coGrad)" />
                <Area type="monotone" dataKey="methane" stroke="#D64545" strokeWidth={1.5} fillOpacity={1} fill="url(#ch4Grad)" />
                <Area type="monotone" dataKey="h2s" stroke="#D97706" strokeWidth={1.5} fillOpacity={1} fill="url(#h2sGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right 5 Cols: Emergency Alert History */}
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
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            alert.severity === 'CRITICAL' ? 'bg-emergency-red' : 'bg-amber-500'
                          }`}
                        />
                        {alert.title}
                      </span>
                      <span className="text-[10px] text-deep-graphite/50">{alert.timestamp}</span>
                    </div>
                    <p className="text-[11px] text-deep-graphite/70 line-clamp-2">
                      {alert.message}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-bomb-beige/40 mt-3 flex items-center justify-between text-xs font-mono text-deep-graphite/60">
            <span>Audio Siren: Enabled</span>
            <span className="text-safe-green font-bold">Auto-Purge Interlock Ready</span>
          </div>
        </div>
      </div>
    </div>
  );
};
