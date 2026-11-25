from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from database import get_db
from models import Alert
from schemas import AlertCreate, AlertOut

router = APIRouter(prefix="/api/alerts", tags=["Alerts"])


@router.post("", response_model=AlertOut, status_code=201, summary="Create an emergency alert")
def create_alert(payload: AlertCreate, db: Session = Depends(get_db)):
    alert = Alert(**payload.model_dump())
    db.add(alert)
    db.commit()
    db.refresh(alert)
    return alert


@router.get("", response_model=list[AlertOut], summary="List recent alerts")
def list_alerts(limit: int = Query(default=100, ge=1, le=1000), db: Session = Depends(get_db)):
    return list(db.scalars(select(Alert).order_by(Alert.created_at.desc()).limit(limit)))
