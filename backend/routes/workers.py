from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from database import get_db
from models import Worker, WorkerScan
from schemas import WorkerCreate, WorkerOut, WorkerScanCreate, WorkerScanOut

router = APIRouter(prefix="/api/workers", tags=["Workers"])


@router.post("/scan", response_model=WorkerScanOut, status_code=201, summary="Record an RFID scan")
def scan_worker(payload: WorkerScanCreate, db: Session = Depends(get_db)):
    worker = db.scalar(select(Worker).where(Worker.rfid_uid == payload.rfid_uid, Worker.active.is_(True)))
    scan = WorkerScan(rfid_uid=payload.rfid_uid, worker_id=worker.id if worker else None,
                      result="authorized" if worker else "unknown")
    db.add(scan)
    db.commit()
    db.refresh(scan)
    return WorkerScanOut(id=scan.id, rfid_uid=scan.rfid_uid, worker_id=scan.worker_id,
                         worker_name=worker.name if worker else None, result=scan.result, scanned_at=scan.scanned_at)


@router.get("", response_model=list[WorkerOut], summary="List registered workers")
def list_workers(db: Session = Depends(get_db)):
    return list(db.scalars(select(Worker).order_by(Worker.name)))


@router.post("", response_model=WorkerOut, status_code=201, summary="Register a worker")
def create_worker(payload: WorkerCreate, db: Session = Depends(get_db)):
    worker = Worker(**payload.model_dump())
    db.add(worker)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="That RFID UID is already registered") from exc
    db.refresh(worker)
    return worker
