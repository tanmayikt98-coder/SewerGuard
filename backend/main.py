"""SewerGuard Smart Sewer Entry and Worker Safety API."""

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from database import Base, SessionLocal, engine, ensure_schema_compatible
from models import Alert, DeviceState, SensorReading, Worker
from routes import alerts, devices, sensors, workers, simulator


def seed_demo_data() -> None:
    """Seed starter records when the database tables are empty."""
    with SessionLocal() as db:
        if db.scalar(select(SensorReading.id).limit(1)) is None:
            db.add(SensorReading(gas_level=12.5, temperature=27.0, humidity=68.0, water_level=18.0))
        if db.scalar(select(Worker.id).limit(1)) is None:
            db.add_all([Worker(name="Asha Demo", rfid_uid="SG-1001"), Worker(name="Ravi Demo", rfid_uid="SG-1002")])
        if db.scalar(select(Alert.id).limit(1)) is None:
            db.add(Alert(alert_type="system_test", message="Demo alert: SewerGuard API is ready.", severity="info"))
        if db.scalar(select(DeviceState.id).where(DeviceState.device_name == "fan")) is None:
            db.add(DeviceState(device_name="fan", is_on=False))
        db.commit()


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    ensure_schema_compatible(engine)
    seed_demo_data()
    yield


app = FastAPI(title="SewerGuard API", description="API for sewer sensors, worker entry, safety alerts, and devices.",
              version="1.0.0", lifespan=lifespan)

cors_origins_env = os.getenv("CORS_ORIGINS", "")
allowed_origins = [
    "http://localhost:3000", "http://127.0.0.1:3000",
    "http://localhost:5173", "http://127.0.0.1:5173",
    "http://localhost:5175", "http://127.0.0.1:5175",
    "https://frontend-mu-brown-avyjlqp4ee.vercel.app",
]
if cors_origins_env:
    allowed_origins.extend([o.strip() for o in cors_origins_env.split(",") if o.strip()])

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(sensors.router)
app.include_router(workers.router)
app.include_router(alerts.router)
app.include_router(devices.router)
app.include_router(simulator.router)


@app.get("/", tags=["Health"])
def root():
    return {"name": "SewerGuard API", "status": "online", "docs": "/docs"}


@app.exception_handler(SQLAlchemyError)
async def database_error_handler(_: Request, exc: SQLAlchemyError):
    return JSONResponse(status_code=500, content={"detail": "A database error occurred", "error": type(exc).__name__})
