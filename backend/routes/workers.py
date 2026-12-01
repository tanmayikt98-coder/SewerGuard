from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from database import get_db
from models import Worker, WorkerScan
from schemas import WorkerCreate, WorkerOut, WorkerScanCreate, WorkerScanOut

router = APIRouter(prefix="/api/workers", tags=["Workers"])


@router.post("/scan", response_model=WorkerScanOut, status_code=201, summary="Record an RFID scan")
def scan_worker(payload: WorkerScanCreate, db: Session = Depends(get_db)):
    uid_clean = payload.rfid_uid.strip()
    worker = db.scalar(select(Worker).where(Worker.rfid_uid == uid_clean, Worker.active.is_(True)))
    if worker is None:
        worker = db.scalar(select(Worker).where(func.upper(Worker.rfid_uid) == uid_clean.upper(), Worker.active.is_(True)))

    scan = WorkerScan(
        rfid_uid=uid_clean,
        worker_id=worker.id if worker else None,
        result="authorized" if worker else "unknown",
    )
    db.add(scan)
    db.commit()
    db.refresh(scan)
    return WorkerScanOut(
        id=scan.id,
        rfid_uid=scan.rfid_uid,
        worker_id=scan.worker_id,
        worker_name=worker.name if worker else None,
        result=scan.result,
        scanned_at=scan.scanned_at,
    )


@router.get("/scans", response_model=list[WorkerScanOut], summary="List recent RFID scans")
def list_worker_scans(limit: int = Query(default=25, ge=1, le=200), db: Session = Depends(get_db)):
    scans = list(db.scalars(select(WorkerScan).order_by(WorkerScan.scanned_at.desc(), WorkerScan.id.desc()).limit(limit)))
    out: list[WorkerScanOut] = []
    for s in scans:
        worker_obj = db.get(Worker, s.worker_id) if s.worker_id else None
        out.append(
            WorkerScanOut(
                id=s.id,
                rfid_uid=s.rfid_uid,
                worker_id=s.worker_id,
                worker_name=worker_obj.name if worker_obj else None,
                result=s.result,
                scanned_at=s.scanned_at,
            )
        )
    return out


@router.get("/scans/latest", response_model=WorkerScanOut, summary="Get the latest RFID scan")
def latest_worker_scan(db: Session = Depends(get_db)):
    s = db.scalar(select(WorkerScan).order_by(WorkerScan.scanned_at.desc(), WorkerScan.id.desc()))
    if s is None:
        raise HTTPException(status_code=404, detail="No RFID scans have been recorded")
    worker_obj = db.get(Worker, s.worker_id) if s.worker_id else None
    return WorkerScanOut(
        id=s.id,
        rfid_uid=s.rfid_uid,
        worker_id=s.worker_id,
        worker_name=worker_obj.name if worker_obj else None,
        result=s.result,
        scanned_at=s.scanned_at,
    )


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
