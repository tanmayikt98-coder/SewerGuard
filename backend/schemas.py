"""Pydantic request and response schemas."""

from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


class SensorReadingCreate(BaseModel):
    # Legacy & calibrated simulator fields (optional for real hardware when sensor is absent)
    gas_level: float | None = Field(default=None, ge=0, description="General gas in ppm (backward compatibility)")
    temperature: float | None = Field(default=None, ge=-50, le=150, description="Ambient temperature in Celsius (only when ambient sensor connected)")
    humidity: float | None = Field(default=None, ge=0, le=100, description="Relative humidity percentage (only when humidity sensor connected)")
    water_level: float | None = Field(default=None, ge=0, description="Water level / depth in cm (legacy/simulator)")
    h2s_level: float | None = Field(default=None, ge=0, description="H2S in ppm")
    co_level: float | None = Field(default=None, ge=0, description="Calibrated CO in ppm")
    methane_level: float | None = Field(default=None, ge=0, description="Calibrated Methane in ppm")
    oxygen_level: float | None = Field(default=None, ge=0, le=100, description="Oxygen percentage (0-100%)")

    # Hardware origin & ESP32 real sensor telemetry
    data_source: Literal["hardware", "simulator", "legacy"] | None = Field(default=None)
    device_id: str | None = Field(default=None, max_length=64)
    firmware_version: str | None = Field(default=None, max_length=32)

    co_raw: int | None = Field(default=None, ge=0, le=4095, description="MQ-7 12-bit raw ADC (0-4095)")
    co_mv: int | None = Field(default=None, ge=0, le=5500, description="MQ-7 ADC pin millivolts")
    methane_raw: int | None = Field(default=None, ge=0, le=4095, description="MQ-4 12-bit raw ADC (0-4095)")
    methane_mv: int | None = Field(default=None, ge=0, le=5500, description="MQ-4 ADC pin millivolts")

    water1_cm: float | None = Field(default=None, ge=-1, le=1000, description="JSN-SR04T #1 clearance distance in cm (-1 if offline)")
    water2_cm: float | None = Field(default=None, ge=-1, le=1000, description="JSN-SR04T #2 clearance distance in cm (-1 if offline)")
    water1_online: bool | None = Field(default=None)
    water2_online: bool | None = Field(default=None)

    mpu_online: bool | None = Field(default=None)
    imu_chip: str | None = Field(default=None, max_length=32)
    accel_x: float | None = Field(default=None)
    accel_y: float | None = Field(default=None)
    accel_z: float | None = Field(default=None)
    accel_magnitude: float | None = Field(default=None, alias="acceleration")
    gyro_x: float | None = Field(default=None)
    gyro_y: float | None = Field(default=None)
    gyro_z: float | None = Field(default=None)
    gyro_magnitude: float | None = Field(default=None)
    imu_temp_c: float | None = Field(default=None, description="MPU6050/6500 internal die temperature (not ambient air temp)")
    fall_detected: bool | None = Field(default=None)

    rfid_online: bool | None = Field(default=None)
    worker_uid: str | None = Field(default=None, max_length=64)
    worker_present: bool | None = Field(default=None)

    gas_sensors_valid: bool | None = Field(default=None)
    water_sensors_valid: bool | None = Field(default=None)
    gas_danger: bool | None = Field(default=None)
    gas_warning: bool | None = Field(default=None)
    water_danger: bool | None = Field(default=None)
    water_warning: bool | None = Field(default=None)
    worker_emergency: bool | None = Field(default=None)
    sensor_fault: bool | None = Field(default=None)
    safety_status: Literal["SAFE", "CAUTION", "DANGER", "SENSOR_ERROR"] | None = Field(default=None, alias="status")
    buzzer_on: bool | None = Field(default=None)
    fan_on: bool | None = Field(default=None)
    led_state: str | None = Field(default=None, max_length=16)
    wifi_rssi: int | None = Field(default=None)
    uptime_ms: int | None = Field(default=None, ge=0)
    status_reason: str | None = Field(default=None, max_length=1000)
    wifi_connected: bool | None = Field(default=None)
    last_http_status: int | None = Field(default=None)
    last_upload_error: str | None = Field(default=None, max_length=256)
    last_failure_age_sec: int | None = Field(default=None)
    upload_success_count: int | None = Field(default=None, ge=0)
    upload_fail_count: int | None = Field(default=None, ge=0)
    queue_depth: int | None = Field(default=None, ge=0)

    model_config = ConfigDict(populate_by_name=True)


class SensorReadingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    gas_level: float | None = None
    temperature: float | None = None
    humidity: float | None = None
    water_level: float | None = None
    recorded_at: datetime
    h2s_level: float | None = None
    co_level: float | None = None
    methane_level: float | None = None
    oxygen_level: float | None = None

    data_source: str = "legacy"
    device_id: str | None = None
    co_raw: int | None = None
    co_mv: int | None = None
    methane_raw: int | None = None
    methane_mv: int | None = None
    water1_cm: float | None = None
    water2_cm: float | None = None
    water1_online: bool | None = None
    water2_online: bool | None = None
    mpu_online: bool | None = None
    imu_chip: str | None = None
    accel_x: float | None = None
    accel_y: float | None = None
    accel_z: float | None = None
    accel_magnitude: float | None = None
    gyro_x: float | None = None
    gyro_y: float | None = None
    gyro_z: float | None = None
    gyro_magnitude: float | None = None
    imu_temp_c: float | None = None
    fall_detected: bool | None = None
    rfid_online: bool | None = None
    worker_uid: str | None = None
    worker_present: bool | None = None
    gas_sensors_valid: bool | None = None
    water_sensors_valid: bool | None = None
    gas_danger: bool | None = None
    gas_warning: bool | None = None
    water_danger: bool | None = None
    water_warning: bool | None = None
    worker_emergency: bool | None = None
    sensor_fault: bool | None = None
    safety_status: str | None = None
    buzzer_on: bool | None = None
    fan_on: bool | None = None
    led_state: str | None = None
    wifi_rssi: int | None = None
    uptime_ms: int | None = None
    status_reason: str | None = None


class WorkerScanCreate(BaseModel):
    rfid_uid: str = Field(min_length=2, max_length=64, pattern=r"^[A-Za-z0-9:-]+$")


class WorkerScanOut(BaseModel):
    id: int
    rfid_uid: str
    worker_id: int | None
    worker_name: str | None
    result: str
    scanned_at: datetime


class WorkerCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    rfid_uid: str = Field(min_length=2, max_length=64, pattern=r"^[A-Za-z0-9:-]+$")


class WorkerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    rfid_uid: str
    active: bool


class AlertCreate(BaseModel):
    alert_type: str = Field(min_length=1, max_length=80)
    message: str = Field(min_length=1, max_length=2000)
    severity: str = Field(default="warning", pattern=r"^(info|warning|critical)$")
    source: str | None = Field(default="system", max_length=24)
    device_id: str | None = Field(default=None, max_length=64)


class AlertOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    alert_type: str
    message: str
    severity: str
    resolved: bool
    created_at: datetime
    source: str | None = None
    device_id: str | None = None


class FanCommand(BaseModel):
    is_on: bool


class FanState(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    device_name: str
    is_on: bool
    updated_at: datetime


class HardwareDeviceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    device_id: str
    online: bool
    connection_status: Literal["ONLINE", "OFFLINE"]
    seconds_since_last_seen: float | None = None
    last_seen_at: datetime
    wifi_rssi: int | None = None
    wifi_connected: bool | None = None
    last_http_status: int | None = None
    last_successful_upload_at: datetime | None = None
    last_upload_failure_at: datetime | None = None
    last_upload_error: str | None = None
    upload_success_count: int | None = None
    upload_fail_count: int | None = None
    queue_depth: int | None = None
    uptime_ms: int | None = None
    firmware_version: str | None = None
    safety_status: str | None = None
    status_reason: str | None = None
    co_raw: int | None = None
    co_mv: int | None = None
    methane_raw: int | None = None
    methane_mv: int | None = None
    water1_cm: float | None = None
    water2_cm: float | None = None
    water1_online: bool | None = None
    water2_online: bool | None = None
    mpu_online: bool | None = None
    imu_chip: str | None = None
    fall_detected: bool | None = None
    rfid_online: bool | None = None
    worker_uid: str | None = None
    worker_present: bool | None = None
    buzzer_on: bool | None = None
    fan_on: bool | None = None
    led_state: str | None = None
    gas_sensors_valid: bool | None = None
    water_sensors_valid: bool | None = None
    gas_danger: bool | None = None
    water_danger: bool | None = None
    worker_emergency: bool | None = None
    sensor_fault: bool | None = None


class SystemStatus(BaseModel):
    status: str
    latest_sensor_reading: SensorReadingOut | None
    active_alerts: int
    fan: FanState
    registered_workers: int

    # Extended hardware & origin-aware fields (backward compatible)
    device_online: bool = False
    device_status: Literal["ONLINE", "OFFLINE"] = "OFFLINE"
    device_last_seen_at: datetime | None = None
    hardware_device: HardwareDeviceOut | None = None
    latest_hardware_reading: SensorReadingOut | None = None
    latest_simulator_reading: SensorReadingOut | None = None
    latest_worker_scan: WorkerScanOut | None = None
    simulator_running: bool = False
