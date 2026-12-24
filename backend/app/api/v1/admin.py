"""RBAC-protected Administration, Moderation, Anomaly, AI Monitoring, Audit, and Settings endpoints."""

from __future__ import annotations

import uuid
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser, require_role
from app.core.security import Role
from app.database.connection import get_db
from app.schemas.engagement import (
    AnomalyStatusRequest,
    ModerationDecisionRequest,
    SystemSettingRequest,
    UpdateUserRoleRequest,
    UpdateUserStatusRequest,
)
from app.services import admin_service

router = APIRouter(prefix="/admin", tags=["Admin"])


@router.get("/overview")
def dashboard_overview(
    _actor: AuthenticatedUser = Depends(require_role(Role.MODERATOR)),
    db: Session = Depends(get_db),
):
    return admin_service.get_analytics_overview(db)


@router.get("/users")
def list_users(
    limit: int = Query(default=100, ge=1, le=200),
    _actor: AuthenticatedUser = Depends(require_role(Role.ADMIN)),
    db: Session = Depends(get_db),
):
    return admin_service.list_users_admin(db, limit=limit)


@router.patch("/users/{user_id}/roles")
def grant_role(
    user_id: uuid.UUID,
    payload: UpdateUserRoleRequest,
    actor: AuthenticatedUser = Depends(require_role(Role.SUPER_ADMIN)),
    db: Session = Depends(get_db),
):
    return admin_service.update_user_role(db, user_id, payload, actor)


@router.patch("/users/{user_id}/status")
def set_user_status(
    user_id: uuid.UUID,
    payload: UpdateUserStatusRequest,
    actor: AuthenticatedUser = Depends(require_role(Role.ADMIN)),
    db: Session = Depends(get_db),
):
    return admin_service.update_user_status(db, user_id, payload, actor)


@router.get("/moderation/reports")
def list_reports(
    status: Optional[str] = Query(default=None),
    _actor: AuthenticatedUser = Depends(require_role(Role.MODERATOR)),
    db: Session = Depends(get_db),
):
    return admin_service.list_moderation_reports(db, status=status)


@router.patch("/moderation/reports/{report_id}")
def decide_report(
    report_id: uuid.UUID,
    payload: ModerationDecisionRequest,
    actor: AuthenticatedUser = Depends(require_role(Role.MODERATOR)),
    db: Session = Depends(get_db),
):
    return admin_service.decide_moderation(db, report_id, payload, actor)


@router.get("/anomalies")
def list_anomalies(
    _actor: AuthenticatedUser = Depends(require_role(Role.ADMIN)),
    db: Session = Depends(get_db),
):
    return admin_service.list_anomalies(db)


@router.patch("/anomalies/{anomaly_id}")
def update_anomaly(
    anomaly_id: uuid.UUID,
    payload: AnomalyStatusRequest,
    actor: AuthenticatedUser = Depends(require_role(Role.ADMIN)),
    db: Session = Depends(get_db),
):
    return admin_service.update_anomaly_status(db, anomaly_id, payload, actor)


@router.get("/ai-logs")
def list_ai_logs(
    limit: int = Query(default=100, ge=1, le=200),
    _actor: AuthenticatedUser = Depends(require_role(Role.ADMIN)),
    db: Session = Depends(get_db),
):
    return admin_service.list_ai_logs(db, limit=limit)


@router.get("/audit-logs")
def list_audit_logs(
    limit: int = Query(default=100, ge=1, le=300),
    _actor: AuthenticatedUser = Depends(require_role(Role.ADMIN)),
    db: Session = Depends(get_db),
):
    return admin_service.list_audit_logs(db, limit=limit)


@router.get("/settings")
def get_settings(
    _actor: AuthenticatedUser = Depends(require_role(Role.ADMIN)),
    db: Session = Depends(get_db),
):
    return admin_service.list_settings(db)


@router.put("/settings/{key}")
def put_setting(
    key: str,
    payload: SystemSettingRequest,
    actor: AuthenticatedUser = Depends(require_role(Role.SUPER_ADMIN)),
    db: Session = Depends(get_db),
):
    return admin_service.upsert_setting(db, key, payload, actor)
