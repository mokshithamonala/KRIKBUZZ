"""SQLAlchemy 2.x PostgreSQL engine and session management."""

from __future__ import annotations

from collections.abc import Generator
from typing import Optional

from sqlalchemy import Engine, create_engine, text
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    """Declarative base for all ORM models."""


_engine: Optional[Engine] = None
_SessionLocal: Optional[sessionmaker[Session]] = None


def get_engine() -> Optional[Engine]:
    """Lazily create SQLAlchemy engine when DATABASE_URL is configured."""
    global _engine, _SessionLocal
    settings = get_settings()
    if not settings.db_configured:
        return None
    if _engine is None:
        url = settings.database_url.strip()
        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql+psycopg://", 1)
        elif url.startswith("postgresql://"):
            url = url.replace("postgresql://", "postgresql+psycopg://", 1)
        if ("supabase.co" in url or "supabase.com" in url) and "sslmode=" not in url:
            sep = "&" if "?" in url else "?"
            url = f"{url}{sep}sslmode=require"
        _engine = create_engine(
            url,
            pool_pre_ping=True,
            pool_size=5,
            max_overflow=10,
            connect_args={"connect_timeout": 5},
            future=True,
        )
        _SessionLocal = sessionmaker(bind=_engine, autocommit=False, autoflush=False, expire_on_commit=False)
    return _engine


def get_session_factory() -> Optional[sessionmaker[Session]]:
    if _SessionLocal is None:
        get_engine()
    return _SessionLocal


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a transaction-safe database session."""
    from app.core.exceptions import ServiceUnavailableError

    factory = get_session_factory()
    if factory is None:
        raise ServiceUnavailableError(
            "Database is not configured. Set DATABASE_URL and run SQL migrations."
        )
    session = factory()
    try:
        yield session
    except (OperationalError, ProgrammingError) as exc:
        session.rollback()
        raise ServiceUnavailableError(
            "Database is temporarily unreachable or schema migrations have not been applied. "
            "On Render, verify DATABASE_URL uses the Supabase Pooler URI."
        ) from exc
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


def check_db_health() -> tuple[bool, str]:
    """Check database connectivity without exposing credentials."""
    engine = get_engine()
    if engine is None:
        return False, "not_configured"
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True, "connected"
    except Exception:
        return False, "unreachable"
