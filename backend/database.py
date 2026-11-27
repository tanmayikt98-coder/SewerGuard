"""Database setup for SewerGuard supporting SQLite and PostgreSQL."""

import os
from collections.abc import Generator
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine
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


def get_db() -> Generator[Session, None, None]:
    """Yield one database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
