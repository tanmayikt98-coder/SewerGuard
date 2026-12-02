/**
 * SewerGuard Centralized Frontend API Service
 * Connects React frontend with the FastAPI backend.
 */

export interface BackendSensorReading {
  id: number;
  gas_level: number | null;
  temperature: number | null;
  humidity: number | null;
  water_level: number | null;
  recorded_at: string;
  h2s_level?: number | null;
  co_level?: number | null;
  methane_level?: number | null;
  oxygen_level?: number | null;

  // Extended ESP32 hardware fields
  data_source?: 'hardware' | 'simulator' | 'legacy' | string;
  device_id?: string | null;
  co_raw?: number | null;
  co_mv?: number | null;
  methane_raw?: number | null;
  methane_mv?: number | null;
  water1_cm?: number | null;
  water2_cm?: number | null;
  water1_online?: boolean | null;
  water2_online?: boolean | null;
  mpu_online?: boolean | null;
  imu_chip?: string | null;
  accel_x?: number | null;
  accel_y?: number | null;
  accel_z?: number | null;
  accel_magnitude?: number | null;
  gyro_x?: number | null;
  gyro_y?: number | null;
  gyro_z?: number | null;
  gyro_magnitude?: number | null;
  imu_temp_c?: number | null;
  fall_detected?: boolean | null;
  rfid_online?: boolean | null;
  worker_uid?: string | null;
  worker_present?: boolean | null;
  gas_sensors_valid?: boolean | null;
  water_sensors_valid?: boolean | null;
  gas_danger?: boolean | null;
  gas_warning?: boolean | null;
  water_danger?: boolean | null;
  water_warning?: boolean | null;
  worker_emergency?: boolean | null;
  sensor_fault?: boolean | null;
  safety_status?: 'SAFE' | 'CAUTION' | 'DANGER' | null;
  buzzer_on?: boolean | null;
  fan_on?: boolean | null;
  led_state?: string | null;
  wifi_rssi?: number | null;
  uptime_ms?: number | null;
  status_reason?: string | null;
}

export interface BackendHardwareDevice {
  device_id: string;
  online: boolean;
  connection_status: 'ONLINE' | 'OFFLINE';
  seconds_since_last_seen: number | null;
  last_seen_at: string;
  wifi_rssi: number | null;
  wifi_connected?: boolean | null;
  last_http_status?: number | null;
  last_successful_upload_at?: string | null;
  last_upload_failure_at?: string | null;
  last_upload_error?: string | null;
  upload_success_count?: number | null;
  upload_fail_count?: number | null;
  queue_depth?: number | null;
  uptime_ms: number | null;
  firmware_version: string | null;
  safety_status: 'SAFE' | 'CAUTION' | 'DANGER' | null;
  status_reason: string | null;
  co_raw: number | null;
  co_mv: number | null;
  methane_raw: number | null;
  methane_mv: number | null;
  water1_cm: number | null;
  water2_cm: number | null;
  water1_online: boolean | null;
  water2_online: boolean | null;
  mpu_online: boolean | null;
  imu_chip: string | null;
  fall_detected: boolean | null;
  rfid_online: boolean | null;
  worker_uid: string | null;
  worker_present: boolean | null;
  buzzer_on: boolean | null;
  fan_on: boolean | null;
  led_state: string | null;
  gas_sensors_valid?: boolean | null;
  water_sensors_valid?: boolean | null;
  gas_danger: boolean | null;
  water_danger: boolean | null;
  worker_emergency: boolean | null;
  sensor_fault: boolean | null;
}

export interface SensorReadingCreate {
  gas_level?: number | null;
  temperature?: number | null;
  humidity?: number | null;
  water_level?: number | null;
  h2s_level?: number | null;
  co_level?: number | null;
  methane_level?: number | null;
  oxygen_level?: number | null;
}

export interface BackendWorker {
  id: number;
  name: string;
  rfid_uid: string;
  active: boolean;
}

export interface WorkerCreate {
  name: string;
  rfid_uid: string;
}

export interface WorkerScanCreate {
  rfid_uid: string;
}

export interface WorkerScanOut {
  id: number;
  rfid_uid: string;
  worker_id: number | null;
  worker_name: string | null;
  result: 'authorized' | 'unknown' | string;
  scanned_at: string;
}

export interface BackendAlert {
  id: number;
  alert_type: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  resolved: boolean;
  created_at: string;
  source?: string | null;
  device_id?: string | null;
}

export interface AlertCreate {
  alert_type: string;
  message: string;
  severity?: 'info' | 'warning' | 'critical';
  source?: string;
}

export interface FanCommand {
  is_on: boolean;
}

export interface BackendFanState {
  device_name: string;
  is_on: boolean;
  updated_at: string;
}

export interface BackendSystemStatus {
  status: string;
  latest_sensor_reading: BackendSensorReading | null;
  active_alerts: number;
  fan: BackendFanState;
  registered_workers: number;
  device_online?: boolean;
  device_status?: 'ONLINE' | 'OFFLINE';
  device_last_seen_at?: string | null;
  hardware_device?: BackendHardwareDevice | null;
  latest_hardware_reading?: BackendSensorReading | null;
  latest_simulator_reading?: BackendSensorReading | null;
  latest_worker_scan?: WorkerScanOut | null;
  simulator_running?: boolean;
}

export interface HazardAssessment {
  overall_status: 'SAFE' | 'CAUTION' | 'DANGER';
  h2s_status: 'SAFE' | 'CAUTION' | 'DANGER';
  co_status: 'SAFE' | 'CAUTION' | 'DANGER';
  methane_status: 'SAFE' | 'CAUTION' | 'DANGER';
  oxygen_status: 'SAFE' | 'CAUTION' | 'DANGER';
  water_status: 'SAFE' | 'CAUTION' | 'DANGER';
  summary_messages: string[];
  disclaimer: string;
}

export interface SimulatorState {
  is_running: boolean;
  current_scenario: 'normal' | 'warning' | 'emergency' | string;
  last_generated_at: string | null;
  total_simulated_readings: number;
  hazard: HazardAssessment | null;
  disclaimer: string;
}

export interface SimulationGenerateRequest {
  scenario: 'normal' | 'warning' | 'emergency';
  auto_trigger_fan?: boolean;
  auto_log_alert?: boolean;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8001').replace(/\/+$/, '');

class ApiService {
  private baseUrl: string;

  constructor() {
    this.baseUrl = API_BASE_URL;
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${this.baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...options.headers,
    };

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      const response = await fetch(url, {
        ...options,
        headers,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        let errDetail = `HTTP ${response.status} ${response.statusText}`;
        try {
          const errJson = await response.json();
          if (errJson && errJson.detail) {
            errDetail = typeof errJson.detail === 'string' ? errJson.detail : JSON.stringify(errJson.detail);
          }
        } catch {
          // Response body was not JSON
        }
        throw new Error(errDetail);
      }

      return (await response.json()) as T;
    } catch (err: unknown) {
      if (err instanceof Error) {
        if (err.name === 'AbortError') {
          throw new Error(`Request timeout connecting to ${this.baseUrl}`);
        }
        throw err;
      }
      throw new Error(String(err));
    }
  }

  // 1. Health & System Status
  public async getSystemStatus(): Promise<BackendSystemStatus> {
    return this.request<BackendSystemStatus>('/api/system/status');
  }

  // 2. Sensor Endpoints
  public async getLatestSensorReading(source?: 'hardware' | 'simulator'): Promise<BackendSensorReading> {
    const q = source ? `?source=${source}` : '';
    return this.request<BackendSensorReading>(`/api/sensors/latest${q}`);
  }

  public async getLatestHardwareReading(): Promise<BackendSensorReading> {
    return this.request<BackendSensorReading>('/api/sensors/latest/hardware');
  }

  public async getSensorHistory(limit: number = 100, source?: 'hardware' | 'simulator'): Promise<BackendSensorReading[]> {
    const q = source ? `&source=${source}` : '';
    return this.request<BackendSensorReading[]>(`/api/sensors/history?limit=${limit}${q}`);
  }

  public async createSensorReading(data: SensorReadingCreate): Promise<BackendSensorReading> {
    return this.request<BackendSensorReading>('/api/sensors', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // 3. Worker & RFID Endpoints
  public async getWorkers(): Promise<BackendWorker[]> {
    return this.request<BackendWorker[]>('/api/workers');
  }

  public async registerWorker(data: WorkerCreate): Promise<BackendWorker> {
    return this.request<BackendWorker>('/api/workers', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  public async scanWorker(data: WorkerScanCreate): Promise<WorkerScanOut> {
    return this.request<WorkerScanOut>('/api/workers/scan', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  public async getWorkerScans(limit: number = 25): Promise<WorkerScanOut[]> {
    return this.request<WorkerScanOut[]>(`/api/workers/scans?limit=${limit}`);
  }

  // 4. Alert Endpoints
  public async getAlerts(limit: number = 100, source?: string): Promise<BackendAlert[]> {
    const q = source ? `&source=${source}` : '';
    return this.request<BackendAlert[]>(`/api/alerts?limit=${limit}${q}`);
  }

  public async createAlert(data: AlertCreate): Promise<BackendAlert> {
    return this.request<BackendAlert>('/api/alerts', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  public async resolveAlert(alertId: number): Promise<BackendAlert> {
    return this.request<BackendAlert>(`/api/alerts/${alertId}/resolve`, {
      method: 'POST',
    });
  }

  // 5. Device Endpoints
  public async getDevicesStatus(): Promise<{
    online: boolean;
    connection_status: 'ONLINE' | 'OFFLINE';
    primary_device: BackendHardwareDevice | null;
    devices: BackendHardwareDevice[];
  }> {
    return this.request('/api/devices/status');
  }

  public async setFan(command: FanCommand): Promise<BackendFanState> {
    return this.request<BackendFanState>('/api/devices/fan', {
      method: 'POST',
      body: JSON.stringify(command),
    });
  }

  // 6. Software Simulator & Hazard Detection Endpoints
  public async getSimulatorStatus(): Promise<SimulatorState> {
    return this.request<SimulatorState>('/api/simulator/status');
  }

  public async toggleSimulator(start: boolean, scenario: 'normal' | 'warning' | 'emergency' = 'normal'): Promise<SimulatorState> {
    return this.request<SimulatorState>(`/api/simulator/toggle?start=${start}&scenario=${scenario}`, {
      method: 'POST',
    });
  }

  public async generateSimulationReading(data: SimulationGenerateRequest): Promise<BackendSensorReading> {
    return this.request<BackendSensorReading>('/api/simulator/generate', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }
}

export const apiService = new ApiService();
