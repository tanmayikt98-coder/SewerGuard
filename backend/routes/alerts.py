from fastapi import APIRouter, Depends, HTTPException, Query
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
def list_alerts(
    limit: int = Query(default=100, ge=1, le=1000),
    source: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    stmt = select(Alert)
    if source:
        stmt = stmt.where(Alert.source == source)
    return list(db.scalars(stmt.order_by(Alert.created_at.desc(), Alert.id.desc()).limit(limit)))


@router.post("/{alert_id}/resolve", response_model=AlertOut, summary="Mark an alert as resolved")
def resolve_alert(alert_id: int, db: Session = Depends(get_db)):
    alert = db.get(Alert, alert_id)
    if alert is None:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.resolved = True
    db.commit()
    db.refresh(alert)
    return alert
