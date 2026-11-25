from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from database import get_db
from models import SensorReading
from schemas import SensorReadingCreate, SensorReadingOut

router = APIRouter(prefix="/api/sensors", tags=["Sensors"])


@router.post("", response_model=SensorReadingOut, status_code=201, summary="Record sensor readings")
def create_sensor_reading(payload: SensorReadingCreate, db: Session = Depends(get_db)):
    data = payload.model_dump()
    # Backward compatibility: populate gas_level from co_level if gas_level is omitted
    if data.get("gas_level") is None:
        data["gas_level"] = data.get("co_level") if data.get("co_level") is not None else 0.0
    # Backward compatibility: populate co_level from gas_level if co_level is omitted
    if data.get("co_level") is None and data.get("gas_level") is not None:
        data["co_level"] = data["gas_level"]
    reading = SensorReading(**data)
    db.add(reading)
    db.commit()
    db.refresh(reading)
    return reading


@router.get("/latest", response_model=SensorReadingOut, summary="Get the latest sensor reading")
def latest_sensor_reading(db: Session = Depends(get_db)):
    reading = db.scalar(select(SensorReading).order_by(SensorReading.recorded_at.desc(), SensorReading.id.desc()))
    if reading is None:
        raise HTTPException(status_code=404, detail="No sensor readings have been recorded")
    return reading


@router.get("/history", response_model=list[SensorReadingOut], summary="Get sensor history")
def sensor_history(limit: int = Query(default=100, ge=1, le=1000), db: Session = Depends(get_db)):
    return list(db.scalars(select(SensorReading).order_by(SensorReading.recorded_at.desc()).limit(limit)))
