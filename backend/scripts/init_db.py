"""Initialize PostgreSQL tables from SQLAlchemy metadata or print SQL migration instructions.

Usage:
    python scripts/init_db.py
"""

from __future__ import annotations

import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.core.config import get_settings  # noqa: E402
from app.database.connection import Base, get_engine  # noqa: E402
import app.database.models  # noqa: E402, F401


def main() -> int:
    settings = get_settings()
    migrations_dir = ROOT / "app" / "database" / "migrations"
    print("SQL Migrations available in:", migrations_dir)
    for sql_file in sorted(migrations_dir.glob("*.sql")):
        print("  -", sql_file.name)

    if not settings.db_configured:
        print("\nDATABASE_URL is not configured.")
        print("For Supabase PostgreSQL, run 001_initial_schema.sql and 002_rls_policies.sql")
        print("in the Supabase SQL Editor (and optionally 003_seed_demo.sql for dev fixtures).")
        return 0

    engine = get_engine()
    Base.metadata.create_all(bind=engine)
    print("\nTables synchronized successfully via SQLAlchemy metadata.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
