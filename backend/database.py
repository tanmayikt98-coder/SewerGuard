"""Database setup for SewerGuard supporting SQLite and PostgreSQL."""

import os
from collections.abc import Generator
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{(BASE_DIR / 'sewerguard.db').as_posix()}")

# Normalize PostgreSQL URL scheme for SQLAlchemy and psycopg2:
# 1. Render provides 'postgres://' URLs, which SQLAlchemy 1.4+ rejects (requires 'postgresql://').
# 2. In SQLAlchemy 2+, a bare 'postgresql://' defaults to psycopg (v3). Specifying '+psycopg2'
#    ensures SQLAlchemy correctly binds to the installed psycopg2-binary driver.
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+psycopg2://", 1)
elif DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg2://", 1)

# 'check_same_thread' is an SQLite-specific argument. Passing it to PostgreSQL causes
# psycopg2 to raise an invalid connection option ProgrammingError.
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args,
    pool_pre_ping=True,
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    """Base class shared by database models."""


SENSOR_READING_NEW_COLUMNS: list[tuple[str, str, str]] = [
    ("data_source", "VARCHAR(24) NOT NULL DEFAULT 'legacy'", "VARCHAR(24) NOT NULL DEFAULT 'legacy'"),
    ("device_id", "VARCHAR(64) DEFAULT NULL", "VARCHAR(64) DEFAULT NULL"),
    ("co_raw", "INTEGER DEFAULT NULL", "INTEGER DEFAULT NULL"),
    ("co_mv", "INTEGER DEFAULT NULL", "INTEGER DEFAULT NULL"),
    ("methane_raw", "INTEGER DEFAULT NULL", "INTEGER DEFAULT NULL"),
    ("methane_mv", "INTEGER DEFAULT NULL", "INTEGER DEFAULT NULL"),
    ("water1_cm", "FLOAT DEFAULT NULL", "DOUBLE PRECISION DEFAULT NULL"),
    ("water2_cm", "FLOAT DEFAULT NULL", "DOUBLE PRECISION DEFAULT NULL"),
    ("water1_online", "BOOLEAN DEFAULT NULL", "BOOLEAN DEFAULT NULL"),
    ("water2_online", "BOOLEAN DEFAULT NULL", "BOOLEAN DEFAULT NULL"),
    ("mpu_online", "BOOLEAN DEFAULT NULL", "BOOLEAN DEFAULT NULL"),
    ("imu_chip", "VARCHAR(32) DEFAULT NULL", "VARCHAR(32) DEFAULT NULL"),
    ("accel_x", "FLOAT DEFAULT NULL", "DOUBLE PRECISION DEFAULT NULL"),
    ("accel_y", "FLOAT DEFAULT NULL", "DOUBLE PRECISION DEFAULT NULL"),
    ("accel_z", "FLOAT DEFAULT NULL", "DOUBLE PRECISION DEFAULT NULL"),
    ("accel_magnitude", "FLOAT DEFAULT NULL", "DOUBLE PRECISION DEFAULT NULL"),
    ("gyro_x", "FLOAT DEFAULT NULL", "DOUBLE PRECISION DEFAULT NULL"),
    ("gyro_y", "FLOAT DEFAULT NULL", "DOUBLE PRECISION DEFAULT NULL"),
    ("gyro_z", "FLOAT DEFAULT NULL", "DOUBLE PRECISION DEFAULT NULL"),
    ("gyro_magnitude", "FLOAT DEFAULT NULL", "DOUBLE PRECISION DEFAULT NULL"),
    ("imu_temp_c", "FLOAT DEFAULT NULL", "DOUBLE PRECISION DEFAULT NULL"),
    ("fall_detected", "BOOLEAN DEFAULT NULL", "BOOLEAN DEFAULT NULL"),
    ("rfid_online", "BOOLEAN DEFAULT NULL", "BOOLEAN DEFAULT NULL"),
    ("worker_uid", "VARCHAR(64) DEFAULT NULL", "VARCHAR(64) DEFAULT NULL"),
    ("worker_present", "BOOLEAN DEFAULT NULL", "BOOLEAN DEFAULT NULL"),
    ("gas_sensors_valid", "BOOLEAN DEFAULT NULL", "BOOLEAN DEFAULT NULL"),
    ("water_sensors_valid", "BOOLEAN DEFAULT NULL", "BOOLEAN DEFAULT NULL"),
    ("gas_danger", "BOOLEAN DEFAULT NULL", "BOOLEAN DEFAULT NULL"),
    ("gas_warning", "BOOLEAN DEFAULT NULL", "BOOLEAN DEFAULT NULL"),
    ("water_danger", "BOOLEAN DEFAULT NULL", "BOOLEAN DEFAULT NULL"),
    ("water_warning", "BOOLEAN DEFAULT NULL", "BOOLEAN DEFAULT NULL"),
    ("worker_emergency", "BOOLEAN DEFAULT NULL", "BOOLEAN DEFAULT NULL"),
    ("sensor_fault", "BOOLEAN DEFAULT NULL", "BOOLEAN DEFAULT NULL"),
    ("safety_status", "VARCHAR(16) DEFAULT NULL", "VARCHAR(16) DEFAULT NULL"),
    ("buzzer_on", "BOOLEAN DEFAULT NULL", "BOOLEAN DEFAULT NULL"),
    ("fan_on", "BOOLEAN DEFAULT NULL", "BOOLEAN DEFAULT NULL"),
    ("led_state", "VARCHAR(16) DEFAULT NULL", "VARCHAR(16) DEFAULT NULL"),
    ("wifi_rssi", "INTEGER DEFAULT NULL", "INTEGER DEFAULT NULL"),
    ("uptime_ms", "INTEGER DEFAULT NULL", "INTEGER DEFAULT NULL"),
    ("status_reason", "TEXT DEFAULT NULL", "TEXT DEFAULT NULL"),
]

ALERT_NEW_COLUMNS: list[tuple[str, str, str]] = [
    ("source", "VARCHAR(24) DEFAULT 'system'", "VARCHAR(24) DEFAULT 'system'"),
    ("device_id", "VARCHAR(64) DEFAULT NULL", "VARCHAR(64) DEFAULT NULL"),
]

HARDWARE_DEVICE_NEW_COLUMNS: list[tuple[str, str, str]] = [
    ("gas_sensors_valid", "BOOLEAN DEFAULT NULL", "BOOLEAN DEFAULT NULL"),
    ("water_sensors_valid", "BOOLEAN DEFAULT NULL", "BOOLEAN DEFAULT NULL"),
    ("wifi_connected", "BOOLEAN DEFAULT NULL", "BOOLEAN DEFAULT NULL"),
    ("last_http_status", "INTEGER DEFAULT NULL", "INTEGER DEFAULT NULL"),
    ("last_successful_upload_at", "DATETIME DEFAULT NULL", "TIMESTAMPTZ DEFAULT NULL"),
    ("last_upload_failure_at", "DATETIME DEFAULT NULL", "TIMESTAMPTZ DEFAULT NULL"),
    ("last_upload_error", "TEXT DEFAULT NULL", "TEXT DEFAULT NULL"),
    ("upload_success_count", "INTEGER DEFAULT NULL", "INTEGER DEFAULT NULL"),
    ("upload_fail_count", "INTEGER DEFAULT NULL", "INTEGER DEFAULT NULL"),
    ("queue_depth", "INTEGER DEFAULT NULL", "INTEGER DEFAULT NULL"),
]


def ensure_schema_compatible(target_engine: Engine) -> None:
    """Apply idempotent, non-destructive column migrations while preserving all existing rows."""
    dialect = target_engine.dialect.name
    inspector = inspect(target_engine)
    existing_tables = set(inspector.get_table_names())

    with target_engine.begin() as conn:
        if "sensor_readings" in existing_tables:
            cols_info = inspector.get_columns("sensor_readings")
            existing_cols = {c["name"]: c for c in cols_info}

            # Allow NULL on legacy non-null sensor columns so real hardware without DHT22/O2 never fabricates data
            nullable_targets = ("gas_level", "temperature", "humidity", "water_level")
            if dialect == "sqlite":
                needs_rebuild = any(
                    col in existing_cols and not existing_cols[col].get("nullable", True)
                    for col in nullable_targets
                )
                if needs_rebuild:
                    # Add missing columns first if any aren't present yet, or rebuild with full target schema
                    existing_names = [c["name"] for c in cols_info]
                    copy_cols = ", ".join(existing_names)
                    conn.execute(text("""
                        CREATE TABLE sensor_readings_migrated (
                            id INTEGER NOT NULL PRIMARY KEY,
                            gas_level FLOAT DEFAULT NULL,
                            temperature FLOAT DEFAULT NULL,
                            humidity FLOAT DEFAULT NULL,
                            water_level FLOAT DEFAULT NULL,
                            recorded_at DATETIME NOT NULL,
                            h2s_level FLOAT DEFAULT NULL,
                            co_level FLOAT DEFAULT NULL,
                            methane_level FLOAT DEFAULT NULL,
                            oxygen_level FLOAT DEFAULT NULL
                        )
                    """))
                    legacy_base = [
                        c for c in (
                            "id", "gas_level", "temperature", "humidity", "water_level",
                            "recorded_at", "h2s_level", "co_level", "methane_level", "oxygen_level",
                        )
                        if c in existing_names
                    ]
                    legacy_cols_sql = ", ".join(legacy_base)
                    conn.execute(text(f"INSERT INTO sensor_readings_migrated ({legacy_cols_sql}) SELECT {legacy_cols_sql} FROM sensor_readings"))
                    conn.execute(text("DROP TABLE sensor_readings"))
                    conn.execute(text("ALTER TABLE sensor_readings_migrated RENAME TO sensor_readings"))
                    conn.execute(text("CREATE INDEX IF NOT EXISTS ix_sensor_readings_id ON sensor_readings (id)"))
                    conn.execute(text("CREATE INDEX IF NOT EXISTS ix_sensor_readings_recorded_at ON sensor_readings (recorded_at)"))
                    existing_cols = {
                        c["name"]: c
                        for c in inspect(conn).get_columns("sensor_readings")
                    }
            elif dialect == "postgresql":
                for col in nullable_targets:
                    if col in existing_cols and not existing_cols[col].get("nullable", True):
                        conn.execute(text(f"ALTER TABLE sensor_readings ALTER COLUMN {col} DROP NOT NULL"))

            # Add any missing extended hardware columns
            for col_name, sqlite_def, pg_def in SENSOR_READING_NEW_COLUMNS:
                if col_name not in existing_cols:
                    col_def = sqlite_def if dialect == "sqlite" else pg_def
                    conn.execute(text(f"ALTER TABLE sensor_readings ADD COLUMN {col_name} {col_def}"))

            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_sensor_readings_data_source ON sensor_readings (data_source)"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_sensor_readings_device_id ON sensor_readings (device_id)"))

        if "alerts" in existing_tables:
            alert_cols = {c["name"] for c in inspector.get_columns("alerts")}
            for col_name, sqlite_def, pg_def in ALERT_NEW_COLUMNS:
                if col_name not in alert_cols:
                    col_def = sqlite_def if dialect == "sqlite" else pg_def
                    conn.execute(text(f"ALTER TABLE alerts ADD COLUMN {col_name} {col_def}"))

        if "hardware_devices" in existing_tables:
            hw_cols = {c["name"] for c in inspector.get_columns("hardware_devices")}
            for col_name, sqlite_def, pg_def in HARDWARE_DEVICE_NEW_COLUMNS:
                if col_name not in hw_cols:
                    col_def = sqlite_def if dialect == "sqlite" else pg_def
                    conn.execute(text(f"ALTER TABLE hardware_devices ADD COLUMN {col_name} {col_def}"))


def get_db() -> Generator[Session, None, None]:
    """Yield one database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
