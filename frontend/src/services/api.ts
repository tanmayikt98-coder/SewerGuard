/**
 * SewerGuard Centralized Frontend API Service
 * Connects React frontend with the FastAPI backend.
 */

export interface BackendSensorReading {
  id: number;
  gas_level: number;
  temperature: number;
  humidity: number;
  water_level: number;
  recorded_at: string;
  h2s_level?: number | null;
  co_level?: number | null;
  methane_level?: number | null;
  oxygen_level?: number | null;
}

export interface SensorReadingCreate {
  gas_level?: number | null;
  temperature: number;
  humidity: number;
  water_level: number;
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
}

export interface AlertCreate {
  alert_type: string;
  message: string;
  severity?: 'info' | 'warning' | 'critical';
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
      const timeoutId = setTimeout(() => controller.abort(), 6000); // 6s timeout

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
  public async getLatestSensorReading(): Promise<BackendSensorReading> {
    return this.request<BackendSensorReading>('/api/sensors/latest');
  }

  public async getSensorHistory(limit: number = 100): Promise<BackendSensorReading[]> {
    return this.request<BackendSensorReading[]>(`/api/sensors/history?limit=${limit}`);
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

  // 4. Alert Endpoints
  public async getAlerts(limit: number = 100): Promise<BackendAlert[]> {
    return this.request<BackendAlert[]>(`/api/alerts?limit=${limit}`);
  }

  public async createAlert(data: AlertCreate): Promise<BackendAlert> {
    return this.request<BackendAlert>('/api/alerts', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // 5. Device Endpoints (Fan)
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
