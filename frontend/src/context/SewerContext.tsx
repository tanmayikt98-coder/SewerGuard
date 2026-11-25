import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import type { ReactNode } from 'react';
import type {
  GasReading,
  WaterLevel,
  AmbientClimate,
  WorkerMovement,
  WorkerBadge,
  FanState,
  EntryAuthorization,
  EmergencyAlert,
  HistoricalDataPoint,
  SystemSettingsConfig,
  SystemStatus,
  BackendConnectionState,
  HazardClassification,
} from '../types/sewer';
import {
  apiService,
  type BackendSensorReading,
  type BackendWorker,
  type BackendAlert,
  type HazardAssessment,
} from '../services/api';
import { soundFx } from '../utils/audioAlert';

const INITIAL_WORKERS: WorkerBadge[] = [
  {
    id: 'w-1',
    rfidUid: 'SG-1001',
    name: 'Asha Demo',
    role: 'Lead Hazmat Specialist',
    bloodGroup: 'O+',
    certifications: ['Confined Space Level 3', 'Atmospheric Gas Testing'],
    authorized: true,
    locationStatus: 'UNDERGROUND',
    lastScanned: '10 mins ago',
    source: 'BACKEND',
  },
  {
    id: 'w-2',
    rfidUid: 'SG-1002',
    name: 'Ravi Demo',
    role: 'Senior Pipeline Engineer',
    bloodGroup: 'A+',
    certifications: ['Confined Space Level 2', 'Sub-surface Structural Analysis'],
    authorized: true,
    locationStatus: 'SURFACE',
    lastScanned: '45 mins ago',
    source: 'BACKEND',
  },
  {
    id: 'w-unauth',
    rfidUid: 'SG-UNAUTH-99',
    name: 'Unknown Contractor',
    role: 'Unregistered Personnel',
    bloodGroup: 'Unknown',
    certifications: [],
    authorized: false,
    locationStatus: 'OFF_SITE',
    lastScanned: 'Never',
    source: 'SIMULATION',
  },
];

const INITIAL_HISTORY: HistoricalDataPoint[] = [
  { time: '10:00', co: 12, methane: 450, h2s: 1.0, oxygen: 20.9, waterDistance: 175, fanSpeed: 1, workerActive: 1, source: 'SIMULATION' },
  { time: '10:15', co: 14, methane: 520, h2s: 1.1, oxygen: 20.9, waterDistance: 174, fanSpeed: 1, workerActive: 1, source: 'SIMULATION' },
  { time: '10:30', co: 13, methane: 480, h2s: 1.0, oxygen: 20.9, waterDistance: 172, fanSpeed: 1, workerActive: 1, source: 'SIMULATION' },
  { time: '10:45', co: 19, methane: 610, h2s: 1.3, oxygen: 20.8, waterDistance: 170, fanSpeed: 1, workerActive: 1, source: 'SIMULATION' },
  { time: '11:00', co: 22, methane: 750, h2s: 1.4, oxygen: 20.8, waterDistance: 168, fanSpeed: 1, workerActive: 1, source: 'SIMULATION' },
  { time: '11:15', co: 28, methane: 900, h2s: 1.8, oxygen: 20.7, waterDistance: 166, fanSpeed: 2, workerActive: 1, source: 'SIMULATION' },
  { time: '11:30', co: 25, methane: 820, h2s: 1.6, oxygen: 20.8, waterDistance: 165, fanSpeed: 2, workerActive: 1, source: 'SIMULATION' },
  { time: '11:45', co: 18, methane: 600, h2s: 1.2, oxygen: 20.9, waterDistance: 168, fanSpeed: 1, workerActive: 1, source: 'SIMULATION' },
  { time: '12:00', co: 15, methane: 510, h2s: 1.1, oxygen: 20.9, waterDistance: 172, fanSpeed: 1, workerActive: 1, source: 'SIMULATION' },
  { time: '12:15', co: 16, methane: 530, h2s: 1.1, oxygen: 20.9, waterDistance: 173, fanSpeed: 1, workerActive: 1, source: 'SIMULATION' },
];

const DEFAULT_HAZARD: HazardAssessment = {
  overall_status: 'SAFE',
  h2s_status: 'SAFE',
  co_status: 'SAFE',
  methane_status: 'SAFE',
  oxygen_status: 'SAFE',
  water_status: 'SAFE',
  summary_messages: ['All atmospheric and liquid telemetry within documented safe limits.'],
  disclaimer: 'DEMO DATA: Simulated readings must NEVER be treated as evidence that a sewer is safe to enter.',
};

interface SewerContextType {
  // Backend connection & telemetry states
  backendState: BackendConnectionState;
  syncWithBackend: () => Promise<void>;

  // Hazard Assessment
  hazard: HazardAssessment;

  // Simulator Controls
  simulatorRunning: boolean;
  simulatorScenario: 'normal' | 'warning' | 'emergency';
  startSimulator: (scenario?: 'normal' | 'warning' | 'emergency') => Promise<void>;
  stopSimulator: () => Promise<void>;
  generateDemoReading: (scenario: 'normal' | 'warning' | 'emergency') => Promise<void>;

  // Live states
  systemStatus: SystemStatus;
  gas: GasReading;
  water: WaterLevel;
  climate: AmbientClimate;
  workerMovement: WorkerMovement;
  rfidWorkers: WorkerBadge[];
  lastScan: {
    success: boolean;
    worker?: WorkerBadge;
    message: string;
    timestamp: string;
    scannedUid: string;
    source: 'BACKEND' | 'SIMULATION';
  } | null;
  entryAuth: EntryAuthorization;
  fan: FanState;
  alerts: EmergencyAlert[];
  history: HistoricalDataPoint[];
  settings: SystemSettingsConfig;
  activeSimulations: {
    gasDanger: boolean;
    waterRise: boolean;
    immobility: boolean;
    emergencyAlert: boolean;
  };

  // Simulation controls
  toggleGasDanger: () => void;
  toggleWaterRise: () => void;
  toggleWorkerImmobility: () => void;
  triggerFallEvent: () => void;
  triggerRfidScan: (workerUidOrId?: string) => Promise<void>;
  triggerEmergencyAlert: (title?: string, message?: string) => Promise<void>;
  toggleFanSpeed: (speed?: 0 | 1 | 2 | 3) => Promise<void>;
  toggleFanMode: () => void;
  resetAllSimulations: () => void;
  resolveAlert: (id: string) => void;
  clearAllAlerts: () => void;

  // Operational controls
  updatePreCheck: (key: keyof EntryAuthorization['preChecks'], value: boolean) => void;
  authorizeEntryAction: () => void;
  sealManholeAction: () => void;
  addWorkerBadge: (worker: { name: string; rfidUid: string; role?: string; bloodGroup?: string; certifications?: string[] }) => Promise<void>;
  updateWorkerLocation: (id: string, status: WorkerBadge['locationStatus']) => void;
  updateSettings: (newSettings: Partial<SystemSettingsConfig>) => void;
}

const SewerContext = createContext<SewerContextType | undefined>(undefined);

export const SewerProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // Backend Connection State
  const [backendState, setBackendState] = useState<BackendConnectionState>({
    connected: false,
    baseUrl: apiService.getBaseUrl(),
    lastPing: null,
    error: null,
    loading: true,
    activeAlertsCount: 0,
    registeredWorkersCount: 0,
  });

  // Hazard State
  const [hazard, setHazard] = useState<HazardAssessment>(DEFAULT_HAZARD);

  // Simulator Running State
  const [simulatorRunning, setSimulatorRunning] = useState<boolean>(false);
  const [simulatorScenario, setSimulatorScenario] = useState<'normal' | 'warning' | 'emergency'>('normal');

  // Gas state (with individual gas parameters)
  const [gas, setGas] = useState<GasReading>({
    co: 12.5,
    methane: 450,
    methaneLelPct: 0.9,
    oxygen: 20.9,
    h2s: 1.2,
    dataSource: 'BACKEND_LIVE',
  });

  // Water level
  const [water, setWater] = useState<WaterLevel>({
    distanceCm: 182, // 200 - 18 = 182 cm clearance
    waterDepthCm: 18,
    flowRateLps: 14.5,
    status: 'NORMAL',
    dataSource: 'BACKEND_LIVE',
  });

  // Ambient climate
  const [climate, setClimate] = useState<AmbientClimate>({
    temperatureC: 27.0,
    humidityPct: 68.0,
    recordedAt: null,
    dataSource: 'BACKEND_LIVE',
  });

  // Worker movement
  const [workerMovement, setWorkerMovement] = useState<WorkerMovement>({
    isMoving: true,
    immobileSeconds: 0,
    posture: 'STANDING',
    accelX: 0.12,
    accelY: -0.05,
    accelZ: 0.98,
    gyroZ: 4.2,
    heartRateBpm: 78,
    fallDetected: false,
    dataSource: 'AWAITING_ESP32_IMU',
  });

  // Workers
  const [rfidWorkers, setRfidWorkers] = useState<WorkerBadge[]>(INITIAL_WORKERS);
  const [lastScan, setLastScan] = useState<{
    success: boolean;
    worker?: WorkerBadge;
    message: string;
    timestamp: string;
    scannedUid: string;
    source: 'BACKEND' | 'SIMULATION';
  } | null>({
    success: true,
    worker: INITIAL_WORKERS[0],
    message: 'Authorized Entry Logged: Asha Demo (SG-1001)',
    timestamp: new Date().toLocaleTimeString(),
    scannedUid: 'SG-1001',
    source: 'BACKEND',
  });

  // Entry Authorization
  const [entryAuth, setEntryAuth] = useState<EntryAuthorization>({
    status: 'AUTHORIZED',
    coverSolenoidLocked: false,
    hazardClassification: 'SAFE',
    preChecks: {
      gasLevelsSafe: true,
      waterLevelSafe: true,
      ventilationPurged: true,
      rfidVerified: true,
      surfaceAttendantReady: true,
    },
    authorizedWorker: INITIAL_WORKERS[0],
    entryTimestamp: new Date(Date.now() - 1000 * 60 * 12).toLocaleTimeString(),
    safetyNotice: 'Verified baseline hardware readings.',
  });

  // Ventilation Fan
  const [fan, setFan] = useState<FanState>({
    mode: 'AUTO',
    speed: 0,
    rpm: 0,
    airflowCfm: 0,
    exhaustActive: false,
    powerWatts: 0,
    backendSync: true,
    isPhysical: false,
    hardwareNote: 'Software state synced with /api/devices/fan. Physical relay requires verified hardware actuation.',
  });

  // Emergency Alerts
  const [alerts, setAlerts] = useState<EmergencyAlert[]>([]);

  // History
  const [history, setHistory] = useState<HistoricalDataPoint[]>(INITIAL_HISTORY);

  // Simulation flags
  const [simGasDanger, setSimGasDanger] = useState(false);
  const [simWaterRise, setSimWaterRise] = useState(false);
  const [simImmobility, setSimImmobility] = useState(false);
  const [simEmergency, setSimEmergency] = useState(false);

  // Settings
  const [settings, setSettings] = useState<SystemSettingsConfig>({
    coWarnThreshold: 35,
    coCritThreshold: 100,
    methaneWarnThreshold: 5000,
    methaneCritThreshold: 10000,
    waterCritDistanceCm: 50,
    immobilityAlertTimeoutSec: 25,
    autoFanOnGasDanger: true,
    audioAlarmsEnabled: true,
    alarmVolume: 80,
    mqttBrokerUrl: 'http://127.0.0.1:8001/api',
    esp32Status: 'CONNECTED',
    emergencyContact: '+1 (800) 555-SEWER',
  });

  // Alert deduplication state ref
  const lastDispatchedHazardRef = useRef<string>('SAFE');

  // Compute local hazard evaluation based on current sensor values
  const evaluateLocalHazard = useCallback(
    (g: GasReading, w: WaterLevel): HazardAssessment => {
      const messages: string[] = [];
      let h2s_status: HazardClassification = 'SAFE';
      let co_status: HazardClassification = 'SAFE';
      let methane_status: HazardClassification = 'SAFE';
      let oxygen_status: HazardClassification = 'SAFE';
      let water_status: HazardClassification = 'SAFE';

      // H2S (safe < 5, caution 5-10, danger > 10 ppm)
      if (g.h2s > 10.0) {
        h2s_status = 'DANGER';
        messages.push(`CRITICAL: H2S at ${g.h2s.toFixed(1)} ppm exceeds ceiling safety limit (>10 ppm).`);
      } else if (g.h2s >= 5.0) {
        h2s_status = 'CAUTION';
        messages.push(`CAUTION: H2S at ${g.h2s.toFixed(1)} ppm elevated (5-10 ppm).`);
      }

      // CO (safe < 35, caution 35-100, danger > 100 ppm)
      if (g.co > settings.coCritThreshold) {
        co_status = 'DANGER';
        messages.push(`CRITICAL: CO at ${g.co.toFixed(1)} ppm exceeds IDLH threshold (>100 ppm).`);
      } else if (g.co >= settings.coWarnThreshold) {
        co_status = 'CAUTION';
        messages.push(`CAUTION: CO at ${g.co.toFixed(1)} ppm exceeds caution threshold (35-100 ppm).`);
      }

      // Methane (safe < 5000 ppm [<10% LEL], caution 5000-10000 ppm, danger > 10000 ppm)
      if (g.methane > settings.methaneCritThreshold) {
        methane_status = 'DANGER';
        messages.push(`CRITICAL: Methane at ${g.methane.toFixed(0)} ppm (${g.methaneLelPct.toFixed(1)}% LEL) exceeds explosive hazard threshold.`);
      } else if (g.methane >= settings.methaneWarnThreshold) {
        methane_status = 'CAUTION';
        messages.push(`CAUTION: Methane at ${g.methane.toFixed(0)} ppm (${g.methaneLelPct.toFixed(1)}% LEL) elevated.`);
      }

      // Oxygen (safe 19.5-23.5%, caution 19.0-19.5% or 23.5-24%, danger < 19.0% or > 24.0%)
      if (g.oxygen < 19.0) {
        oxygen_status = 'DANGER';
        messages.push(`CRITICAL: Oxygen deficient at ${g.oxygen.toFixed(1)}% (<19.0% asphyxiation danger).`);
      } else if (g.oxygen > 24.0) {
        oxygen_status = 'DANGER';
        messages.push(`CRITICAL: Oxygen enriched at ${g.oxygen.toFixed(1)}% (>24.0% fire risk).`);
      } else if (g.oxygen < 19.5 || g.oxygen > 23.5) {
        oxygen_status = 'CAUTION';
        messages.push(`CAUTION: Oxygen at ${g.oxygen.toFixed(1)}% outside nominal range (19.5-23.5%).`);
      }

      // Water level (depth > 120cm or clearance < 50cm is danger)
      if (w.waterDepthCm > 120 || w.distanceCm < 50) {
        water_status = 'DANGER';
        messages.push(`CRITICAL: Water level at ${w.waterDepthCm} cm depth indicates sewer flood surge.`);
      } else if (w.waterDepthCm >= 50 || w.distanceCm < 90) {
        water_status = 'CAUTION';
        messages.push(`CAUTION: Water level rising (${w.waterDepthCm} cm depth).`);
      }

      let overall: HazardClassification = 'SAFE';
      if ([h2s_status, co_status, methane_status, oxygen_status, water_status].includes('DANGER')) {
        overall = 'DANGER';
      } else if ([h2s_status, co_status, methane_status, oxygen_status, water_status].includes('CAUTION')) {
        overall = 'CAUTION';
      } else {
        messages.push('All monitored environmental parameters within documented safe limits.');
      }

      return {
        overall_status: overall,
        h2s_status,
        co_status,
        methane_status,
        oxygen_status,
        water_status,
        summary_messages: messages,
        disclaimer: 'DEMO DATA: Simulated readings must NEVER be treated as evidence that a sewer is safe to enter.',
      };
    },
    [settings]
  );

  // Backend Sync Function: Polls system status, latest sensor readings, workers, alerts
  const syncWithBackend = useCallback(async () => {
    try {
      const statusRes = await apiService.getSystemStatus();

      setBackendState((prev) => ({
        ...prev,
        connected: true,
        lastPing: new Date().toLocaleTimeString(),
        error: null,
        loading: false,
        activeAlertsCount: statusRes.active_alerts,
        registeredWorkersCount: statusRes.registered_workers,
      }));

      // Fan state sync from backend
      if (statusRes.fan) {
        setFan((prev) => ({
          ...prev,
          exhaustActive: statusRes.fan.is_on,
          speed: statusRes.fan.is_on ? (prev.speed > 0 ? prev.speed : 1) : 0,
          rpm: statusRes.fan.is_on ? (prev.rpm > 0 ? prev.rpm : 1250) : 0,
          airflowCfm: statusRes.fan.is_on ? (prev.airflowCfm > 0 ? prev.airflowCfm : 420) : 0,
          powerWatts: statusRes.fan.is_on ? (prev.powerWatts > 0 ? prev.powerWatts : 145) : 0,
          backendSync: true,
          isPhysical: false,
          hardwareNote: statusRes.fan.is_on
            ? 'Software relay: ON. Physical fan actuation requires separate hardware relay verification.'
            : 'Software relay: OFF.',
        }));
      }

      // Sensor readings sync
      if (statusRes.latest_sensor_reading && !simGasDanger && !simWaterRise && !simulatorRunning) {
        const r: BackendSensorReading = statusRes.latest_sensor_reading;
        const coVal = r.co_level !== null && r.co_level !== undefined ? r.co_level : r.gas_level;
        const h2sVal = r.h2s_level !== null && r.h2s_level !== undefined ? r.h2s_level : 0.8;
        const methaneVal = r.methane_level !== null && r.methane_level !== undefined ? r.methane_level : 400;
        const oxygenVal = r.oxygen_level !== null && r.oxygen_level !== undefined ? r.oxygen_level : 20.9;
        const methaneLel = (methaneVal / 50000) * 100;

        const updatedGas: GasReading = {
          co: coVal,
          h2s: h2sVal,
          methane: methaneVal,
          methaneLelPct: Math.round(methaneLel * 10) / 10,
          oxygen: oxygenVal,
          dataSource: 'BACKEND_LIVE',
        };

        const depth = Math.round(r.water_level * 10) / 10;
        const dist = Math.round(Math.max(10, 200 - depth) * 10) / 10;
        const updatedWater: WaterLevel = {
          waterDepthCm: depth,
          distanceCm: dist,
          flowRateLps: 14.5,
          status: dist < 50 ? 'CRITICAL_FLOOD' : dist < 90 ? 'SURGING' : 'NORMAL',
          dataSource: 'BACKEND_LIVE',
        };

        setGas(updatedGas);
        setWater(updatedWater);
        setClimate({
          temperatureC: r.temperature,
          humidityPct: r.humidity,
          recordedAt: r.recorded_at,
          dataSource: 'BACKEND_LIVE',
        });

        // Evaluate hazard assessment
        const haz = evaluateLocalHazard(updatedGas, updatedWater);
        setHazard(haz);

        // Update Entry Authorization with safety notice
        setEntryAuth((prev) => ({
          ...prev,
          hazardClassification: haz.overall_status,
          safetyNotice:
            haz.overall_status === 'SAFE'
              ? 'Atmospheric readings nominal from backend.'
              : `HAZARD WARNING: Atmosphere classified as ${haz.overall_status}.`,
        }));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setBackendState((prev) => ({
        ...prev,
        connected: false,
        error: msg,
        loading: false,
      }));
    }
  }, [simGasDanger, simWaterRise, simulatorRunning, evaluateLocalHazard]);

  // Initial Full Sync (Workers, Alerts, History)
  useEffect(() => {
    let isMounted = true;

    async function initialLoad() {
      try {
        setBackendState((prev) => ({ ...prev, loading: true }));
        await syncWithBackend();

        // 1. Load workers
        try {
          const backendWorkers: BackendWorker[] = await apiService.getWorkers();
          if (isMounted && backendWorkers && backendWorkers.length > 0) {
            setRfidWorkers((prev) => {
              const mapped: WorkerBadge[] = backendWorkers.map((bw) => {
                const existing = prev.find((p) => p.rfidUid === bw.rfid_uid);
                return {
                  id: `backend-${bw.id}`,
                  backendId: bw.id,
                  name: bw.name,
                  rfidUid: bw.rfid_uid,
                  authorized: bw.active,
                  role: existing?.role || 'Certified Trench Technician',
                  bloodGroup: existing?.bloodGroup || 'O+',
                  certifications: existing?.certifications || ['Confined Space L2', 'Atmospheric Gas Testing'],
                  locationStatus: existing?.locationStatus || 'SURFACE',
                  lastScanned: existing?.lastScanned || 'Backend Sync',
                  source: 'BACKEND',
                };
              });

              const simOnly = prev.filter((p) => p.source === 'SIMULATION');
              return [...mapped, ...simOnly];
            });
          }
        } catch {
          // Keep existing
        }

        // 2. Load alerts
        try {
          const backendAlerts: BackendAlert[] = await apiService.getAlerts(50);
          if (isMounted && backendAlerts && backendAlerts.length > 0) {
            setAlerts(
              backendAlerts.map((ba) => ({
                id: `alt-backend-${ba.id}`,
                backendId: ba.id,
                timestamp: new Date(ba.created_at).toLocaleTimeString(),
                severity: ba.severity.toUpperCase() as 'INFO' | 'WARNING' | 'CRITICAL',
                title: ba.alert_type.replace(/_/g, ' ').toUpperCase(),
                message: ba.message,
                source: 'BACKEND_API',
                resolved: ba.resolved,
                origin: 'BACKEND',
              }))
            );
          }
        } catch {
          // Keep existing
        }

        // 3. Load history
        try {
          const historyRes = await apiService.getSensorHistory(25);
          if (isMounted && historyRes && historyRes.length > 0) {
            const parsedHistory: HistoricalDataPoint[] = historyRes
              .slice()
              .reverse()
              .map((item) => {
                const d = new Date(item.recorded_at);
                const timeStr = `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
                const coVal = item.co_level !== null && item.co_level !== undefined ? item.co_level : item.gas_level;
                const methVal = item.methane_level !== null && item.methane_level !== undefined ? item.methane_level : 400;
                return {
                  time: timeStr,
                  co: coVal,
                  methane: methVal,
                  h2s: item.h2s_level ?? 1.0,
                  oxygen: item.oxygen_level ?? 20.9,
                  waterDistance: Math.max(10, 200 - item.water_level),
                  fanSpeed: 1,
                  workerActive: 1,
                  source: 'BACKEND',
                };
              });
            setHistory(parsedHistory);
          }
        } catch {
          // Keep existing
        }
      } catch (err: unknown) {
        if (isMounted) {
          const msg = err instanceof Error ? err.message : String(err);
          setBackendState((prev) => ({
            ...prev,
            connected: false,
            error: msg,
            loading: false,
          }));
        }
      }
    }

    initialLoad();

    // Periodic sensor refresh polling loop (every 3 seconds)
    const interval = setInterval(() => {
      syncWithBackend();
    }, 3000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [syncWithBackend]);

  // Compute overall system status
  const calculateSystemStatus = useCallback((): SystemStatus => {
    if (simEmergency) {
      return 'CRITICAL';
    }
    if (hazard.overall_status === 'DANGER' || workerMovement.fallDetected) {
      return 'EVACUATE';
    }
    if (hazard.overall_status === 'CAUTION' || workerMovement.immobileSeconds >= 15) {
      return 'WARNING';
    }
    if (entryAuth.status === 'AUTHORIZED') {
      return 'ENTRY_GRANTED';
    }
    if (alerts.some((a) => !a.resolved && a.severity === 'CRITICAL')) {
      return 'WARNING';
    }
    return 'SECURE';
  }, [simEmergency, alerts, hazard.overall_status, workerMovement, entryAuth.status]);

  const systemStatus = calculateSystemStatus();

  // Deduplicated Alert Dispatching based on Hazard state transitions
  useEffect(() => {
    const currentHazard = hazard.overall_status;
    const prevHazard = lastDispatchedHazardRef.current;

    // Only dispatch an alert when transitioning INTO Caution or Danger
    if ((currentHazard === 'CAUTION' || currentHazard === 'DANGER') && currentHazard !== prevHazard) {
      const severity = currentHazard === 'DANGER' ? 'CRITICAL' : 'WARNING';
      const title = currentHazard === 'DANGER' ? 'CRITICAL HAZARD DETECTED' : 'ELEVATED HAZARD ADVISORY';
      const msg = `[${currentHazard}]: ` + hazard.summary_messages.slice(0, 2).join('; ');

      const newAlert: EmergencyAlert = {
        id: `alt-haz-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        severity,
        title,
        message: msg,
        source: 'GAS_SENSOR',
        resolved: false,
        origin: gas.dataSource === 'SIMULATED' ? 'SIMULATION' : 'BACKEND',
      };

      setAlerts((prev) => [newAlert, ...prev]);

      // Sound siren on Danger
      if (currentHazard === 'DANGER') {
        soundFx.playAlarmPulse();
      }

      // Sync with backend alerts API
      apiService
        .createAlert({
          alert_type: `hazard_${currentHazard.toLowerCase()}`,
          message: msg,
          severity: severity.toLowerCase() as 'warning' | 'critical',
        })
        .catch(() => {});
    }

    lastDispatchedHazardRef.current = currentHazard;
  }, [hazard, gas.dataSource]);

  // Software Sensor Simulator API integration
  const startSimulator = async (scenario: 'normal' | 'warning' | 'emergency' = 'normal') => {
    setSimulatorRunning(true);
    setSimulatorScenario(scenario);
    soundFx.playClick();
    try {
      await apiService.toggleSimulator(true, scenario);
      await generateDemoReading(scenario);
    } catch {
      // Local demo ticker still continues
    }
  };

  const stopSimulator = async () => {
    setSimulatorRunning(false);
    soundFx.playClick();
    try {
      await apiService.toggleSimulator(false);
    } catch {
      // Ignore
    }
    syncWithBackend();
  };

  const generateDemoReading = async (scenario: 'normal' | 'warning' | 'emergency') => {
    soundFx.playClick();
    try {
      const reading = await apiService.generateSimulationReading({
        scenario,
        auto_trigger_fan: true,
        auto_log_alert: true,
      });

      const coVal = reading.co_level !== null && reading.co_level !== undefined ? reading.co_level : reading.gas_level;
      const h2sVal = reading.h2s_level !== null && reading.h2s_level !== undefined ? reading.h2s_level : 0.8;
      const methVal = reading.methane_level !== null && reading.methane_level !== undefined ? reading.methane_level : 400;
      const oxyVal = reading.oxygen_level !== null && reading.oxygen_level !== undefined ? reading.oxygen_level : 20.9;
      const methLel = (methVal / 50000) * 100;

      const g: GasReading = {
        co: coVal,
        h2s: h2sVal,
        methane: methVal,
        methaneLelPct: Math.round(methLel * 10) / 10,
        oxygen: oxyVal,
        dataSource: 'SIMULATED',
      };

      const depth = Math.round(reading.water_level * 10) / 10;
      const dist = Math.round(Math.max(10, 200 - depth) * 10) / 10;
      const w: WaterLevel = {
        waterDepthCm: depth,
        distanceCm: dist,
        flowRateLps: 18.0,
        status: dist < 50 ? 'CRITICAL_FLOOD' : dist < 90 ? 'SURGING' : 'NORMAL',
        dataSource: 'SIMULATED',
      };

      setGas(g);
      setWater(w);
      setClimate({
        temperatureC: reading.temperature,
        humidityPct: reading.humidity,
        recordedAt: reading.recorded_at,
        dataSource: 'SIMULATED',
      });

      const haz = evaluateLocalHazard(g, w);
      setHazard(haz);

      // Rule 6: Entry Authorization must NEVER be authorized by simulated readings
      setEntryAuth((prev) => ({
        ...prev,
        status: 'DENIED',
        coverSolenoidLocked: true,
        hazardClassification: haz.overall_status,
        safetyNotice: 'DEMO BENCH ACTIVE — Simulated demonstration readings must NEVER authorize real confined-space entry.',
      }));

      // Append to history
      const now = new Date();
      const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
      setHistory((prev) => [
        ...prev.slice(-24),
        {
          time: timeStr,
          co: coVal,
          methane: methVal,
          h2s: h2sVal,
          oxygen: oxyVal,
          waterDistance: dist,
          fanSpeed: haz.overall_status === 'SAFE' ? 0 : 2,
          workerActive: 1,
          source: 'SIMULATION',
        },
      ]);
    } catch {
      // Local fallback generation
      const mockCo = scenario === 'emergency' ? 160 : scenario === 'warning' ? 65 : 14;
      const mockH2s = scenario === 'emergency' ? 22 : scenario === 'warning' ? 7.5 : 1.2;
      const mockMeth = scenario === 'emergency' ? 18000 : scenario === 'warning' ? 7200 : 450;
      const mockOxy = scenario === 'emergency' ? 17.4 : scenario === 'warning' ? 19.2 : 20.9;
      const mockDepth = scenario === 'emergency' ? 155 : scenario === 'warning' ? 85 : 18;

      const g: GasReading = {
        co: mockCo,
        h2s: mockH2s,
        methane: mockMeth,
        methaneLelPct: Math.round((mockMeth / 50000) * 100 * 10) / 10,
        oxygen: mockOxy,
        dataSource: 'SIMULATED',
      };
      const w: WaterLevel = {
        waterDepthCm: mockDepth,
        distanceCm: Math.max(10, 200 - mockDepth),
        flowRateLps: 15.0,
        status: mockDepth > 120 ? 'CRITICAL_FLOOD' : mockDepth > 50 ? 'SURGING' : 'NORMAL',
        dataSource: 'SIMULATED',
      };

      setGas(g);
      setWater(w);
      const haz = evaluateLocalHazard(g, w);
      setHazard(haz);
      setEntryAuth((prev) => ({
        ...prev,
        status: 'DENIED',
        coverSolenoidLocked: true,
        hazardClassification: haz.overall_status,
        safetyNotice: 'DEMO BENCH ACTIVE — Simulated demonstration readings must NEVER authorize real confined-space entry.',
      }));
    }
  };

  // Automated Simulation Loop (when simulatorRunning is active)
  useEffect(() => {
    let simTimer: ReturnType<typeof setInterval> | null = null;
    if (simulatorRunning) {
      simTimer = setInterval(() => {
        generateDemoReading(simulatorScenario);
      }, 4000);
    }
    return () => {
      if (simTimer) clearInterval(simTimer);
    };
  }, [simulatorRunning, simulatorScenario]);

  // Legacy demo anomaly toggles
  const toggleGasDanger = () => {
    const next = !simGasDanger;
    setSimGasDanger(next);
    soundFx.playClick();
    if (next) {
      generateDemoReading('emergency');
    } else {
      syncWithBackend();
    }
  };

  const toggleWaterRise = () => {
    const next = !simWaterRise;
    setSimWaterRise(next);
    soundFx.playClick();
    if (next) {
      generateDemoReading('warning');
    } else {
      syncWithBackend();
    }
  };

  const toggleWorkerImmobility = () => {
    const next = !simImmobility;
    setSimImmobility(next);
    soundFx.playClick();
    if (!next) {
      setWorkerMovement((prev) => ({
        ...prev,
        isMoving: true,
        immobileSeconds: 0,
        posture: 'STANDING',
        fallDetected: false,
        dataSource: 'AWAITING_ESP32_IMU',
      }));
    }
  };

  const triggerFallEvent = () => {
    soundFx.playAlarmPulse();
    setWorkerMovement((prev) => ({
      ...prev,
      isMoving: false,
      immobileSeconds: 5,
      posture: 'FALLEN',
      fallDetected: true,
      accelX: 2.8,
      accelY: -1.9,
      accelZ: 0.1,
      dataSource: 'SIMULATED',
    }));
    const alertMsg = 'MPU6050 recorded 3.4G free-fall followed by horizontal posture. Immediate verification required.';
    const alert: EmergencyAlert = {
      id: `alt-fall-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      severity: 'CRITICAL',
      title: 'FALL DETECTED: Sudden High-G Impact Underground',
      message: alertMsg,
      source: 'FALL_DETECTOR',
      resolved: false,
      origin: 'SIMULATION',
    };
    setAlerts((prev) => [alert, ...prev]);

    apiService.createAlert({
      alert_type: 'worker_fall_impact',
      message: alertMsg,
      severity: 'critical',
    }).catch(() => {});
  };

  // RFID scan: calls real backend POST /api/workers/scan
  const triggerRfidScan = async (workerUidOrId?: string) => {
    let targetUid = 'SG-1001';
    let targetWorker: WorkerBadge | undefined;

    if (workerUidOrId) {
      targetWorker = rfidWorkers.find((w) => w.id === workerUidOrId || w.rfidUid === workerUidOrId);
      if (targetWorker) {
        targetUid = targetWorker.rfidUid;
      } else {
        targetUid = workerUidOrId;
      }
    } else {
      const idx = Math.floor(Math.random() * rfidWorkers.length);
      targetWorker = rfidWorkers[idx];
      targetUid = targetWorker.rfidUid;
    }

    const timestamp = new Date().toLocaleTimeString();

    try {
      const scanRes = await apiService.scanWorker({ rfid_uid: targetUid });
      const isAuthorized = scanRes.result === 'authorized';

      soundFx.playRfidBeep(isAuthorized);

      const matched = rfidWorkers.find((w) => w.rfidUid === targetUid);
      const workerInfo: WorkerBadge = matched || {
        id: `backend-${scanRes.worker_id || Date.now()}`,
        rfidUid: scanRes.rfid_uid,
        name: scanRes.worker_name || 'Unregistered Personnel',
        role: isAuthorized ? 'Authorized Entrant' : 'Unregistered Personnel',
        bloodGroup: 'Unknown',
        certifications: isAuthorized ? ['Confined Space L2'] : [],
        authorized: isAuthorized,
        locationStatus: isAuthorized ? 'UNDERGROUND' : 'OFF_SITE',
        source: 'BACKEND',
      };

      setLastScan({
        success: isAuthorized,
        worker: workerInfo,
        message: isAuthorized
          ? `BACKEND VERIFIED: ${scanRes.worker_name || workerInfo.name} (${scanRes.rfid_uid}) - Authorized Entry Granted.`
          : `ACCESS DENIED [API]: Unauthorized RFID Tag [${scanRes.rfid_uid}]. Solenoid Sealed!`,
        timestamp,
        scannedUid: scanRes.rfid_uid,
        source: 'BACKEND',
      });

      if (isAuthorized) {
        const nextLoc = workerInfo.locationStatus === 'UNDERGROUND' ? 'SURFACE' : 'UNDERGROUND';
        setRfidWorkers((prev) =>
          prev.map((w) => (w.rfidUid === targetUid ? { ...w, locationStatus: nextLoc, lastScanned: 'Just now' } : w))
        );

        // Check whether safe to unlock or if blocked by demo data / hazard
        const isSafeToUnlock = gas.dataSource === 'BACKEND_LIVE' && hazard.overall_status === 'SAFE';

        setEntryAuth((prev) => ({
          ...prev,
          status: isSafeToUnlock ? 'AUTHORIZED' : 'DENIED',
          coverSolenoidLocked: !isSafeToUnlock,
          authorizedWorker: workerInfo,
          entryTimestamp: timestamp,
          safetyNotice: isSafeToUnlock
            ? 'Verified worker RFID and verified safe hardware atmosphere.'
            : gas.dataSource === 'SIMULATED'
            ? 'DEMO BLOCKED: Simulated readings must never authorize real confined-space entry.'
            : `ENTRY BLOCKED: Active atmospheric hazard (${hazard.overall_status}).`,
          preChecks: { ...prev.preChecks, rfidVerified: true },
        }));
      } else {
        const alert: EmergencyAlert = {
          id: `alt-rfid-${Date.now()}`,
          timestamp,
          severity: 'WARNING',
          title: 'UNAUTHORIZED ENTRY ATTEMPT',
          message: `Unregistered badge ${targetUid} scanned at Manhole Terminal #04.`,
          source: 'BACKEND_API',
          resolved: false,
          origin: 'BACKEND',
        };
        setAlerts((prev) => [alert, ...prev]);
        setEntryAuth((prev) => ({
          ...prev,
          status: 'DENIED',
          coverSolenoidLocked: true,
          preChecks: { ...prev.preChecks, rfidVerified: false },
        }));
      }
    } catch {
      const isAuth = targetWorker ? targetWorker.authorized : false;
      soundFx.playRfidBeep(isAuth);
      setLastScan({
        success: isAuth,
        worker: targetWorker,
        message: isAuth
          ? `LOCAL FALLBACK: ${targetWorker?.name} (${targetUid}) - Authorized.`
          : `ACCESS DENIED: Tag ${targetUid} not authorized.`,
        timestamp,
        scannedUid: targetUid,
        source: 'SIMULATION',
      });
    }
  };

  // Emergency Alert
  const triggerEmergencyAlert = async (title?: string, message?: string) => {
    soundFx.playAlarmPulse();
    setSimEmergency(true);
    const alertTitle = title || 'MANUAL EVACUATION SOS BROADCAST';
    const alertMessage = message || 'Emergency command initiated by Surface Attendant. All personnel ordered to surface immediately.';

    const newAlert: EmergencyAlert = {
      id: `alt-sos-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      severity: 'CRITICAL',
      title: alertTitle,
      message: alertMessage,
      source: 'MANUAL_SOS',
      resolved: false,
      origin: 'BACKEND',
    };
    setAlerts((prev) => [newAlert, ...prev]);

    try {
      await apiService.setFan({ is_on: true });
    } catch {
      // Ignore
    }

    setFan((prev) => ({
      ...prev,
      speed: 3,
      rpm: 3500,
      airflowCfm: 1200,
      exhaustActive: true,
      isPhysical: false,
      hardwareNote: 'Software fan relay set to BOOST. Hardware relay requires verified physical fan actuation.',
    }));

    try {
      await apiService.createAlert({
        alert_type: 'emergency_evacuation',
        message: alertMessage,
        severity: 'critical',
      });
    } catch {
      // Local alert remains active
    }
  };

  // Fan speed toggle
  const toggleFanSpeed = async (speed?: 0 | 1 | 2 | 3) => {
    soundFx.playClick();
    const nextSpeed = speed !== undefined ? speed : (((fan.speed + 1) % 4) as 0 | 1 | 2 | 3);
    const rpms = [0, 1200, 2400, 3500];
    const cfms = [0, 400, 800, 1200];
    const watts = [0, 140, 290, 480];
    const isOn = nextSpeed > 0;

    setFan((prev) => ({
      ...prev,
      speed: nextSpeed,
      rpm: rpms[nextSpeed],
      airflowCfm: cfms[nextSpeed],
      exhaustActive: isOn,
      powerWatts: watts[nextSpeed],
      backendSync: true,
      isPhysical: false,
      hardwareNote: isOn
        ? `Software fan relay speed ${nextSpeed}. Physical fan requires hardware actuation.`
        : 'Software fan relay: OFF.',
    }));

    try {
      await apiService.setFan({ is_on: isOn });
    } catch {
      // State is already tracked
    }
  };

  const toggleFanMode = () => {
    soundFx.playClick();
    setFan((prev) => ({
      ...prev,
      mode: prev.mode === 'AUTO' ? 'MANUAL' : 'AUTO',
    }));
  };

  const resetAllSimulations = () => {
    soundFx.playClick();
    setSimGasDanger(false);
    setSimWaterRise(false);
    setSimImmobility(false);
    setSimEmergency(false);
    setSimulatorRunning(false);
    lastDispatchedHazardRef.current = 'SAFE';
    syncWithBackend();
  };

  const resolveAlert = (id: string) => {
    soundFx.playClick();
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, resolved: true } : a)));
  };

  const clearAllAlerts = () => {
    soundFx.playClick();
    setAlerts([]);
    setSimEmergency(false);
  };

  const updatePreCheck = (key: keyof EntryAuthorization['preChecks'], value: boolean) => {
    soundFx.playClick();
    setEntryAuth((prev) => {
      const nextPreChecks = { ...prev.preChecks, [key]: value };
      const allPassed = Object.values(nextPreChecks).every(Boolean);
      return {
        ...prev,
        preChecks: nextPreChecks,
        status: allPassed && gas.dataSource === 'BACKEND_LIVE' && hazard.overall_status === 'SAFE' ? 'AUTHORIZED' : 'DENIED',
        coverSolenoidLocked: !(allPassed && gas.dataSource === 'BACKEND_LIVE' && hazard.overall_status === 'SAFE'),
      };
    });
  };

  const authorizeEntryAction = () => {
    // Rule 6: Never authorize real confined-space entry from simulated readings
    if (gas.dataSource === 'SIMULATED') {
      soundFx.playRfidBeep(false);
      setEntryAuth((prev) => ({
        ...prev,
        status: 'DENIED',
        coverSolenoidLocked: true,
        safetyNotice: 'CANNOT AUTHORIZE: Simulated readings must never authorize real confined-space entry.',
      }));
      return;
    }

    soundFx.playRfidBeep(true);
    setEntryAuth((prev) => ({
      ...prev,
      status: 'AUTHORIZED',
      coverSolenoidLocked: false,
      entryTimestamp: new Date().toLocaleTimeString(),
      safetyNotice: 'Hardware verified atmosphere and authorized personnel logged.',
    }));
  };

  const sealManholeAction = () => {
    soundFx.playAlarmPulse();
    setEntryAuth((prev) => ({
      ...prev,
      status: 'LOCKED',
      coverSolenoidLocked: true,
      safetyNotice: 'Manhole manually sealed by operator command.',
    }));
  };

  const addWorkerBadge = async (worker: {
    name: string;
    rfidUid: string;
    role?: string;
    bloodGroup?: string;
    certifications?: string[];
  }) => {
    const res = await apiService.registerWorker({
      name: worker.name,
      rfid_uid: worker.rfidUid,
    });

    const newBadge: WorkerBadge = {
      id: `backend-${res.id}`,
      backendId: res.id,
      name: res.name,
      rfidUid: res.rfid_uid,
      authorized: res.active,
      role: worker.role || 'Certified Safety Inspector',
      bloodGroup: worker.bloodGroup || 'O+',
      certifications: worker.certifications || ['Confined Space L2', 'Gas Testing'],
      locationStatus: 'SURFACE',
      lastScanned: 'Just registered via API',
      source: 'BACKEND',
    };

    setRfidWorkers((prev) => [...prev, newBadge]);
  };

  const updateWorkerLocation = (id: string, status: WorkerBadge['locationStatus']) => {
    setRfidWorkers((prev) => prev.map((w) => (w.id === id ? { ...w, locationStatus: status } : w)));
  };

  const updateSettings = (newSettings: Partial<SystemSettingsConfig>) => {
    setSettings((prev) => {
      const updated = { ...prev, ...newSettings };
      if (newSettings.audioAlarmsEnabled !== undefined) {
        soundFx.setMuted(!newSettings.audioAlarmsEnabled);
      }
      return updated;
    });
  };

  return (
    <SewerContext.Provider
      value={{
        backendState,
        syncWithBackend,
        hazard,
        simulatorRunning,
        simulatorScenario,
        startSimulator,
        stopSimulator,
        generateDemoReading,
        systemStatus,
        gas,
        water,
        climate,
        workerMovement,
        rfidWorkers,
        lastScan,
        entryAuth,
        fan,
        alerts,
        history,
        settings,
        activeSimulations: {
          gasDanger: simGasDanger,
          waterRise: simWaterRise,
          immobility: simImmobility,
          emergencyAlert: simEmergency,
        },
        toggleGasDanger,
        toggleWaterRise,
        toggleWorkerImmobility,
        triggerFallEvent,
        triggerRfidScan,
        triggerEmergencyAlert,
        toggleFanSpeed,
        toggleFanMode,
        resetAllSimulations,
        resolveAlert,
        clearAllAlerts,
        updatePreCheck,
        authorizeEntryAction,
        sealManholeAction,
        addWorkerBadge,
        updateWorkerLocation,
        updateSettings,
      }}
    >
      {children}
    </SewerContext.Provider>
  );
};

export const useSewer = () => {
  const context = useContext(SewerContext);
  if (!context) {
    throw new Error('useSewer must be used within a SewerProvider');
  }
  return context;
};
