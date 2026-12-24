"""Append-only admin audit logging helper."""

from __future__ import annotations

import uuid
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.database.models import AdminAuditLog


def record_audit_log(
    db: Session,
    *,
    actor_id: Optional[uuid.UUID],
    actor_label: str,
    action: str,
    resource: str,
    result: str = "success",
    previous_state: Optional[dict[str, Any]] = None,
    new_state: Optional[dict[str, Any]] = None,
    note: Optional[str] = None,
) -> AdminAuditLog:
    entry = AdminAuditLog(
        actor_id=actor_id,
        actor_label=actor_label,
        action=action,
        resource=resource,
        previous_state=previous_state,
        new_state=new_state,
        result=result,
        note=note,
    )
    db.add(entry)
    return entry
