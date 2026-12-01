"""SewerGuard Software Sensor Simulator & Hazard Detection API."""

import random
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from database import get_db
from models import Alert, DeviceState, SensorReading
from schemas import SensorReadingOut


router = APIRouter(prefix="/api/simulator", tags=["Simulator"])

# Hazard thresholds (documented industrial safety standards)
# Units: H2S (ppm), CO (ppm), Methane (ppm), Oxygen (%), Water level (cm)
HAZARD_THRESHOLDS = {
    "h2s": {"safe_max": 5.0, "caution_max": 10.0},        # >10 ppm is DANGER
    "co": {"safe_max": 35.0, "caution_max": 100.0},       # >100 ppm is DANGER
    "methane": {"safe_max": 5000.0, "caution_max": 10000.0}, # >10,000 ppm (>20% LEL) is DANGER
    "oxygen": {"danger_low": 19.0, "safe_low": 19.5, "safe_high": 23.5, "danger_high": 24.0},
    "water_level": {"safe_max": 50.0, "caution_max": 120.0},  # >120 cm is DANGER flood
}


class HazardAssessment(BaseModel):
    overall_status: Literal["SAFE", "CAUTION", "DANGER"]
    h2s_status: Literal["SAFE", "CAUTION", "DANGER"]
    co_status: Literal["SAFE", "CAUTION", "DANGER"]
    methane_status: Literal["SAFE", "CAUTION", "DANGER"]
    oxygen_status: Literal["SAFE", "CAUTION", "DANGER"]
    water_status: Literal["SAFE", "CAUTION", "DANGER"]
    summary_messages: list[str]
    disclaimer: str = (
        "DEMO DATA: Simulated readings must NEVER be treated as actual hardware measurements "
        "or used as evidence of safe confined-space entry."
    )


class SimulationGenerateRequest(BaseModel):
    scenario: Literal["normal", "warning", "emergency"] = Field(
        default="normal",
        description="Scenario preset to simulate"
    )
    auto_trigger_fan: bool = Field(default=True, description="Sync fan state on caution/danger")
    auto_log_alert: bool = Field(default=True, description="Deduplicated alert recording")


class SimulatorToggleRequest(BaseModel):
    running: bool | None = Field(default=None, description="True to start, False to stop")
    start: bool | None = Field(default=None, description="Alternative key for running")
    scenario: Literal["normal", "warning", "emergency"] | None = Field(default="normal")


class SimulatorState(BaseModel):
    is_running: bool
    current_scenario: str
    last_generated_at: datetime | None
    total_simulated_readings: int
    hazard: HazardAssessment | None
    disclaimer: str = "DEMONSTRATION SIMULATOR ONLY - NOT PHYSICAL HARDWARE"


# In-memory simulator status state
_SIMULATOR_STATE = {
    "is_running": False,
    "current_scenario": "normal",
    "last_generated_at": None,
    "total_simulated_readings": 0,
    "last_alert_status": "SAFE",  # State latch for alert deduplication
}


def assess_hazard(reading: SensorReading | SensorReadingOut) -> HazardAssessment:
    """Evaluate readings against documented thresholds to classify hazard level."""
    h2s = reading.h2s_level if reading.h2s_level is not None else 0.0
    co = reading.co_level if reading.co_level is not None else (reading.gas_level if reading.gas_level is not None else 0.0)
    methane = reading.methane_level if reading.methane_level is not None else 0.0
    oxygen = reading.oxygen_level if reading.oxygen_level is not None else 20.9
    water = reading.water_level

    messages: list[str] = []

    # H2S assessment
    if h2s > HAZARD_THRESHOLDS["h2s"]["caution_max"]:
        h2s_status = "DANGER"
        messages.append(f"CRITICAL: H2S at {h2s:.1f} ppm exceeds IDLH ceiling threshold (>10 ppm).")
    elif h2s >= HAZARD_THRESHOLDS["h2s"]["safe_max"]:
        h2s_status = "CAUTION"
        messages.append(f"CAUTION: H2S at {h2s:.1f} ppm is elevated (5-10 ppm).")
    else:
        h2s_status = "SAFE"

    # CO assessment
    if co > HAZARD_THRESHOLDS["co"]["caution_max"]:
        co_status = "DANGER"
        messages.append(f"CRITICAL: CO at {co:.1f} ppm exceeds danger threshold (>100 ppm).")
    elif co >= HAZARD_THRESHOLDS["co"]["safe_max"]:
        co_status = "CAUTION"
        messages.append(f"CAUTION: CO at {co:.1f} ppm exceeds advisory threshold (35-100 ppm).")
    else:
        co_status = "SAFE"

    # Methane assessment
    if methane > HAZARD_THRESHOLDS["methane"]["caution_max"]:
        methane_status = "DANGER"
        messages.append(f"CRITICAL: Methane at {methane:.0f} ppm exceeds 20% LEL explosion risk.")
    elif methane >= HAZARD_THRESHOLDS["methane"]["safe_max"]:
        methane_status = "CAUTION"
        messages.append(f"CAUTION: Methane at {methane:.0f} ppm elevated (10-20% LEL).")
    else:
        methane_status = "SAFE"

    # Oxygen assessment
    if oxygen < HAZARD_THRESHOLDS["oxygen"]["danger_low"]:
        oxygen_status = "DANGER"
        messages.append(f"CRITICAL: Oxygen deficiency at {oxygen:.1f}% (<19.0% asphyxiation hazard).")
    elif oxygen > HAZARD_THRESHOLDS["oxygen"]["danger_high"]:
        oxygen_status = "DANGER"
        messages.append(f"CRITICAL: Oxygen enrichment at {oxygen:.1f}% (>24.0% flammability risk).")
    elif oxygen < HAZARD_THRESHOLDS["oxygen"]["safe_low"] or oxygen > HAZARD_THRESHOLDS["oxygen"]["safe_high"]:
        oxygen_status = "CAUTION"
        messages.append(f"CAUTION: Oxygen at {oxygen:.1f}% outside nominal range (19.5-23.5%).")
    else:
        oxygen_status = "SAFE"

    # Water assessment
    if water is None:
        water_status = "SAFE"
    elif water > HAZARD_THRESHOLDS["water_level"]["caution_max"]:
        water_status = "DANGER"
        messages.append(f"CRITICAL: Water depth at {water:.1f} cm indicates sewer flood surge.")
    elif water >= HAZARD_THRESHOLDS["water_level"]["safe_max"]:
        water_status = "CAUTION"
        messages.append(f"CAUTION: Water depth at {water:.1f} cm indicates rising sewer inflow.")
    else:
        water_status = "SAFE"

    # Overall hazard determination
    statuses = [h2s_status, co_status, methane_status, oxygen_status, water_status]
    if "DANGER" in statuses:
        overall = "DANGER"
    elif "CAUTION" in statuses:
        overall = "CAUTION"
    else:
        overall = "SAFE"

    if overall == "SAFE":
        messages.append("All simulated atmospheric and liquid parameters within baseline limits.")

    return HazardAssessment(
        overall_status=overall,
        h2s_status=h2s_status,
        co_status=co_status,
        methane_status=methane_status,
        oxygen_status=oxygen_status,
        water_status=water_status,
        summary_messages=messages,
    )


def generate_demo_values(scenario: str) -> dict:
    """Generate realistic demonstration sensor telemetry for a scenario."""
    if scenario == "emergency":
        co = round(random.uniform(130.0, 210.0), 1)
        h2s = round(random.uniform(14.0, 32.0), 1)
        methane = round(random.uniform(15000.0, 26000.0), 0)
        oxygen = round(random.uniform(16.5, 18.2), 1)
        temp = round(random.uniform(33.0, 38.0), 1)
        humidity = round(random.uniform(88.0, 96.0), 1)
        water = round(random.uniform(135.0, 180.0), 1)
    elif scenario == "warning":
        co = round(random.uniform(45.0, 85.0), 1)
        h2s = round(random.uniform(5.5, 9.2), 1)
        methane = round(random.uniform(6000.0, 9500.0), 0)
        oxygen = round(random.uniform(19.1, 19.4), 1)
        temp = round(random.uniform(28.0, 32.0), 1)
        humidity = round(random.uniform(75.0, 85.0), 1)
        water = round(random.uniform(65.0, 105.0), 1)
    else:  # normal
        co = round(random.uniform(8.0, 19.0), 1)
        h2s = round(random.uniform(0.2, 2.5), 1)
        methane = round(random.uniform(250.0, 1500.0), 0)
        oxygen = round(random.uniform(20.8, 21.0), 1)
        temp = round(random.uniform(21.0, 25.5), 1)
        humidity = round(random.uniform(55.0, 68.0), 1)
        water = round(random.uniform(12.0, 28.0), 1)

    return {
        "gas_level": co,
        "co_level": co,
        "h2s_level": h2s,
        "methane_level": methane,
        "oxygen_level": oxygen,
        "temperature": temp,
        "humidity": humidity,
        "water_level": water,
    }


@router.get("/status", response_model=SimulatorState, summary="Get simulation state and current hazard assessment")
def get_simulator_status(db: Session = Depends(get_db)):
    latest = db.scalar(
        select(SensorReading)
        .where(SensorReading.data_source.in_(["simulator", "legacy"]))
        .order_by(SensorReading.recorded_at.desc(), SensorReading.id.desc())
    )
    hazard = assess_hazard(latest) if latest else None
    return SimulatorState(
        is_running=_SIMULATOR_STATE["is_running"],
        current_scenario=_SIMULATOR_STATE["current_scenario"],
        last_generated_at=_SIMULATOR_STATE["last_generated_at"],
        total_simulated_readings=_SIMULATOR_STATE["total_simulated_readings"],
        hazard=hazard,
    )


@router.post("/toggle", response_model=SimulatorState, summary="Start or stop demo simulation loop")
def toggle_simulator(
    start: bool | None = Query(default=None, description="True to start, False to stop"),
    scenario: Literal["normal", "warning", "emergency"] | None = Query(default=None),
    body: SimulatorToggleRequest | None = None,
    db: Session = Depends(get_db)
):
    target_start = True
    if body is not None:
        if body.running is not None:
            target_start = body.running
        elif body.start is not None:
            target_start = body.start
        if body.scenario:
            _SIMULATOR_STATE["current_scenario"] = body.scenario

    if start is not None:
        target_start = start
    if scenario is not None:
        _SIMULATOR_STATE["current_scenario"] = scenario

    _SIMULATOR_STATE["is_running"] = target_start
    latest = db.scalar(
        select(SensorReading)
        .where(SensorReading.data_source.in_(["simulator", "legacy"]))
        .order_by(SensorReading.recorded_at.desc(), SensorReading.id.desc())
    )
    hazard = assess_hazard(latest) if latest else None
    return SimulatorState(
        is_running=_SIMULATOR_STATE["is_running"],
        current_scenario=_SIMULATOR_STATE["current_scenario"],
        last_generated_at=_SIMULATOR_STATE["last_generated_at"],
        total_simulated_readings=_SIMULATOR_STATE["total_simulated_readings"],
        hazard=hazard,
    )


@router.post("/generate", response_model=SensorReadingOut, status_code=201, summary="Generate a demonstration reading")
def generate_reading(payload: SimulationGenerateRequest, db: Session = Depends(get_db)):
    """Generate a realistic demonstration reading, persist to DB, and trigger deduplicated alerts/fan sync."""
    values = generate_demo_values(payload.scenario)
    values["data_source"] = "simulator"
    reading = SensorReading(**values)
    db.add(reading)
    db.commit()
    db.refresh(reading)

    # Update simulator metrics
    _SIMULATOR_STATE["last_generated_at"] = reading.recorded_at
    _SIMULATOR_STATE["total_simulated_readings"] += 1
    _SIMULATOR_STATE["current_scenario"] = payload.scenario

    # Perform hazard assessment
    hazard = assess_hazard(reading)

    # Alert deduplication: only create an alert on state transition into CAUTION or DANGER
    if payload.auto_log_alert:
        prev_status = _SIMULATOR_STATE["last_alert_status"]
        if hazard.overall_status in ("CAUTION", "DANGER") and hazard.overall_status != prev_status:
            severity = "critical" if hazard.overall_status == "DANGER" else "warning"
            alert_type = f"demo_hazard_{hazard.overall_status.lower()}"
            msg = f"[DEMO HAZARD: {hazard.overall_status}] " + "; ".join(hazard.summary_messages[:2])
            db.add(Alert(alert_type=alert_type, message=msg, severity=severity, source="simulator"))
            db.commit()
            _SIMULATOR_STATE["last_alert_status"] = hazard.overall_status
        elif hazard.overall_status == "SAFE":
            _SIMULATOR_STATE["last_alert_status"] = "SAFE"

    # Fan automation: sync fan state on danger or caution if requested
    if payload.auto_trigger_fan:
        fan = db.scalar(select(DeviceState).where(DeviceState.device_name == "fan"))
        if fan:
            should_run = hazard.overall_status in ("CAUTION", "DANGER")
            if fan.is_on != should_run:
                fan.is_on = should_run
                fan.updated_at = datetime.now(timezone.utc)
                db.commit()

    return reading
