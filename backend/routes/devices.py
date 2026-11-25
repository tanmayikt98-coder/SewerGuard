from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from database import get_db
from models import Alert, DeviceState, SensorReading, Worker
from schemas import FanCommand, FanState, SystemStatus

router = APIRouter(prefix="/api", tags=["Devices and system"])


def get_fan(db: Session) -> DeviceState:
    fan = db.scalar(select(DeviceState).where(DeviceState.device_name == "fan"))
    if fan is None:
        fan = DeviceState(device_name="fan", is_on=False)
        db.add(fan)
        db.commit()
        db.refresh(fan)
    return fan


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
    active_alerts = db.scalar(select(func.count()).select_from(Alert).where(Alert.resolved.is_(False))) or 0
    worker_count = db.scalar(select(func.count()).select_from(Worker).where(Worker.active.is_(True))) or 0
    fan = get_fan(db)
    return SystemStatus(status="online", latest_sensor_reading=latest, active_alerts=active_alerts,
                        fan=FanState.model_validate(fan), registered_workers=worker_count)
