"""Administration, analytics, moderation, anomaly, camera feed, and audit services."""

from __future__ import annotations

import uuid
from typing import Any, Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser
from app.core.exceptions import NotFoundError
from app.database.models import (
    AdminAuditLog,
    AIUsageLog,
    AnomalyEvent,
    CameraFeed,
    CommunityPost,
    Match,
    ModerationReport,
    PointsTransaction,
    Poll,
    Prediction,
    Profile,
    QuizAttempt,
    SystemSetting,
    UserRole,
)
from app.schemas.engagement import (
    AnomalyStatusRequest,
    CameraFeedRequest,
    ModerationDecisionRequest,
    SystemSettingRequest,
    UpdateUserRoleRequest,
    UpdateUserStatusRequest,
)
from app.services.audit_service import record_audit_log


def get_analytics_overview(db: Session) -> dict[str, Any]:
    return {
        "total_users": int(db.scalar(select(func.count(Profile.id))) or 0),
        "live_matches": int(db.scalar(select(func.count(Match.id)).where(Match.status == "LIVE")) or 0),
        "total_matches": int(db.scalar(select(func.count(Match.id))) or 0),
        "total_predictions": int(db.scalar(select(func.count(Prediction.id))) or 0),
        "open_polls": int(db.scalar(select(func.count(Poll.id)).where(Poll.status == "open")) or 0),
        "quiz_attempts": int(db.scalar(select(func.count(QuizAttempt.id))) or 0),
        "ai_requests": int(db.scalar(select(func.count(AIUsageLog.id))) or 0),
        "pending_moderation": int(db.scalar(select(func.count(ModerationReport.id)).where(ModerationReport.status == "pending")) or 0),
        "open_anomalies": int(db.scalar(select(func.count(AnomalyEvent.id)).where(AnomalyEvent.status == "open")) or 0),
        "pending_redemptions": int(
            db.scalar(
                select(func.count(PointsTransaction.id)).where(
                    PointsTransaction.tx_type == "redeem",
                    PointsTransaction.verification_status == "pending",
                )
            )
            or 0
        ),
    }


def list_users_admin(db: Session, limit: int = 100) -> list[dict[str, Any]]:
    users = db.scalars(select(Profile).order_by(Profile.created_at.desc()).limit(min(200, max(1, limit)))).all()
    results = []
    for u in users:
        roles = list(db.scalars(select(UserRole.role).where(UserRole.user_id == u.id)).all()) or ["USER"]
        results.append(
            {
                "id": str(u.id),
                "username": u.username,
                "display_name": u.display_name,
                "email": u.email,
                "status": u.status,
                "roles": roles,
                "points_balance": u.points_balance,
                "level": u.level,
                "created_at": u.created_at.isoformat() if u.created_at else None,
            }
        )
    return results


def update_user_role(
    db: Session, user_id: uuid.UUID, payload: UpdateUserRoleRequest, actor: AuthenticatedUser
) -> dict[str, Any]:
    profile = db.get(Profile, user_id)
    if profile is None:
        raise NotFoundError("User not found")
    existing = db.scalar(select(UserRole).where(UserRole.user_id == user_id, UserRole.role == payload.role))
    if existing is None:
        db.add(UserRole(user_id=user_id, role=payload.role, granted_by=actor.id))
    record_audit_log(
        db,
        actor_id=actor.id,
        actor_label=actor.display_name,
        action="user.role.grant",
        resource=f"user:{user_id}",
        new_state={"role": payload.role},
    )
    db.commit()
    roles = list(db.scalars(select(UserRole.role).where(UserRole.user_id == user_id)).all())
    return {"user_id": str(user_id), "roles": roles}


def update_user_status(
    db: Session, user_id: uuid.UUID, payload: UpdateUserStatusRequest, actor: AuthenticatedUser
) -> dict[str, Any]:
    profile = db.get(Profile, user_id)
    if profile is None:
        raise NotFoundError("User not found")
    prev = profile.status
    profile.status = payload.status
    record_audit_log(
        db,
        actor_id=actor.id,
        actor_label=actor.display_name,
        action="user.status",
        resource=f"user:{user_id}",
        previous_state={"status": prev},
        new_state={"status": payload.status},
    )
    db.commit()
    return {"user_id": str(user_id), "status": profile.status}


def list_moderation_reports(db: Session, status: Optional[str] = None) -> list[dict[str, Any]]:
    stmt = select(ModerationReport).order_by(ModerationReport.created_at.desc())
    if status:
        stmt = stmt.where(ModerationReport.status == status)
    reports = db.scalars(stmt.limit(100)).all()
    results = []
    for r in reports:
        post = db.get(CommunityPost, r.post_id)
        results.append(
            {
                "id": str(r.id),
                "post_id": str(r.post_id),
                "post_body": post.body if post else "[deleted]",
                "reason": r.reason,
                "status": r.status,
                "resolution_note": r.resolution_note,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
        )
    return results


def decide_moderation(
    db: Session, report_id: uuid.UUID, payload: ModerationDecisionRequest, actor: AuthenticatedUser
) -> dict[str, Any]:
    report = db.get(ModerationReport, report_id)
    if report is None:
        raise NotFoundError("Moderation report not found")
    report.status = payload.status
    report.reviewed_by = actor.id
    report.resolution_note = payload.note
    if payload.status == "removed":
        post = db.get(CommunityPost, report.post_id)
        if post is not None:
            post.is_removed = True
    record_audit_log(
        db,
        actor_id=actor.id,
        actor_label=actor.display_name,
        action="moderation.decide",
        resource=f"report:{report.id}",
        new_state={"status": payload.status},
        note=payload.note,
    )
    db.commit()
    return {"id": str(report.id), "status": report.status}


def list_anomalies(db: Session) -> list[dict[str, Any]]:
    rows = db.scalars(select(AnomalyEvent).order_by(AnomalyEvent.detected_at.desc()).limit(100)).all()
    return [
        {
            "id": str(a.id),
            "severity": a.severity,
            "event_type": a.event_type,
            "title": a.title,
            "detail": a.detail,
            "rule_code": a.rule_code,
            "status": a.status,
            "detected_at": a.detected_at.isoformat() if a.detected_at else None,
        }
        for a in rows
    ]


def update_anomaly_status(
    db: Session, anomaly_id: uuid.UUID, payload: AnomalyStatusRequest, actor: AuthenticatedUser
) -> dict[str, Any]:
    ev = db.get(AnomalyEvent, anomaly_id)
    if ev is None:
        raise NotFoundError("Anomaly event not found")
    ev.status = payload.status
    if payload.status == "resolved":
        ev.resolved_by = actor.id
    record_audit_log(
        db,
        actor_id=actor.id,
        actor_label=actor.display_name,
        action="anomaly.update",
        resource=f"anomaly:{ev.id}",
        new_state={"status": payload.status},
    )
    db.commit()
    return {"id": str(ev.id), "status": ev.status}


def list_audit_logs(db: Session, limit: int = 100) -> list[dict[str, Any]]:
    rows = db.scalars(select(AdminAuditLog).order_by(AdminAuditLog.created_at.desc()).limit(min(300, max(1, limit)))).all()
    return [
        {
            "id": str(a.id),
            "actor_label": a.actor_label,
            "action": a.action,
            "resource": a.resource,
            "result": a.result,
            "previous_state": a.previous_state,
            "new_state": a.new_state,
            "note": a.note,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        }
        for a in rows
    ]


def list_ai_logs(db: Session, limit: int = 100) -> list[dict[str, Any]]:
    rows = db.scalars(select(AIUsageLog).order_by(AIUsageLog.created_at.desc()).limit(min(200, max(1, limit)))).all()
    return [
        {
            "id": str(a.id),
            "question": a.question,
            "provider": a.provider,
            "model": a.model,
            "status": a.status,
            "grounded": a.grounded,
            "latency_ms": a.latency_ms,
            "tokens_used": a.tokens_used,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        }
        for a in rows
    ]


def list_settings(db: Session) -> dict[str, Any]:
    rows = db.scalars(select(SystemSetting)).all()
    return {s.key: s.value for s in rows}


def upsert_setting(db: Session, key: str, payload: SystemSettingRequest, actor: AuthenticatedUser) -> dict[str, Any]:
    s = db.get(SystemSetting, key)
    if s is None:
        s = SystemSetting(key=key, value=payload.value, updated_by=actor.id)
        db.add(s)
    else:
        s.value = payload.value
        s.updated_by = actor.id
    record_audit_log(db, actor_id=actor.id, actor_label=actor.display_name, action="settings.upsert", resource=f"setting:{key}")
    db.commit()
    return {"key": key, "value": s.value}


def list_camera_feeds(db: Session, match_id: Optional[uuid.UUID] = None) -> list[dict[str, Any]]:
    stmt = select(CameraFeed).order_by(CameraFeed.name.asc())
    if match_id is not None:
        stmt = stmt.where(CameraFeed.match_id == match_id)
    rows = db.scalars(stmt).all()
    return [
        {
            "id": str(c.id),
            "match_id": str(c.match_id) if c.match_id else None,
            "name": c.name,
            "short_label": c.short_label,
            "description": c.description,
            "protocol": c.protocol,
            "stream_url": c.stream_url,
            "preview_image_url": c.preview_image_url,
            "status": c.status,
            "is_active": c.is_active,
        }
        for c in rows
    ]


def create_camera_feed(db: Session, payload: CameraFeedRequest, actor: AuthenticatedUser) -> dict[str, Any]:
    feed = CameraFeed(
        match_id=uuid.UUID(payload.match_id) if payload.match_id else None,
        name=payload.name.strip(),
        short_label=payload.short_label.strip(),
        description=payload.description.strip(),
        protocol=payload.protocol,
        stream_url=payload.stream_url,
        preview_image_url=payload.preview_image_url,
        status="configured" if payload.stream_url else "provider-required",
        is_active=payload.is_active,
    )
    db.add(feed)
    db.flush()
    record_audit_log(db, actor_id=actor.id, actor_label=actor.display_name, action="multicam.create", resource=f"camera:{feed.id}")
    db.commit()
    return {"id": str(feed.id), "name": feed.name, "status": feed.status}
