import os
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from database import get_db
from models import Alert, DeviceState, HardwareDevice, SensorReading, Worker, WorkerScan, utc_now
from routes.simulator import _SIMULATOR_STATE
from schemas import FanCommand, FanState, HardwareDeviceOut, SystemStatus, WorkerScanOut

router = APIRouter(prefix="/api", tags=["Devices and system"])

DEVICE_ONLINE_TIMEOUT_SEC = int(os.getenv("DEVICE_ONLINE_TIMEOUT_SEC", "15"))


def get_fan(db: Session) -> DeviceState:
    fan = db.scalar(select(DeviceState).where(DeviceState.device_name == "fan"))
    if fan is None:
        fan = DeviceState(device_name="fan", is_on=False)
        db.add(fan)
        db.commit()
        db.refresh(fan)
    return fan


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def build_hardware_device_out(dev: HardwareDevice) -> HardwareDeviceOut:
    last_seen = _as_utc(dev.last_seen_at) or utc_now()
    age_sec = max(0.0, (utc_now() - last_seen).total_seconds())
    online = age_sec <= DEVICE_ONLINE_TIMEOUT_SEC

    return HardwareDeviceOut(
        device_id=dev.device_id,
        online=online,
        connection_status="ONLINE" if online else "OFFLINE",
        seconds_since_last_seen=round(age_sec, 1),
        last_seen_at=last_seen,
        wifi_rssi=dev.wifi_rssi,
        wifi_connected=(bool(dev.wifi_connected) if dev.wifi_connected is not None else True) if online else False,
        last_http_status=dev.last_http_status,
        last_successful_upload_at=_as_utc(dev.last_successful_upload_at),
        last_upload_failure_at=_as_utc(dev.last_upload_failure_at),
        last_upload_error=dev.last_upload_error,
        upload_success_count=dev.upload_success_count,
        upload_fail_count=dev.upload_fail_count,
        queue_depth=dev.queue_depth,
        uptime_ms=dev.uptime_ms,
        firmware_version=dev.firmware_version,
        safety_status=dev.safety_status,
        status_reason=dev.status_reason,
        co_raw=dev.co_raw,
        co_mv=dev.co_mv,
        methane_raw=dev.methane_raw,
        methane_mv=dev.methane_mv,
        water1_cm=dev.water1_cm,
        water2_cm=dev.water2_cm,
        water1_online=dev.water1_online,
        water2_online=dev.water2_online,
        mpu_online=dev.mpu_online,
        imu_chip=dev.imu_chip,
        fall_detected=dev.fall_detected,
        rfid_online=dev.rfid_online,
        worker_uid=dev.worker_uid,
        worker_present=dev.worker_present,
        buzzer_on=dev.buzzer_on,
        fan_on=dev.fan_on,
        led_state=dev.led_state,
        gas_sensors_valid=dev.gas_sensors_valid,
        water_sensors_valid=dev.water_sensors_valid,
        gas_danger=dev.gas_danger,
        water_danger=dev.water_danger,
        worker_emergency=dev.worker_emergency,
        sensor_fault=dev.sensor_fault,
    )


@router.get("/devices/status", summary="Get ESP32 hardware device connectivity status")
def get_devices_status(db: Session = Depends(get_db)):
    devices = list(db.scalars(select(HardwareDevice).order_by(HardwareDevice.last_seen_at.desc())))
    serialized = [build_hardware_device_out(d) for d in devices]
    primary = serialized[0] if serialized else None
    any_online = any(d.online for d in serialized)
    return {
        "online": any_online,
        "connection_status": "ONLINE" if any_online else "OFFLINE",
        "timeout_seconds": DEVICE_ONLINE_TIMEOUT_SEC,
        "primary_device": primary,
        "devices": serialized,
    }


@router.post("/devices/fan", response_model=FanState, summary="Set the fan state")
def set_fan(payload: FanCommand, db: Session = Depends(get_db)):
    fan = get_fan(db)
    fan.is_on = payload.is_on
    fan.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(fan)
    return fan


@router.get("/system/status", response_model=SystemStatus, summary="Get system status")
def system_status(db: Session = Depends(get_db)):
    latest = db.scalar(select(SensorReading).order_by(SensorReading.recorded_at.desc(), SensorReading.id.desc()))
    latest_hw = db.scalar(
        select(SensorReading)
        .where(SensorReading.data_source == "hardware")
        .order_by(SensorReading.recorded_at.desc(), SensorReading.id.desc())
    )
    latest_sim = db.scalar(
        select(SensorReading)
        .where(SensorReading.data_source == "simulator")
        .order_by(SensorReading.recorded_at.desc(), SensorReading.id.desc())
    )

    active_alerts = db.scalar(select(func.count()).select_from(Alert).where(Alert.resolved.is_(False))) or 0
    worker_count = db.scalar(select(func.count()).select_from(Worker).where(Worker.active.is_(True))) or 0
    fan = get_fan(db)

    dev = db.scalar(select(HardwareDevice).order_by(HardwareDevice.last_seen_at.desc()))
    hw_out = build_hardware_device_out(dev) if dev else None
    device_online = hw_out.online if hw_out else False

    latest_scan_row = db.scalar(select(WorkerScan).order_by(WorkerScan.scanned_at.desc(), WorkerScan.id.desc()))
    latest_scan_out = None
    if latest_scan_row is not None:
        worker_obj = db.get(Worker, latest_scan_row.worker_id) if latest_scan_row.worker_id else None
        latest_scan_out = WorkerScanOut(
            id=latest_scan_row.id,
            rfid_uid=latest_scan_row.rfid_uid,
            worker_id=latest_scan_row.worker_id,
            worker_name=worker_obj.name if worker_obj else None,
            result=latest_scan_row.result,
            scanned_at=latest_scan_row.scanned_at,
        )

    return SystemStatus(
        status="online",
        latest_sensor_reading=latest,
        active_alerts=active_alerts,
        fan=FanState.model_validate(fan),
        registered_workers=worker_count,
        device_online=device_online,
        device_status="ONLINE" if device_online else "OFFLINE",
        device_last_seen_at=hw_out.last_seen_at if hw_out else None,
        hardware_device=hw_out,
        latest_hardware_reading=latest_hw,
        latest_simulator_reading=latest_sim,
        latest_worker_scan=latest_scan_out,
        simulator_running=bool(_SIMULATOR_STATE.get("is_running", False)),
    )
