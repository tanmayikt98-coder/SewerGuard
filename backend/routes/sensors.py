from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from database import get_db
from models import Alert, DeviceState, HardwareDevice, SensorReading, utc_now
from schemas import SensorReadingCreate, SensorReadingOut

router = APIRouter(prefix="/api/sensors", tags=["Sensors"])


def _is_hardware_payload(payload: SensorReadingCreate) -> bool:
    if payload.data_source == "hardware":
        return True
    if payload.data_source in ("simulator", "legacy"):
        return False
    return any(
        val is not None
        for val in (
            payload.device_id,
            payload.co_raw,
            payload.methane_raw,
            payload.water1_cm,
            payload.water2_cm,
            payload.gas_sensors_valid,
            payload.water_sensors_valid,
            payload.safety_status,
            payload.buzzer_on,
            payload.fan_on,
        )
    )


def _build_hardware_reason(data: dict) -> str:
    if data.get("status_reason"):
        return str(data["status_reason"])
    reasons: list[str] = []
    if data.get("fall_detected"):
        reasons.append("Fall / post-impact immobility detected by IMU")
    if data.get("gas_danger"):
        reasons.append(f"High gas ADC (CO raw={data.get('co_raw')}, CH4 raw={data.get('methane_raw')})")
    elif data.get("gas_warning"):
        reasons.append(f"Elevated gas ADC (CO raw={data.get('co_raw')}, CH4 raw={data.get('methane_raw')})")
    if data.get("water_danger"):
        reasons.append(f"Critical water clearance (W1={data.get('water1_cm')}cm, W2={data.get('water2_cm')}cm)")
    elif data.get("water_warning"):
        reasons.append(f"Rising water clearance (W1={data.get('water1_cm')}cm, W2={data.get('water2_cm')}cm)")
    if data.get("sensor_fault"):
        reasons.append("One or more sensors offline/degraded")
    if not reasons:
        return "All connected hardware sensors within configured thresholds"
    return "; ".join(reasons)


@router.post("", response_model=SensorReadingOut, status_code=201, summary="Record sensor readings")
def create_sensor_reading(payload: SensorReadingCreate, db: Session = Depends(get_db)):
    data = payload.model_dump()
    firmware_version = data.pop("firmware_version", None)
    wifi_connected = data.pop("wifi_connected", None)
    data.pop("last_http_status", None)
    last_upload_error = data.pop("last_upload_error", None)
    last_failure_age_sec = data.pop("last_failure_age_sec", None)
    upload_success_count = data.pop("upload_success_count", None)
    upload_fail_count = data.pop("upload_fail_count", None)
    queue_depth = data.pop("queue_depth", None)
    is_hardware = _is_hardware_payload(payload)

    if data.get("data_source") is None:
        data["data_source"] = "hardware" if is_hardware else "legacy"

    if is_hardware:
        device_id = (data.get("device_id") or "ESP32-SEWER-01").strip()
        data["device_id"] = device_id

        # Normalize offline ultrasonic distances (-1.0 or online=False -> None)
        if data.get("water1_online") is False or (data.get("water1_cm") is not None and data["water1_cm"] < 0):
            data["water1_cm"] = None
            if data.get("water1_online") is None:
                data["water1_online"] = False
        elif data.get("water1_cm") is not None and data.get("water1_online") is None:
            data["water1_online"] = True

        if data.get("water2_online") is False or (data.get("water2_cm") is not None and data["water2_cm"] < 0):
            data["water2_cm"] = None
            if data.get("water2_online") is None:
                data["water2_online"] = False
        elif data.get("water2_cm") is not None and data.get("water2_online") is None:
            data["water2_online"] = True

        # Derive validity flags if omitted by hardware caller
        if data.get("gas_sensors_valid") is None and (data.get("co_raw") is not None or data.get("methane_raw") is not None):
            co_ok = data.get("co_raw") is None or data["co_raw"] > 10
            ch4_ok = data.get("methane_raw") is None or data["methane_raw"] > 10
            data["gas_sensors_valid"] = co_ok and ch4_ok

        if data.get("water_sensors_valid") is None and (data.get("water1_online") is not None or data.get("water2_online") is not None):
            w1_ok = bool(data.get("water1_online"))
            w2_ok = data.get("water2_online") is not False
            data["water_sensors_valid"] = w1_ok and w2_ok

        if data.get("sensor_fault") is None:
            if data.get("gas_sensors_valid") is False or data.get("water_sensors_valid") is False:
                data["sensor_fault"] = True

        # Normalize explicit SENSOR_ERROR status while setting sensor_fault=True
        if data.get("safety_status") == "SENSOR_ERROR":
            data["sensor_fault"] = True
            data["safety_status"] = "CAUTION"

        # Derive safety_status if omitted by caller
        if data.get("safety_status") is None:
            if data.get("fall_detected") or data.get("gas_danger") or data.get("water_danger") or data.get("worker_emergency"):
                data["safety_status"] = "DANGER"
            elif data.get("gas_warning") or data.get("water_warning") or data.get("sensor_fault"):
                data["safety_status"] = "CAUTION"
            else:
                data["safety_status"] = "SAFE"

        if not data.get("status_reason"):
            data["status_reason"] = _build_hardware_reason(data)
    else:
        # Backward compatibility: populate gas_level from co_level and vice versa for legacy/calibrated payloads
        if data.get("gas_level") is None:
            data["gas_level"] = data.get("co_level") if data.get("co_level") is not None else 0.0
        if data.get("co_level") is None and data.get("gas_level") is not None:
            data["co_level"] = data["gas_level"]

    reading = SensorReading(**data)
    db.add(reading)
    db.commit()
    db.refresh(reading)

    if is_hardware:
        device_id = data["device_id"]
        dev = db.scalar(select(HardwareDevice).where(HardwareDevice.device_id == device_id))
        if dev is None:
            dev = HardwareDevice(device_id=device_id, prev_safety_status="SAFE")
            db.add(dev)
            db.flush()

        prev_status = dev.prev_safety_status or "SAFE"
        prev_fall = bool(dev.prev_fall_detected)
        prev_gas_danger = bool(dev.prev_gas_danger)
        prev_water_danger = bool(dev.prev_water_danger)

        now = utc_now()
        dev.last_seen_at = now
        dev.last_successful_upload_at = now
        dev.wifi_rssi = data.get("wifi_rssi")
        dev.wifi_connected = True if wifi_connected is None else bool(wifi_connected)
        dev.last_http_status = 201
        if upload_success_count is not None:
            dev.upload_success_count = upload_success_count + 1
        else:
            dev.upload_success_count = (dev.upload_success_count or 0) + 1
        if upload_fail_count is not None:
            dev.upload_fail_count = upload_fail_count
        if queue_depth is not None:
            dev.queue_depth = queue_depth
        clean_err = (last_upload_error or "").strip()
        if clean_err:
            dev.last_upload_error = clean_err
            if last_failure_age_sec is not None and last_failure_age_sec >= 0:
                dev.last_upload_failure_at = now - timedelta(seconds=last_failure_age_sec)
            elif dev.last_upload_failure_at is None:
                dev.last_upload_failure_at = now
        dev.uptime_ms = data.get("uptime_ms")
        if firmware_version:
            dev.firmware_version = firmware_version
        dev.safety_status = data.get("safety_status")
        dev.status_reason = data.get("status_reason")
        dev.co_raw = data.get("co_raw")
        dev.co_mv = data.get("co_mv")
        dev.methane_raw = data.get("methane_raw")
        dev.methane_mv = data.get("methane_mv")
        dev.water1_cm = data.get("water1_cm")
        dev.water2_cm = data.get("water2_cm")
        dev.water1_online = data.get("water1_online")
        dev.water2_online = data.get("water2_online")
        dev.mpu_online = data.get("mpu_online")
        dev.imu_chip = data.get("imu_chip")
        dev.fall_detected = data.get("fall_detected")
        dev.rfid_online = data.get("rfid_online")
        dev.worker_uid = data.get("worker_uid")
        dev.worker_present = data.get("worker_present")
        dev.buzzer_on = data.get("buzzer_on")
        dev.fan_on = data.get("fan_on")
        dev.led_state = data.get("led_state")
        dev.gas_sensors_valid = data.get("gas_sensors_valid")
        dev.water_sensors_valid = data.get("water_sensors_valid")
        dev.gas_danger = data.get("gas_danger")
        dev.water_danger = data.get("water_danger")
        dev.worker_emergency = data.get("worker_emergency")
        dev.sensor_fault = data.get("sensor_fault")
        dev.latest_reading_id = reading.id

        # Sync physical fan relay state into DeviceState("fan")
        if data.get("fan_on") is not None:
            fan = db.scalar(select(DeviceState).where(DeviceState.device_name == "fan"))
            if fan is None:
                fan = DeviceState(device_name="fan", is_on=bool(data["fan_on"]), updated_at=now)
                db.add(fan)
            elif fan.is_on != bool(data["fan_on"]):
                fan.is_on = bool(data["fan_on"])
                fan.updated_at = now

        # Deduplicated hardware alert persistence on state transitions
        cur_status = data.get("safety_status") or "SAFE"
        cur_fall = bool(data.get("fall_detected"))
        cur_gas_danger = bool(data.get("gas_danger"))
        cur_water_danger = bool(data.get("water_danger"))
        cur_worker_emergency = bool(data.get("worker_emergency"))
        cur_sensor_fault = bool(data.get("sensor_fault"))

        if cur_status == "DANGER":
            new_trigger = (
                prev_status != "DANGER"
                or (cur_fall and not prev_fall)
                or (cur_gas_danger and not prev_gas_danger)
                or (cur_water_danger and not prev_water_danger)
            )
            if new_trigger:
                if cur_fall:
                    alert_type = "hardware_fall_detected"
                elif cur_worker_emergency:
                    alert_type = "hardware_worker_emergency"
                elif cur_gas_danger:
                    alert_type = "hardware_gas_danger"
                elif cur_water_danger:
                    alert_type = "hardware_water_danger"
                else:
                    alert_type = "hardware_danger"
                msg = f"[ESP32 {device_id} DANGER] {data.get('status_reason') or 'Critical threshold exceeded.'}"
                db.add(
                    Alert(
                        alert_type=alert_type,
                        message=msg,
                        severity="critical",
                        source="hardware",
                        device_id=device_id,
                    )
                )
        elif cur_status == "CAUTION" and prev_status == "SAFE":
            alert_type = (
                "hardware_sensor_error"
                if cur_sensor_fault and not data.get("gas_warning") and not data.get("water_warning")
                else "hardware_caution"
            )
            msg = f"[ESP32 {device_id} CAUTION] {data.get('status_reason') or 'Sensor advisory condition active.'}"
            db.add(
                Alert(
                    alert_type=alert_type,
                    message=msg,
                    severity="warning",
                    source="hardware",
                    device_id=device_id,
                )
            )

        dev.prev_safety_status = cur_status
        dev.prev_fall_detected = cur_fall
        dev.prev_gas_danger = cur_gas_danger
        dev.prev_water_danger = cur_water_danger
        db.commit()

    return reading


@router.get("/latest/hardware", response_model=SensorReadingOut, summary="Get the latest real ESP32 hardware reading")
def latest_hardware_sensor_reading(db: Session = Depends(get_db)):
    reading = db.scalar(
        select(SensorReading)
        .where(SensorReading.data_source == "hardware")
        .order_by(SensorReading.recorded_at.desc(), SensorReading.id.desc())
    )
    if reading is None:
        raise HTTPException(status_code=404, detail="No hardware sensor readings have been recorded")
    return reading


@router.get("/latest", response_model=SensorReadingOut, summary="Get the latest sensor reading")
def latest_sensor_reading(
    source: str | None = Query(default=None, pattern=r"^(hardware|simulator|legacy)$"),
    db: Session = Depends(get_db),
):
    stmt = select(SensorReading)
    if source:
        stmt = stmt.where(SensorReading.data_source == source)
    reading = db.scalar(stmt.order_by(SensorReading.recorded_at.desc(), SensorReading.id.desc()))
    if reading is None:
        raise HTTPException(status_code=404, detail="No sensor readings have been recorded")
    return reading


@router.get("/history", response_model=list[SensorReadingOut], summary="Get sensor history")
def sensor_history(
    limit: int = Query(default=100, ge=1, le=1000),
    source: str | None = Query(default=None, pattern=r"^(hardware|simulator|legacy)$"),
    db: Session = Depends(get_db),
):
    stmt = select(SensorReading)
    if source:
        stmt = stmt.where(SensorReading.data_source == source)
    return list(db.scalars(stmt.order_by(SensorReading.recorded_at.desc(), SensorReading.id.desc()).limit(limit)))
