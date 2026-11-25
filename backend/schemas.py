"""Pydantic request and response schemas."""

from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field


class SensorReadingCreate(BaseModel):
    gas_level: float | None = Field(default=None, ge=0, description="General gas in ppm (backward compatibility)")
    temperature: float = Field(ge=-50, le=150, description="Temperature in Celsius")
    humidity: float = Field(ge=0, le=100, description="Relative humidity percentage")
    water_level: float = Field(ge=0, description="Water level in centimeters")
    h2s_level: float | None = Field(default=None, ge=0, description="H2S in ppm")
    co_level: float | None = Field(default=None, ge=0, description="CO in ppm")
    methane_level: float | None = Field(default=None, ge=0, description="Methane in ppm")
    oxygen_level: float | None = Field(default=None, ge=0, le=100, description="Oxygen percentage (0-100%)")


class SensorReadingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    gas_level: float
    temperature: float
    humidity: float
    water_level: float
    recorded_at: datetime
    h2s_level: float | None = None
    co_level: float | None = None
    methane_level: float | None = None
    oxygen_level: float | None = None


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


class AlertOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    alert_type: str
    message: str
    severity: str
    resolved: bool
    created_at: datetime


class FanCommand(BaseModel):
    is_on: bool


class FanState(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    device_name: str
    is_on: bool
    updated_at: datetime


class SystemStatus(BaseModel):
    status: str
    latest_sensor_reading: SensorReadingOut | None
    active_alerts: int
    fan: FanState
    registered_workers: int
