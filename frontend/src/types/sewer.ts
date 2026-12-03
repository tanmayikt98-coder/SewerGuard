export type SystemStatus = 'SECURE' | 'WARNING' | 'CRITICAL' | 'ENTRY_GRANTED' | 'EVACUATE';

export type TelemetryDataSource = 'HARDWARE_LIVE' | 'HARDWARE_OFFLINE' | 'SIMULATED' | 'BACKEND_LIVE';

export type HazardClassification = 'SAFE' | 'CAUTION' | 'DANGER' | 'CRITICAL';

export interface HardwareTelemetry {
  deviceId: string;
  deviceOnline: boolean;
  connectionStatus: 'ONLINE' | 'OFFLINE';
  lastSeenAt: string | null;
  secondsSinceLastSeen: number | null;
  wifiRssi: number | null;
  wifiConnected: boolean;
  lastHttpStatus: number | null;
  lastSuccessfulUploadAt: string | null;
  lastUploadFailureAt: string | null;
  lastUploadError: string | null;
  uploadSuccessCount: number | null;
  uploadFailCount: number | null;
  queueDepth: number | null;
  uptimeMs: number | null;
  firmwareVersion: string | null;
  coRaw: number | null;
  coMv: number | null;
  methaneRaw: number | null;
  methaneMv: number | null;
  water1Cm: number | null;
  water2Cm: number | null;
  water1Online: boolean | null;
  water2Online: boolean | null;
  mpuOnline: boolean | null;
  imuChip: string | null;
  accelX: number | null;
  accelY: number | null;
  accelZ: number | null;
  accelMagnitude: number | null;
  gyroX: number | null;
  gyroY: number | null;
  gyroZ: number | null;
  gyroMagnitude: number | null;
  imuTempC: number | null;
  fallDetected: boolean;
  rfidOnline: boolean | null;
  workerUid: string | null;
  workerPresent: boolean;
  gasSensorsValid: boolean | null;
  waterSensorsValid: boolean | null;
  gasDanger: boolean;
  gasWarning: boolean;
  waterDanger: boolean;
  waterWarning: boolean;
  workerEmergency: boolean;
  sensorFault: boolean;
  safetyStatus: HazardClassification | null;
  buzzerOn: boolean;
  fanOn: boolean;
  ledState: string | null;
  statusReason: string | null;
  recordedAt: string | null;
}

export interface BackendConnectionState {
  connected: boolean;
  baseUrl: string;
  lastPing: string | null;
  error: string | null;
  loading: boolean;
  activeAlertsCount: number;
  registeredWorkersCount: number;
  deviceOnline: boolean;
  deviceStatus: 'ONLINE' | 'OFFLINE';
  deviceLastSeenAt: string | null;
}

export interface GasReading {
  co: number | null; // Calibrated CO in ppm (simulator only; null for uncalibrated MQ-7 hardware)
  methane: number | null; // Calibrated Methane in ppm (simulator only)
  methaneLelPct: number | null; // % LEL (simulator only)
  oxygen: number | null; // % O2 (null when no oxygen sensor installed)
  h2s: number | null; // H2S ppm (null when no H2S sensor installed)
  coRaw: number | null; // ESP32 12-bit raw ADC (0-4095)
  coMv: number | null; // ESP32 ADC calibrated mV
  methaneRaw: number | null; // ESP32 12-bit raw ADC (0-4095)
  methaneMv: number | null; // ESP32 ADC calibrated mV
  dataSource: TelemetryDataSource;
}

export interface WaterLevel {
  distanceCm: number | null; // Primary/minimum online clearance distance in cm
  water1Cm: number | null; // JSN-SR04T #1 (GPIO 16/17)
  water2Cm: number | null; // JSN-SR04T #2 (GPIO 25/26)
  water1Pct: number | null; // Calibrated % = ((Empty - Current) / Depth) * 100
  water2Pct: number | null; // Calibrated % = ((Empty - Current) / Depth) * 100
  water1Online: boolean | null;
  water2Online: boolean | null;
  waterDepthCm: number | null; // Simulator water depth in cm
  flowRateLps: number | null;
  status: 'NORMAL' | 'SURGING' | 'CRITICAL_FLOOD' | 'OFFLINE';
  dataSource: TelemetryDataSource;
}

export interface AmbientClimate {
  temperatureC: number | null; // Only populated when an actual ambient temp sensor exists
  humidityPct: number | null; // Only populated when an actual humidity sensor exists
  imuTempC: number | null; // MPU6050/6500 internal chip die temp (hardware diagnostics)
  recordedAt: string | null;
  dataSource: TelemetryDataSource;
}

export interface WorkerMovement {
  isMoving: boolean;
  immobileSeconds: number;
  posture: 'STANDING' | 'CROUCHING' | 'FALLEN' | 'STATIONARY' | 'OFFLINE';
  accelX: number | null;
  accelY: number | null;
  accelZ: number | null;
  accelMagnitude: number | null;
  gyroX: number | null;
  gyroY: number | null;
  gyroZ: number | null;
  heartRateBpm: number | null; // null unless a real heart-rate sensor is connected
  fallDetected: boolean;
  mpuOnline: boolean | null;
  imuChip: string | null;
  dataSource: TelemetryDataSource | 'AWAITING_ESP32_IMU';
}

export interface WorkerBadge {
  id: string;
  backendId?: number;
  rfidUid: string;
  name: string;
  role: string;
  bloodGroup: string;
  certifications: string[];
  authorized: boolean;
  lastScanned?: string;
  locationStatus: 'SURFACE' | 'UNDERGROUND' | 'OFF_SITE';
  avatarUrl?: string;
  source: 'BACKEND' | 'SIMULATION';
}

export interface FanState {
  mode: 'AUTO' | 'MANUAL';
  speed: 0 | 1 | 2 | 3; // 0=Off, 1=Low, 2=Med, 3=Boost
  rpm: number;
  airflowCfm: number;
  exhaustActive: boolean;
  powerWatts: number;
  backendSync: boolean;
  isPhysical: boolean;
  hardwareNote?: string;
}

export interface EntryAuthorization {
  status: 'LOCKED' | 'PRE_CHECK' | 'AUTHORIZED' | 'DENIED' | 'EMERGENCY_LOCKDOWN';
  coverSolenoidLocked: boolean;
  hazardClassification: HazardClassification;
  preChecks: {
    gasLevelsSafe: boolean;
    waterLevelSafe: boolean;
    ventilationPurged: boolean;
    rfidVerified: boolean;
    surfaceAttendantReady: boolean;
  };
  authorizedWorker: WorkerBadge | null;
  entryTimestamp?: string;
  safetyNotice: string;
}

export interface EmergencyAlert {
  id: string;
  backendId?: number;
  timestamp: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  title: string;
  message: string;
  source: 'GAS_SENSOR' | 'WATER_LEVEL' | 'FALL_DETECTOR' | 'IMMOBILITY' | 'MANUAL_SOS' | 'SYSTEM' | 'BACKEND_API' | 'HARDWARE';
  resolved: boolean;
  origin: 'HARDWARE' | 'SIMULATION' | 'BACKEND';
}

export interface HistoricalDataPoint {
  time: string;
  co: number | null;
  methane: number | null;
  coRaw?: number | null;
  methaneRaw?: number | null;
  h2s?: number | null;
  oxygen?: number | null;
  waterDistance: number | null;
  water1Cm?: number | null;
  water2Cm?: number | null;
  fanSpeed: number;
  workerActive: number;
  source?: 'HARDWARE' | 'BACKEND' | 'SIMULATION';
}

export interface SystemSettingsConfig {
  coWarnThreshold: number;
  coCritThreshold: number;
  methaneWarnThreshold: number;
  methaneCritThreshold: number;
  waterCritDistanceCm: number;
  immobilityAlertTimeoutSec: number;
  autoFanOnGasDanger: boolean;
  audioAlarmsEnabled: boolean;
  alarmVolume: number;
  mqttBrokerUrl: string;
  esp32Status: 'CONNECTED' | 'DISCONNECTED' | 'STANDBY';
  emergencyContact: string;
}
