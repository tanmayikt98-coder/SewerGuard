"""SQLAlchemy database tables."""

from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class SensorReading(Base):
    __tablename__ = "sensor_readings"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    gas_level: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    temperature: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    humidity: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    water_level: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, index=True)
    h2s_level: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    co_level: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    methane_level: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    oxygen_level: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)

    # Hardware integration & origin separation fields
    data_source: Mapped[str] = mapped_column(String(24), default="legacy", nullable=False, index=True)
    device_id: Mapped[str | None] = mapped_column(String(64), nullable=True, default=None, index=True)

    # Raw MQ gas ADC & calibrated millivolt values (never treated as ppm)
    co_raw: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    co_mv: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    methane_raw: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    methane_mv: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)

    # Dual waterproof ultrasonic transducers (JSN-SR04T clearance distance in cm)
    water1_cm: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    water2_cm: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    water1_online: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    water2_online: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)

    # IMU (MPU6050 / MPU6500) motion, fall detection & die temperature
    mpu_online: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    imu_chip: Mapped[str | None] = mapped_column(String(32), nullable=True, default=None)
    accel_x: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    accel_y: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    accel_z: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    accel_magnitude: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    gyro_x: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    gyro_y: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    gyro_z: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    gyro_magnitude: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    imu_temp_c: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    fall_detected: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)

    # RFID status & worker presence
    rfid_online: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    worker_uid: Mapped[str | None] = mapped_column(String(64), nullable=True, default=None)
    worker_present: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)

    # Independent ESP32 safety evaluation & physical actuator states
    gas_sensors_valid: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    water_sensors_valid: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    gas_danger: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    gas_warning: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    water_danger: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    water_warning: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    worker_emergency: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    sensor_fault: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    safety_status: Mapped[str | None] = mapped_column(String(16), nullable=True, default=None)
    buzzer_on: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    fan_on: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    led_state: Mapped[str | None] = mapped_column(String(16), nullable=True, default=None)
    wifi_rssi: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    uptime_ms: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    status_reason: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)


class Worker(Base):
    __tablename__ = "workers"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    rfid_uid: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    scans: Mapped[list["WorkerScan"]] = relationship(back_populates="worker")


class WorkerScan(Base):
    __tablename__ = "worker_scans"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    rfid_uid: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    worker_id: Mapped[int | None] = mapped_column(ForeignKey("workers.id"), nullable=True)
    scanned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, index=True)
    result: Mapped[str] = mapped_column(String(20), nullable=False)
    worker: Mapped[Worker | None] = relationship(back_populates="scans")


class Alert(Base):
    __tablename__ = "alerts"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    alert_type: Mapped[str] = mapped_column(String(80), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    severity: Mapped[str] = mapped_column(String(20), default="warning", nullable=False)
    resolved: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, index=True)
    source: Mapped[str | None] = mapped_column(String(24), nullable=True, default="system")
    device_id: Mapped[str | None] = mapped_column(String(64), nullable=True, default=None)


class DeviceState(Base):
    __tablename__ = "device_states"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    device_name: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    is_on: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class HardwareDevice(Base):
    __tablename__ = "hardware_devices"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    device_id: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, index=True)
    wifi_rssi: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    uptime_ms: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    firmware_version: Mapped[str | None] = mapped_column(String(32), nullable=True, default=None)
    safety_status: Mapped[str | None] = mapped_column(String(16), nullable=True, default=None)
    status_reason: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)
    co_raw: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    co_mv: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    methane_raw: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    methane_mv: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    water1_cm: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    water2_cm: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    water1_online: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    water2_online: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    mpu_online: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    imu_chip: Mapped[str | None] = mapped_column(String(32), nullable=True, default=None)
    fall_detected: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    rfid_online: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    worker_uid: Mapped[str | None] = mapped_column(String(64), nullable=True, default=None)
    worker_present: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    buzzer_on: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    fan_on: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    led_state: Mapped[str | None] = mapped_column(String(16), nullable=True, default=None)
    gas_sensors_valid: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    water_sensors_valid: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    gas_danger: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    water_danger: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    worker_emergency: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    sensor_fault: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    prev_safety_status: Mapped[str | None] = mapped_column(String(16), nullable=True, default="SAFE")
    prev_fall_detected: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    prev_gas_danger: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    prev_water_danger: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    latest_reading_id: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)

    # Browser-accessible cloud/Wi-Fi upload diagnostics (never store credentials)
    wifi_connected: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    last_http_status: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    last_successful_upload_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    last_upload_failure_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    last_upload_error: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)
    upload_success_count: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    upload_fail_count: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    queue_depth: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
