export type SystemStatus = 'SECURE' | 'WARNING' | 'CRITICAL' | 'ENTRY_GRANTED' | 'EVACUATE';

export type TelemetryDataSource = 'BACKEND_LIVE' | 'SIMULATED';

export type HazardClassification = 'SAFE' | 'CAUTION' | 'DANGER';

export interface BackendConnectionState {
  connected: boolean;
  baseUrl: string;
  lastPing: string | null;
  error: string | null;
  loading: boolean;
  activeAlertsCount: number;
  registeredWorkersCount: number;
}

export interface GasReading {
  co: number; // ppm (safe < 35, caution 35-100, danger > 100)
  methane: number; // ppm (safe < 5000, caution 5000-10000, danger > 10000)
  methaneLelPct: number; // % LEL (50,000 ppm = 100% LEL)
  oxygen: number; // % (safe 19.5-23.5%, caution 19.0-19.5% or 23.5-24%, danger < 19% or > 24%)
  h2s: number; // ppm (safe < 5, caution 5-10, danger > 10)
  dataSource: TelemetryDataSource;
}

export interface WaterLevel {
  distanceCm: number; // Distance from ultrasonic sensor at top to water surface (0 to 200cm)
  waterDepthCm: number; // Water depth in cm
  flowRateLps: number; // Liters per second
  status: 'NORMAL' | 'SURGING' | 'CRITICAL_FLOOD';
  dataSource: TelemetryDataSource;
}

export interface AmbientClimate {
  temperatureC: number;
  humidityPct: number;
  recordedAt: string | null;
  dataSource: TelemetryDataSource;
}

export interface WorkerMovement {
  isMoving: boolean;
  immobileSeconds: number;
  posture: 'STANDING' | 'CROUCHING' | 'FALLEN' | 'STATIONARY';
  accelX: number;
  accelY: number;
  accelZ: number;
  gyroZ: number;
  heartRateBpm: number;
  fallDetected: boolean;
  dataSource: 'SIMULATED' | 'AWAITING_ESP32_IMU';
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
  isPhysical: boolean; // Differentiates physical fan actuation from software demonstration state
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
  source: 'GAS_SENSOR' | 'WATER_LEVEL' | 'FALL_DETECTOR' | 'IMMOBILITY' | 'MANUAL_SOS' | 'SYSTEM' | 'BACKEND_API';
  resolved: boolean;
  origin: 'BACKEND' | 'SIMULATION';
}

export interface HistoricalDataPoint {
  time: string;
  co: number;
  methane: number;
  h2s?: number;
  oxygen?: number;
  waterDistance: number;
  fanSpeed: number;
  workerActive: number;
  source?: 'BACKEND' | 'SIMULATION';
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
