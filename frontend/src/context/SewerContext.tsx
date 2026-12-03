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
  HardwareTelemetry,
} from '../types/sewer';
import {
  apiService,
  type BackendSensorReading,
  type BackendWorker,
  type BackendAlert,
  type HazardAssessment,
  type WorkerScanOut,
} from '../services/api';
import { soundFx } from '../utils/audioAlert';
import { calculateWaterLevelPct, classifyWaterSensorState } from '../utils/waterLevel';

const INITIAL_WORKERS: WorkerBadge[] = [];

const EMPTY_HARDWARE: HardwareTelemetry = {
  deviceId: 'ESP32-SEWER-01',
  deviceOnline: false,
  connectionStatus: 'OFFLINE',
  lastSeenAt: null,
  secondsSinceLastSeen: null,
  wifiRssi: null,
  wifiConnected: false,
  lastHttpStatus: null,
  lastSuccessfulUploadAt: null,
  lastUploadFailureAt: null,
  lastUploadError: null,
  uploadSuccessCount: null,
  uploadFailCount: null,
  queueDepth: null,
  uptimeMs: null,
  firmwareVersion: null,
  coRaw: null,
  coMv: null,
  methaneRaw: null,
  methaneMv: null,
  water1Cm: null,
  water2Cm: null,
  water1Online: null,
  water2Online: null,
  mpuOnline: null,
  imuChip: null,
  accelX: null,
  accelY: null,
  accelZ: null,
  accelMagnitude: null,
  gyroX: null,
  gyroY: null,
  gyroZ: null,
  gyroMagnitude: null,
  imuTempC: null,
  fallDetected: false,
  rfidOnline: null,
  workerUid: null,
  workerPresent: false,
  gasSensorsValid: null,
  waterSensorsValid: null,
  gasDanger: false,
  gasWarning: false,
  waterDanger: false,
  waterWarning: false,
  workerEmergency: false,
  sensorFault: false,
  safetyStatus: null,
  buzzerOn: false,
  fanOn: false,
  ledState: null,
  statusReason: null,
  recordedAt: null,
};

const DEFAULT_HAZARD: HazardAssessment = {
  overall_status: 'SAFE',
  h2s_status: 'SAFE',
  co_status: 'SAFE',
  methane_status: 'SAFE',
  oxygen_status: 'SAFE',
  water_status: 'SAFE',
  summary_messages: ['Awaiting live ESP32 hardware telemetry or simulator run.'],
  disclaimer:
    'PROTOTYPE SAFETY NOTICE: MQ sensors are uncalibrated raw ADC channels and are NOT certified for real human-life confined-space entry.',
};

export type DataViewMode = 'HARDWARE_LIVE' | 'HARDWARE_OFFLINE' | 'SIMULATOR';

interface SewerContextType {
  backendState: BackendConnectionState;
  hardware: HardwareTelemetry;
  dataMode: DataViewMode;
  syncWithBackend: () => Promise<void>;
  exitSimulatorMode: () => void;

  hazard: HazardAssessment;

  simulatorRunning: boolean;
  simulatorScenario: 'normal' | 'warning' | 'emergency';
  startSimulator: (scenario?: 'normal' | 'warning' | 'emergency') => Promise<void>;
  stopSimulator: () => Promise<void>;
  generateDemoReading: (scenario: 'normal' | 'warning' | 'emergency') => Promise<void>;

  systemStatus: SystemStatus;
  gas: GasReading;
  water: WaterLevel;
  climate: AmbientClimate;
  workerMovement: WorkerMovement;
  rfidWorkers: WorkerBadge[];
  workerScans: WorkerScanOut[];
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

  toggleGasDanger: () => void;
  toggleWaterRise: () => void;
  toggleWorkerImmobility: () => void;
  triggerFallEvent: () => void;
  triggerRfidScan: (workerUidOrId?: string) => Promise<void>;
  triggerEmergencyAlert: (title?: string, message?: string) => Promise<void>;
  toggleFanSpeed: (speed?: 0 | 1 | 2 | 3) => Promise<void>;
  toggleFanMode: () => void;
  resetAllSimulations: () => void;
  resolveAlert: (id: string) => Promise<void>;
  clearAllAlerts: () => void;

  updatePreCheck: (key: keyof EntryAuthorization['preChecks'], value: boolean) => void;
  authorizeEntryAction: () => void;
  sealManholeAction: () => void;
  addWorkerBadge: (worker: {
    name: string;
    rfidUid: string;
    role?: string;
    bloodGroup?: string;
    certifications?: string[];
  }) => Promise<void>;
  updateWorkerLocation: (id: string, status: WorkerBadge['locationStatus']) => void;
  updateSettings: (newSettings: Partial<SystemSettingsConfig>) => void;
}

const SewerContext = createContext<SewerContextType | undefined>(undefined);

export const SewerProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [backendState, setBackendState] = useState<BackendConnectionState>({
    connected: false,
    baseUrl: apiService.getBaseUrl(),
    lastPing: null,
    error: null,
    loading: true,
    activeAlertsCount: 0,
    registeredWorkersCount: 0,
    deviceOnline: false,
    deviceStatus: 'OFFLINE',
    deviceLastSeenAt: null,
  });

  const [hardware, setHardware] = useState<HardwareTelemetry>(EMPTY_HARDWARE);
  const [hazard, setHazard] = useState<HazardAssessment>(DEFAULT_HAZARD);

  const [simulatorRunning, setSimulatorRunning] = useState<boolean>(false);
  const [simulatorScenario, setSimulatorScenario] = useState<'normal' | 'warning' | 'emergency'>('normal');
  const [manualSimView, setManualSimView] = useState<boolean>(false);

  const [gas, setGas] = useState<GasReading>({
    co: null,
    methane: null,
    methaneLelPct: null,
    oxygen: null,
    h2s: null,
    coRaw: null,
    coMv: null,
    methaneRaw: null,
    methaneMv: null,
    dataSource: 'HARDWARE_OFFLINE',
  });

  const [water, setWater] = useState<WaterLevel>({
    distanceCm: null,
    water1Cm: null,
    water2Cm: null,
    water1Pct: null,
    water2Pct: null,
    water1Online: null,
    water2Online: null,
    waterDepthCm: null,
    flowRateLps: null,
    status: 'OFFLINE',
    dataSource: 'HARDWARE_OFFLINE',
  });

  const [climate, setClimate] = useState<AmbientClimate>({
    temperatureC: null,
    humidityPct: null,
    imuTempC: null,
    recordedAt: null,
    dataSource: 'HARDWARE_OFFLINE',
  });

  const [workerMovement, setWorkerMovement] = useState<WorkerMovement>({
    isMoving: false,
    immobileSeconds: 0,
    posture: 'OFFLINE',
    accelX: null,
    accelY: null,
    accelZ: null,
    accelMagnitude: null,
    gyroX: null,
    gyroY: null,
    gyroZ: null,
    heartRateBpm: null,
    fallDetected: false,
    mpuOnline: null,
    imuChip: null,
    dataSource: 'HARDWARE_OFFLINE',
  });

  const [rfidWorkers, setRfidWorkers] = useState<WorkerBadge[]>(INITIAL_WORKERS);
  const [workerScans, setWorkerScans] = useState<WorkerScanOut[]>([]);
  const [lastScan, setLastScan] = useState<SewerContextType['lastScan']>(null);

  const [entryAuth, setEntryAuth] = useState<EntryAuthorization>({
    status: 'LOCKED',
    coverSolenoidLocked: true,
    hazardClassification: 'SAFE',
    preChecks: {
      gasLevelsSafe: false,
      waterLevelSafe: false,
      ventilationPurged: false,
      rfidVerified: false,
      surfaceAttendantReady: false,
    },
    authorizedWorker: null,
    safetyNotice: 'Awaiting live ESP32 hardware verification.',
  });

  const [fan, setFan] = useState<FanState>({
    mode: 'AUTO',
    speed: 0,
    rpm: 0,
    airflowCfm: 0,
    exhaustActive: false,
    powerWatts: 0,
    backendSync: false,
    isPhysical: false,
    hardwareNote: 'Awaiting ESP32 physical relay telemetry (GPIO 27).',
  });

  const [alerts, setAlerts] = useState<EmergencyAlert[]>([]);
  const [history, setHistory] = useState<HistoricalDataPoint[]>([]);

  const [simGasDanger, setSimGasDanger] = useState(false);
  const [simWaterRise, setSimWaterRise] = useState(false);
  const [simImmobility, setSimImmobility] = useState(false);
  const [simEmergency, setSimEmergency] = useState(false);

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
    mqttBrokerUrl: apiService.getBaseUrl(),
    esp32Status: 'DISCONNECTED',
    emergencyContact: '+1 (800) 555-SEWER',
  });

  const prevHwSafetyRef = useRef<string>('SAFE');
  const lastHwReadingIdRef = useRef<number | null>(null);
  const lastAlertCountRef = useRef<number>(-1);
  const lastSyncExtrasAtRef = useRef<number>(0);
  const rfidWorkersRef = useRef<WorkerBadge[]>(rfidWorkers);
  useEffect(() => {
    rfidWorkersRef.current = rfidWorkers;
  }, [rfidWorkers]);

  const isSimulatorMode = simulatorRunning || simGasDanger || simWaterRise || simImmobility || manualSimView;
  const dataMode: DataViewMode = isSimulatorMode
    ? 'SIMULATOR'
    : backendState.deviceOnline
    ? 'HARDWARE_LIVE'
    : 'HARDWARE_OFFLINE';

  // Simulator hazard computation
  const evaluateSimulatorHazard = useCallback(
    (g: GasReading, w: WaterLevel): HazardAssessment => {
      const messages: string[] = [];
      let h2s_status: HazardClassification = 'SAFE';
      let co_status: HazardClassification = 'SAFE';
      let methane_status: HazardClassification = 'SAFE';
      let oxygen_status: HazardClassification = 'SAFE';
      let water_status: HazardClassification = 'SAFE';

      const h2s = g.h2s ?? 0;
      const co = g.co ?? 0;
      const methane = g.methane ?? 0;
      const methaneLel = g.methaneLelPct ?? 0;
      const oxygen = g.oxygen ?? 20.9;
      const depth = w.waterDepthCm ?? 0;
      const dist = w.distanceCm ?? 200;

      if (h2s > 10.0) {
        h2s_status = 'DANGER';
        messages.push(`CRITICAL: H2S at ${h2s.toFixed(1)} ppm exceeds ceiling limit (>10 ppm).`);
      } else if (h2s >= 5.0) {
        h2s_status = 'CAUTION';
        messages.push(`CAUTION: H2S at ${h2s.toFixed(1)} ppm elevated (5-10 ppm).`);
      }

      if (co > settings.coCritThreshold) {
        co_status = 'DANGER';
        messages.push(`CRITICAL: CO at ${co.toFixed(1)} ppm exceeds danger threshold.`);
      } else if (co >= settings.coWarnThreshold) {
        co_status = 'CAUTION';
        messages.push(`CAUTION: CO at ${co.toFixed(1)} ppm exceeds warning threshold.`);
      }

      if (methane > settings.methaneCritThreshold) {
        methane_status = 'DANGER';
        messages.push(`CRITICAL: Methane at ${methane.toFixed(0)} ppm (${methaneLel.toFixed(1)}% LEL) exceeds explosive threshold.`);
      } else if (methane >= settings.methaneWarnThreshold) {
        methane_status = 'CAUTION';
        messages.push(`CAUTION: Methane at ${methane.toFixed(0)} ppm (${methaneLel.toFixed(1)}% LEL) elevated.`);
      }

      if (oxygen < 19.0) {
        oxygen_status = 'DANGER';
        messages.push(`CRITICAL: Oxygen deficient at ${oxygen.toFixed(1)}%.`);
      } else if (oxygen > 24.0) {
        oxygen_status = 'DANGER';
        messages.push(`CRITICAL: Oxygen enriched at ${oxygen.toFixed(1)}%.`);
      } else if (oxygen < 19.5 || oxygen > 23.5) {
        oxygen_status = 'CAUTION';
        messages.push(`CAUTION: Oxygen at ${oxygen.toFixed(1)}% outside nominal range.`);
      }

      if (depth > 120 || dist < 50) {
        water_status = 'DANGER';
        messages.push(`CRITICAL: Simulated water depth at ${depth} cm indicates flood surge.`);
      } else if (depth >= 50 || dist < 90) {
        water_status = 'CAUTION';
        messages.push(`CAUTION: Simulated water level rising (${depth} cm depth).`);
      }

      let overall: HazardClassification = 'SAFE';
      if ([h2s_status, co_status, methane_status, oxygen_status, water_status].includes('DANGER')) {
        overall = 'DANGER';
      } else if ([h2s_status, co_status, methane_status, oxygen_status, water_status].includes('CAUTION')) {
        overall = 'CAUTION';
      } else {
        messages.push('All simulated environmental parameters within demo baseline limits.');
      }

      return {
        overall_status: overall,
        h2s_status,
        co_status,
        methane_status,
        oxygen_status,
        water_status,
        summary_messages: messages,
        disclaimer: 'SIMULATOR DATA: Demonstration values only — never treat as real hardware measurements.',
      };
    },
    [settings]
  );

  // Build hardware hazard assessment directly from ESP32 hardware reading
  const buildHardwareHazard = (r: BackendSensorReading, online: boolean): HazardAssessment => {
    const coRaw = r.co_raw ?? 0;
    const ch4Raw = r.methane_raw ?? 0;
    const gasValid = r.gas_sensors_valid ?? (coRaw > 10 && ch4Raw > 10);

    const co_status: HazardClassification = !gasValid || coRaw <= 10
      ? 'CAUTION'
      : coRaw >= 3400
      ? 'CRITICAL'
      : coRaw >= 3000 || (r.gas_danger && coRaw >= 2000)
      ? 'DANGER'
      : coRaw >= 2000 || (r.gas_warning && coRaw >= ch4Raw)
      ? 'CAUTION'
      : 'SAFE';
    const methane_status: HazardClassification = !gasValid || ch4Raw <= 10
      ? 'CAUTION'
      : ch4Raw >= 3400
      ? 'CRITICAL'
      : ch4Raw >= 3000 || (r.gas_danger && ch4Raw >= 2000)
      ? 'DANGER'
      : ch4Raw >= 2000 || (r.gas_warning && ch4Raw >= coRaw)
      ? 'CAUTION'
      : 'SAFE';

    const w1Tier = classifyWaterSensorState(r.water1_cm, r.water1_online);
    const w2Tier = classifyWaterSensorState(r.water2_cm, r.water2_online);
    const water_status: HazardClassification =
      w1Tier === 'CRITICAL' || w2Tier === 'CRITICAL'
        ? 'CRITICAL'
        : r.water_danger || w1Tier === 'DANGER' || w2Tier === 'DANGER'
        ? 'DANGER'
        : r.water_warning || w1Tier === 'CAUTION' || w2Tier === 'CAUTION' || w1Tier === 'OFFLINE' || w2Tier === 'OFFLINE'
        ? 'CAUTION'
        : 'SAFE';

    const isCritText = Boolean(r.status_reason && r.status_reason.includes('CRITICAL'));
    const overall: HazardClassification =
      isCritText || r.fall_detected || r.worker_emergency || co_status === 'CRITICAL' || methane_status === 'CRITICAL' || water_status === 'CRITICAL'
        ? 'CRITICAL'
        : r.safety_status === 'DANGER' || r.gas_danger || r.water_danger
        ? 'DANGER'
        : r.safety_status === 'CAUTION' || r.gas_warning || r.water_warning || r.sensor_fault
        ? 'CAUTION'
        : 'SAFE';

    const msgs: string[] = [];
    if (!online) {
      msgs.push(`ESP32 DEVICE OFFLINE — Last reading recorded at ${new Date(r.recorded_at).toLocaleString()}.`);
    }
    if (r.status_reason) {
      msgs.push(r.status_reason);
    } else if (overall === 'SAFE') {
      msgs.push('All connected ESP32 sensors within configured local safety thresholds.');
    }

    return {
      overall_status: overall === 'CRITICAL' ? 'DANGER' : overall,
      h2s_status: 'SAFE',
      co_status: co_status === 'CRITICAL' ? 'DANGER' : co_status,
      methane_status: methane_status === 'CRITICAL' ? 'DANGER' : methane_status,
      oxygen_status: 'SAFE',
      water_status: water_status === 'CRITICAL' ? 'DANGER' : water_status,
      summary_messages: msgs,
      disclaimer:
        'PROTOTYPE HARDWARE: MQ-7/MQ-4 report uncalibrated raw 12-bit ADC values (not certified ppm). Local safety runs independently on ESP32.',
    };
  };

  const applyLatestScanFromBackend = useCallback((scan: WorkerScanOut | null | undefined, workersList: WorkerBadge[]) => {
    if (!scan) return;
    const isAuth = scan.result === 'authorized';
    const matched = workersList.find((w) => w.rfidUid.toUpperCase() === scan.rfid_uid.toUpperCase());
    const workerObj: WorkerBadge = matched || {
      id: `backend-${scan.worker_id || scan.rfid_uid}`,
      backendId: scan.worker_id || undefined,
      rfidUid: scan.rfid_uid,
      name: scan.worker_name || 'Unregistered Card',
      role: isAuth ? 'Registered Worker' : 'Unregistered Personnel',
      bloodGroup: 'N/A',
      certifications: isAuth ? ['Registered RFID'] : [],
      authorized: isAuth,
      locationStatus: isAuth ? 'UNDERGROUND' : 'OFF_SITE',
      lastScanned: new Date(scan.scanned_at).toLocaleTimeString(),
      source: 'BACKEND',
    };

    setLastScan({
      success: isAuth,
      worker: workerObj,
      message: isAuth
        ? `HARDWARE / API VERIFIED: ${workerObj.name} (${scan.rfid_uid}) — Authorized`
        : `ACCESS DENIED: Unregistered RFID UID [${scan.rfid_uid}]`,
      timestamp: new Date(scan.scanned_at).toLocaleTimeString(),
      scannedUid: scan.rfid_uid,
      source: 'BACKEND',
    });
  }, []);

  const mapBackendAlerts = (backendAlerts: BackendAlert[]): EmergencyAlert[] =>
    backendAlerts.map((ba) => {
      const srcUpper = (ba.source || '').toLowerCase();
      const origin: EmergencyAlert['origin'] =
        srcUpper === 'hardware' || ba.alert_type.startsWith('hardware_')
          ? 'HARDWARE'
          : srcUpper === 'simulator' || ba.alert_type.startsWith('demo_')
          ? 'SIMULATION'
          : 'BACKEND';
      return {
        id: `alt-backend-${ba.id}`,
        backendId: ba.id,
        timestamp: new Date(ba.created_at).toLocaleTimeString(),
        severity: ba.severity.toUpperCase() as 'INFO' | 'WARNING' | 'CRITICAL',
        title: ba.alert_type.replace(/_/g, ' ').toUpperCase(),
        message: ba.message,
        source: origin === 'HARDWARE' ? 'HARDWARE' : 'BACKEND_API',
        resolved: ba.resolved,
        origin,
      };
    });

  const refreshAlertsAndHistory = useCallback(async (forceAll = false) => {
    try {
      const [backendAlerts, scans] = await Promise.all([
        apiService.getAlerts(60),
        apiService.getWorkerScans(20).catch(() => [] as WorkerScanOut[]),
      ]);
      setAlerts(mapBackendAlerts(backendAlerts));
      setWorkerScans(scans);
    } catch {
      // Keep existing
    }

    if (!isSimulatorMode || forceAll) {
      try {
        const hwHist = await apiService.getSensorHistory(30, 'hardware');
        const parsed: HistoricalDataPoint[] = hwHist
          .slice()
          .reverse()
          .map((item) => {
            const d = new Date(item.recorded_at);
            const timeStr = `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}:${d.getSeconds().toString().padStart(2, '0')}`;
            const validWater = [item.water1_cm, item.water2_cm].filter((v): v is number => v !== null && v !== undefined && v >= 0);
            return {
              time: timeStr,
              co: item.co_raw ?? null,
              methane: item.methane_raw ?? null,
              coRaw: item.co_raw ?? null,
              methaneRaw: item.methane_raw ?? null,
              waterDistance: validWater.length > 0 ? Math.min(...validWater) : null,
              water1Cm: item.water1_cm ?? null,
              water2Cm: item.water2_cm ?? null,
              fanSpeed: item.fan_on ? 3 : 0,
              workerActive: item.worker_present ? 1 : 0,
              source: 'HARDWARE',
            };
          });
        setHistory(parsed);
      } catch {
        // Keep existing
      }
    }
  }, [isSimulatorMode]);

  const syncWithBackend = useCallback(async () => {
    try {
      const statusRes = await apiService.getSystemStatus();
      const devOnline = Boolean(statusRes.device_online);
      const devStatus = devOnline ? 'ONLINE' : 'OFFLINE';

      setBackendState((prev) => ({
        ...prev,
        connected: true,
        lastPing: new Date().toLocaleTimeString(),
        error: null,
        loading: false,
        activeAlertsCount: statusRes.active_alerts,
        registeredWorkersCount: statusRes.registered_workers,
        deviceOnline: devOnline,
        deviceStatus: devStatus,
        deviceLastSeenAt: statusRes.device_last_seen_at || null,
      }));

      setSettings((prev) => ({
        ...prev,
        esp32Status: devOnline ? 'CONNECTED' : 'DISCONNECTED',
      }));

      const dev = statusRes.hardware_device;
      const hwReading = statusRes.latest_hardware_reading;

      if (hwReading || dev) {
        const hw: HardwareTelemetry = {
          deviceId: dev?.device_id || hwReading?.device_id || 'ESP32-SEWER-01',
          deviceOnline: devOnline,
          connectionStatus: devStatus,
          lastSeenAt: dev?.last_seen_at || hwReading?.recorded_at || null,
          secondsSinceLastSeen: dev?.seconds_since_last_seen ?? null,
          wifiRssi: dev?.wifi_rssi ?? hwReading?.wifi_rssi ?? null,
          wifiConnected: Boolean(devOnline && (dev?.wifi_connected ?? true)),
          lastHttpStatus: dev?.last_http_status ?? null,
          lastSuccessfulUploadAt: dev?.last_successful_upload_at ?? dev?.last_seen_at ?? hwReading?.recorded_at ?? null,
          lastUploadFailureAt: dev?.last_upload_failure_at ?? null,
          lastUploadError: dev?.last_upload_error ?? null,
          uploadSuccessCount: dev?.upload_success_count ?? null,
          uploadFailCount: dev?.upload_fail_count ?? null,
          queueDepth: dev?.queue_depth ?? null,
          uptimeMs: dev?.uptime_ms ?? hwReading?.uptime_ms ?? null,
          firmwareVersion: dev?.firmware_version ?? null,
          coRaw: hwReading?.co_raw ?? dev?.co_raw ?? null,
          coMv: hwReading?.co_mv ?? dev?.co_mv ?? null,
          methaneRaw: hwReading?.methane_raw ?? dev?.methane_raw ?? null,
          methaneMv: hwReading?.methane_mv ?? dev?.methane_mv ?? null,
          water1Cm: hwReading?.water1_cm ?? dev?.water1_cm ?? null,
          water2Cm: hwReading?.water2_cm ?? dev?.water2_cm ?? null,
          water1Online: hwReading?.water1_online ?? dev?.water1_online ?? null,
          water2Online: hwReading?.water2_online ?? dev?.water2_online ?? null,
          mpuOnline: hwReading?.mpu_online ?? dev?.mpu_online ?? null,
          imuChip: hwReading?.imu_chip ?? dev?.imu_chip ?? null,
          accelX: hwReading?.accel_x ?? null,
          accelY: hwReading?.accel_y ?? null,
          accelZ: hwReading?.accel_z ?? null,
          accelMagnitude: hwReading?.accel_magnitude ?? null,
          gyroX: hwReading?.gyro_x ?? null,
          gyroY: hwReading?.gyro_y ?? null,
          gyroZ: hwReading?.gyro_z ?? null,
          gyroMagnitude: hwReading?.gyro_magnitude ?? null,
          imuTempC: hwReading?.imu_temp_c ?? null,
          fallDetected: Boolean(hwReading?.fall_detected ?? dev?.fall_detected ?? false),
          rfidOnline: hwReading?.rfid_online ?? dev?.rfid_online ?? null,
          workerUid: hwReading?.worker_uid ?? dev?.worker_uid ?? null,
          workerPresent: Boolean(hwReading?.worker_present ?? dev?.worker_present ?? false),
          gasSensorsValid:
            hwReading?.gas_sensors_valid ??
            dev?.gas_sensors_valid ??
            (hwReading?.co_raw !== undefined && hwReading?.co_raw !== null && hwReading?.methane_raw !== undefined && hwReading?.methane_raw !== null
              ? hwReading.co_raw > 10 && hwReading.methane_raw > 10
              : null),
          waterSensorsValid:
            hwReading?.water_sensors_valid ??
            dev?.water_sensors_valid ??
            (hwReading?.water1_online !== undefined || hwReading?.water2_online !== undefined
              ? Boolean(hwReading?.water1_online) && hwReading?.water2_online !== false
              : null),
          gasDanger: Boolean(hwReading?.gas_danger ?? dev?.gas_danger ?? false),
          gasWarning: Boolean(hwReading?.gas_warning ?? false),
          waterDanger: Boolean(hwReading?.water_danger ?? dev?.water_danger ?? false),
          waterWarning: Boolean(hwReading?.water_warning ?? false),
          workerEmergency: Boolean(hwReading?.worker_emergency ?? dev?.worker_emergency ?? false),
          sensorFault: Boolean(hwReading?.sensor_fault ?? dev?.sensor_fault ?? false),
          safetyStatus: (hwReading?.safety_status ?? dev?.safety_status ?? null) as HazardClassification | null,
          buzzerOn: Boolean(hwReading?.buzzer_on ?? dev?.buzzer_on ?? false),
          fanOn: Boolean(hwReading?.fan_on ?? dev?.fan_on ?? false),
          ledState: hwReading?.led_state ?? dev?.led_state ?? null,
          statusReason: hwReading?.status_reason ?? dev?.status_reason ?? null,
          recordedAt: hwReading?.recorded_at || dev?.last_seen_at || null,
        };
        setHardware(hw);
      }

      if (!isSimulatorMode) {
        if (hwReading) {
          const srcTag = devOnline ? 'HARDWARE_LIVE' : 'HARDWARE_OFFLINE';
          const r = hwReading;

          setGas({
            co: null,
            methane: null,
            methaneLelPct: null,
            oxygen: null,
            h2s: null,
            coRaw: r.co_raw ?? null,
            coMv: r.co_mv ?? null,
            methaneRaw: r.methane_raw ?? null,
            methaneMv: r.methane_mv ?? null,
            dataSource: srcTag,
          });

          const validDistances = [r.water1_cm, r.water2_cm].filter(
            (v): v is number => v !== null && v !== undefined && v >= 0
          );
          const minDist = validDistances.length > 0 ? Math.round(Math.min(...validDistances) * 10) / 10 : null;
          setWater({
            distanceCm: minDist,
            water1Cm: r.water1_cm ?? null,
            water2Cm: r.water2_cm ?? null,
            water1Pct: calculateWaterLevelPct(r.water1_cm, r.water1_online),
            water2Pct: calculateWaterLevelPct(r.water2_cm, r.water2_online),
            water1Online: r.water1_online ?? null,
            water2Online: r.water2_online ?? null,
            waterDepthCm: null,
            flowRateLps: null,
            status: !devOnline
              ? 'OFFLINE'
              : r.water_danger
              ? 'CRITICAL_FLOOD'
              : r.water_warning
              ? 'SURGING'
              : minDist !== null
              ? 'NORMAL'
              : 'OFFLINE',
            dataSource: srcTag,
          });

          setClimate({
            temperatureC: r.temperature ?? null,
            humidityPct: r.humidity ?? null,
            imuTempC: r.imu_temp_c ?? null,
            recordedAt: r.recorded_at,
            dataSource: srcTag,
          });

          const isFall = Boolean(r.fall_detected);
          const isMpuOn = Boolean(r.mpu_online);
          const gyroMag = r.gyro_magnitude ?? 0;
          setWorkerMovement({
            isMoving: isMpuOn && !isFall && gyroMag > 0.15,
            immobileSeconds: 0,
            posture: !isMpuOn ? 'OFFLINE' : isFall ? 'FALLEN' : 'STANDING',
            accelX: r.accel_x ?? null,
            accelY: r.accel_y ?? null,
            accelZ: r.accel_z ?? null,
            accelMagnitude: r.accel_magnitude ?? null,
            gyroX: r.gyro_x ?? null,
            gyroY: r.gyro_y ?? null,
            gyroZ: r.gyro_z ?? null,
            heartRateBpm: null,
            fallDetected: isFall,
            mpuOnline: r.mpu_online ?? null,
            imuChip: r.imu_chip ?? null,
            dataSource: srcTag,
          });

          const fanIsOn = Boolean(r.fan_on);
          setFan((prev) => ({
            ...prev,
            mode: 'AUTO',
            exhaustActive: fanIsOn,
            speed: fanIsOn ? 3 : 0,
            rpm: fanIsOn ? 3500 : 0,
            airflowCfm: fanIsOn ? 1200 : 0,
            powerWatts: fanIsOn ? 12 : 0,
            backendSync: true,
            isPhysical: devOnline,
            hardwareNote: devOnline
              ? fanIsOn
                ? 'Physical 12V Fan Relay: ON (Controlled by ESP32 GPIO 27)'
                : 'Physical 12V Fan Relay: OFF (Controlled by ESP32 GPIO 27)'
              : 'ESP32 offline — last known physical fan state shown.',
          }));

          const haz = buildHardwareHazard(r, devOnline);
          setHazard(haz);

          if (devOnline && haz.overall_status === 'DANGER' && prevHwSafetyRef.current !== 'DANGER') {
            soundFx.playAlarmPulse();
          }
          prevHwSafetyRef.current = devOnline ? haz.overall_status : 'OFFLINE';

          const matchedWorker =
            r.worker_present && r.worker_uid && r.worker_uid !== 'NONE'
              ? rfidWorkersRef.current.find((w) => w.rfidUid.toUpperCase() === r.worker_uid!.toUpperCase()) || {
                  id: `hw-${r.worker_uid}`,
                  rfidUid: r.worker_uid,
                  name: `Tag ${r.worker_uid}`,
                  role: 'Hardware RFID Tag',
                  bloodGroup: 'N/A',
                  certifications: [],
                  authorized: false,
                  locationStatus: 'UNDERGROUND' as const,
                  source: 'BACKEND' as const,
                }
              : null;

          const safeToEnter = devOnline && haz.overall_status === 'SAFE' && Boolean(r.worker_present);
          setEntryAuth((prev) => ({
            ...prev,
            status: !devOnline ? 'LOCKED' : haz.overall_status === 'DANGER' ? 'EMERGENCY_LOCKDOWN' : safeToEnter ? 'AUTHORIZED' : 'DENIED',
            coverSolenoidLocked: !safeToEnter,
            hazardClassification: haz.overall_status,
            authorizedWorker: matchedWorker,
            preChecks: {
              ...prev.preChecks,
              gasLevelsSafe: devOnline && !r.gas_danger && !r.gas_warning && r.gas_sensors_valid !== false && !r.sensor_fault,
              waterLevelSafe: devOnline && !r.water_danger && !r.water_warning && Boolean(r.water1_online || r.water2_online),
              ventilationPurged: fanIsOn || (devOnline && haz.overall_status === 'SAFE'),
              rfidVerified: Boolean(r.worker_present && r.worker_uid && r.worker_uid !== 'NONE'),
            },
            safetyNotice: !devOnline
              ? 'ESP32 DEVICE OFFLINE — Cannot verify real-time hardware safety.'
              : haz.overall_status === 'SAFE'
              ? 'Live ESP32 hardware sensors nominal.'
              : `HARDWARE ${haz.overall_status}: ${r.status_reason || 'Check sensor telemetry.'}`,
          }));
        } else {
          // No hardware readings ever received yet
          setHazard({
            ...DEFAULT_HAZARD,
            overall_status: 'CAUTION',
            summary_messages: ['ESP32 DEVICE OFFLINE — Awaiting first hardware packet at POST /api/sensors.'],
          });
          setGas({
            co: null,
            methane: null,
            methaneLelPct: null,
            oxygen: null,
            h2s: null,
            coRaw: null,
            coMv: null,
            methaneRaw: null,
            methaneMv: null,
            dataSource: 'HARDWARE_OFFLINE',
          });
          setWater({
            distanceCm: null,
            water1Cm: null,
            water2Cm: null,
            water1Pct: null,
            water2Pct: null,
            water1Online: null,
            water2Online: null,
            waterDepthCm: null,
            flowRateLps: null,
            status: 'OFFLINE',
            dataSource: 'HARDWARE_OFFLINE',
          });
          setClimate({
            temperatureC: null,
            humidityPct: null,
            imuTempC: null,
            recordedAt: null,
            dataSource: 'HARDWARE_OFFLINE',
          });
        }

        if (statusRes.latest_worker_scan) {
          applyLatestScanFromBackend(statusRes.latest_worker_scan, rfidWorkersRef.current);
        }
      }

      // Refresh alerts & hardware history when new reading/alert arrives or every 6s
      const curHwId = hwReading?.id ?? null;
      const nowMs = Date.now();
      if (
        curHwId !== lastHwReadingIdRef.current ||
        statusRes.active_alerts !== lastAlertCountRef.current ||
        nowMs - lastSyncExtrasAtRef.current >= 6000
      ) {
        lastHwReadingIdRef.current = curHwId;
        lastAlertCountRef.current = statusRes.active_alerts;
        lastSyncExtrasAtRef.current = nowMs;
        refreshAlertsAndHistory();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setBackendState((prev) => ({
        ...prev,
        connected: false,
        deviceOnline: false,
        deviceStatus: 'OFFLINE',
        error: msg,
        loading: false,
      }));
      setSettings((prev) => ({ ...prev, esp32Status: 'DISCONNECTED' }));
    }
  }, [isSimulatorMode, applyLatestScanFromBackend, refreshAlertsAndHistory]);

  // Initial worker load (runs once on mount)
  useEffect(() => {
    let isMounted = true;
    async function loadWorkersInitial() {
      try {
        setBackendState((prev) => ({ ...prev, loading: true }));
        const backendWorkers: BackendWorker[] = await apiService.getWorkers();
        if (isMounted && backendWorkers) {
          setRfidWorkers(
            backendWorkers.map((bw) => ({
              id: `backend-${bw.id}`,
              backendId: bw.id,
              name: bw.name,
              rfidUid: bw.rfid_uid,
              authorized: bw.active,
              role: 'Certified Trench Technician',
              bloodGroup: 'N/A',
              certifications: ['Confined Space L2'],
              locationStatus: 'SURFACE',
              lastScanned: 'Registered in DB',
              source: 'BACKEND',
            }))
          );
        }
      } catch {
        // Keep empty list if offline
      }
      if (isMounted) {
        await refreshAlertsAndHistory(true);
        await syncWithBackend();
      }
    }
    loadWorkersInitial();
    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live 2-second backend polling loop
  useEffect(() => {
    const interval = setInterval(() => {
      syncWithBackend();
    }, 2000);

    return () => {
      clearInterval(interval);
    };
  }, [syncWithBackend]);

  const calculateSystemStatus = useCallback((): SystemStatus => {
    if (simEmergency) return 'CRITICAL';
    if (hazard.overall_status === 'DANGER' || workerMovement.fallDetected) return 'EVACUATE';
    if (hazard.overall_status === 'CAUTION') return 'WARNING';
    if (!isSimulatorMode && !backendState.deviceOnline) return 'WARNING';
    if (entryAuth.status === 'AUTHORIZED') return 'ENTRY_GRANTED';
    if (alerts.some((a) => !a.resolved && a.severity === 'CRITICAL')) return 'WARNING';
    return 'SECURE';
  }, [simEmergency, hazard.overall_status, workerMovement.fallDetected, isSimulatorMode, backendState.deviceOnline, entryAuth.status, alerts]);

  const systemStatus = calculateSystemStatus();

  const exitSimulatorMode = useCallback(() => {
    soundFx.playClick();
    setSimGasDanger(false);
    setSimWaterRise(false);
    setSimImmobility(false);
    setSimEmergency(false);
    setSimulatorRunning(false);
    setManualSimView(false);
    refreshAlertsAndHistory(true);
    syncWithBackend();
  }, [refreshAlertsAndHistory, syncWithBackend]);

  // Software Simulator controls (kept separate from hardware)
  const startSimulator = async (scenario: 'normal' | 'warning' | 'emergency' = 'normal') => {
    setManualSimView(true);
    setSimulatorRunning(true);
    setSimulatorScenario(scenario);
    soundFx.playClick();
    try {
      await apiService.toggleSimulator(true, scenario);
      await generateDemoReading(scenario);
    } catch {
      await generateDemoReading(scenario);
    }
  };

  const stopSimulator = async () => {
    setSimulatorRunning(false);
    setManualSimView(false);
    soundFx.playClick();
    try {
      await apiService.toggleSimulator(false);
    } catch {
      // Ignore
    }
    refreshAlertsAndHistory(true);
    syncWithBackend();
  };

  const generateDemoReading = async (scenario: 'normal' | 'warning' | 'emergency') => {
    setManualSimView(true);
    soundFx.playClick();
    try {
      const reading = await apiService.generateSimulationReading({
        scenario,
        auto_trigger_fan: true,
        auto_log_alert: true,
      });

      const coVal = reading.co_level ?? reading.gas_level ?? 15;
      const h2sVal = reading.h2s_level ?? 1.0;
      const methVal = reading.methane_level ?? 500;
      const oxyVal = reading.oxygen_level ?? 20.9;
      const methLel = (methVal / 50000) * 100;

      const g: GasReading = {
        co: coVal,
        h2s: h2sVal,
        methane: methVal,
        methaneLelPct: Math.round(methLel * 10) / 10,
        oxygen: oxyVal,
        coRaw: null,
        coMv: null,
        methaneRaw: null,
        methaneMv: null,
        dataSource: 'SIMULATED',
      };

      const depth = Math.round((reading.water_level ?? 18) * 10) / 10;
      const dist = Math.round(Math.max(10, 200 - depth) * 10) / 10;
      const simPct = calculateWaterLevelPct(dist, true);
      const w: WaterLevel = {
        waterDepthCm: depth,
        distanceCm: dist,
        water1Cm: dist,
        water2Cm: dist,
        water1Pct: simPct,
        water2Pct: simPct,
        water1Online: true,
        water2Online: true,
        flowRateLps: 18.0,
        status: dist < 50 ? 'CRITICAL_FLOOD' : dist < 90 ? 'SURGING' : 'NORMAL',
        dataSource: 'SIMULATED',
      };

      setGas(g);
      setWater(w);
      setClimate({
        temperatureC: reading.temperature,
        humidityPct: reading.humidity,
        imuTempC: null,
        recordedAt: reading.recorded_at,
        dataSource: 'SIMULATED',
      });

      const haz = evaluateSimulatorHazard(g, w);
      setHazard(haz);
      setEntryAuth((prev) => ({
        ...prev,
        status: 'DENIED',
        coverSolenoidLocked: true,
        hazardClassification: haz.overall_status,
        safetyNotice: 'SIMULATOR DATA ACTIVE — Demonstration readings never authorize physical sewer entry.',
      }));

      const now = new Date();
      const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
      setHistory((prev) => [
        ...prev.filter((h) => h.source === 'SIMULATION').slice(-24),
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
      refreshAlertsAndHistory();
    } catch {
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
        coRaw: null,
        coMv: null,
        methaneRaw: null,
        methaneMv: null,
        dataSource: 'SIMULATED',
      };
      const simDist = Math.max(10, 200 - mockDepth);
      const simPct = calculateWaterLevelPct(simDist, true);
      const w: WaterLevel = {
        waterDepthCm: mockDepth,
        distanceCm: simDist,
        water1Cm: simDist,
        water2Cm: simDist,
        water1Pct: simPct,
        water2Pct: simPct,
        water1Online: true,
        water2Online: true,
        flowRateLps: 15.0,
        status: mockDepth > 120 ? 'CRITICAL_FLOOD' : mockDepth > 50 ? 'SURGING' : 'NORMAL',
        dataSource: 'SIMULATED',
      };
      setGas(g);
      setWater(w);
      setHazard(evaluateSimulatorHazard(g, w));
    }
  };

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

  const toggleGasDanger = () => {
    const next = !simGasDanger;
    setSimGasDanger(next);
    setManualSimView(next || simWaterRise || simImmobility);
    soundFx.playClick();
    if (next) generateDemoReading('emergency');
    else exitSimulatorMode();
  };

  const toggleWaterRise = () => {
    const next = !simWaterRise;
    setSimWaterRise(next);
    setManualSimView(next || simGasDanger || simImmobility);
    soundFx.playClick();
    if (next) generateDemoReading('warning');
    else exitSimulatorMode();
  };

  const toggleWorkerImmobility = () => {
    const next = !simImmobility;
    setSimImmobility(next);
    setManualSimView(next || simGasDanger || simWaterRise);
    soundFx.playClick();
    if (next) {
      setWorkerMovement((prev) => ({
        ...prev,
        isMoving: false,
        immobileSeconds: 20,
        posture: 'STATIONARY',
        dataSource: 'SIMULATED',
      }));
    } else {
      exitSimulatorMode();
    }
  };

  const triggerFallEvent = () => {
    setManualSimView(true);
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
    const alertMsg = '[SIMULATED] High-G fall impact simulation triggered from dashboard.';
    setAlerts((prev) => [
      {
        id: `alt-fall-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        severity: 'CRITICAL',
        title: 'SIMULATED FALL DETECTED',
        message: alertMsg,
        source: 'FALL_DETECTOR',
        resolved: false,
        origin: 'SIMULATION',
      },
      ...prev,
    ]);
  };

  const triggerRfidScan = async (workerUidOrId?: string) => {
    let targetUid = 'SG-1001';
    let targetWorker: WorkerBadge | undefined;
    if (workerUidOrId) {
      targetWorker = rfidWorkers.find((w) => w.id === workerUidOrId || w.rfidUid === workerUidOrId);
      targetUid = targetWorker ? targetWorker.rfidUid : workerUidOrId;
    } else if (rfidWorkers.length > 0) {
      targetWorker = rfidWorkers[Math.floor(Math.random() * rfidWorkers.length)];
      targetUid = targetWorker.rfidUid;
    }
    try {
      const scanRes = await apiService.scanWorker({ rfid_uid: targetUid });
      soundFx.playRfidBeep(scanRes.result === 'authorized');
      applyLatestScanFromBackend(scanRes, rfidWorkers);
    } catch {
      soundFx.playRfidBeep(false);
    }
  };

  const triggerEmergencyAlert = async (title?: string, message?: string) => {
    soundFx.playAlarmPulse();
    setSimEmergency(true);
    const alertTitle = title || 'MANUAL EVACUATION SOS BROADCAST';
    const alertMessage =
      message || 'Emergency command initiated by Surface Attendant. All personnel ordered to surface immediately.';

    setAlerts((prev) => [
      {
        id: `alt-sos-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        severity: 'CRITICAL',
        title: alertTitle,
        message: alertMessage,
        source: 'MANUAL_SOS',
        resolved: false,
        origin: 'BACKEND',
      },
      ...prev,
    ]);

    try {
      await apiService.setFan({ is_on: true });
      await apiService.createAlert({
        alert_type: 'emergency_evacuation',
        message: alertMessage,
        severity: 'critical',
        source: 'manual',
      });
    } catch {
      // Local alert remains active
    }
  };

  const toggleFanSpeed = async (speed?: 0 | 1 | 2 | 3) => {
    soundFx.playClick();
    const nextSpeed = speed !== undefined ? speed : (((fan.speed + 1) % 4) as 0 | 1 | 2 | 3);
    const isOn = nextSpeed > 0;
    setFan((prev) => ({
      ...prev,
      speed: nextSpeed,
      rpm: [0, 1200, 2400, 3500][nextSpeed],
      airflowCfm: [0, 400, 800, 1200][nextSpeed],
      exhaustActive: isOn,
      powerWatts: [0, 140, 290, 480][nextSpeed],
      backendSync: true,
      hardwareNote: 'Command sent to backend /api/devices/fan. Local ESP32 safety relay overrides during hazards.',
    }));
    try {
      await apiService.setFan({ is_on: isOn });
    } catch {
      // Ignore
    }
  };

  const toggleFanMode = () => {
    soundFx.playClick();
    setFan((prev) => ({ ...prev, mode: prev.mode === 'AUTO' ? 'MANUAL' : 'AUTO' }));
  };

  const resetAllSimulations = () => {
    setSimEmergency(false);
    exitSimulatorMode();
  };

  const resolveAlert = async (id: string) => {
    soundFx.playClick();
    const target = alerts.find((a) => a.id === id);
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, resolved: true } : a)));
    if (target?.backendId) {
      try {
        await apiService.resolveAlert(target.backendId);
      } catch {
        // Keep UI resolved state
      }
    }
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
      const canAuth = allPassed && dataMode === 'HARDWARE_LIVE' && hazard.overall_status === 'SAFE';
      return {
        ...prev,
        preChecks: nextPreChecks,
        status: canAuth ? 'AUTHORIZED' : 'DENIED',
        coverSolenoidLocked: !canAuth,
      };
    });
  };

  const authorizeEntryAction = () => {
    if (dataMode !== 'HARDWARE_LIVE') {
      soundFx.playRfidBeep(false);
      setEntryAuth((prev) => ({
        ...prev,
        status: 'DENIED',
        coverSolenoidLocked: true,
        safetyNotice: 'CANNOT AUTHORIZE: Requires live online ESP32 hardware telemetry.',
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
      bloodGroup: worker.bloodGroup || 'N/A',
      certifications: worker.certifications || ['Confined Space L2'],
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
        hardware,
        dataMode,
        syncWithBackend,
        exitSimulatorMode,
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
        workerScans,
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
