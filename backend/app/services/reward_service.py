"""Rewards catalog, atomic redemption ledger, leaderboard, and notifications service."""

from __future__ import annotations

import uuid
from typing import Any, Optional

from sqlalchemy import desc, or_, select
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser
from app.core.exceptions import ConflictError, NotFoundError
from app.database.models import (
    Notification,
    NotificationPreference,
    PointsTransaction,
    Profile,
    RewardCatalog,
)
from app.schemas.engagement import CreateRewardRequest, RedeemRewardRequest, VerifyRewardRequest
from app.services.audit_service import record_audit_log


def list_rewards(db: Session) -> list[dict[str, Any]]:
    rows = db.scalars(select(RewardCatalog).where(RewardCatalog.is_active.is_(True)).order_by(RewardCatalog.points_cost.asc())).all()
    return [
        {
            "id": str(r.id),
            "name": r.name,
            "description": r.description,
            "category": r.category,
            "points_cost": r.points_cost,
            "stock": r.stock,
            "rarity": r.rarity,
            "image_url": r.image_url,
        }
        for r in rows
    ]


def create_reward(db: Session, payload: CreateRewardRequest, actor: AuthenticatedUser) -> dict[str, Any]:
    reward = RewardCatalog(
        name=payload.name.strip(),
        description=payload.description.strip(),
        category=payload.category.strip(),
        points_cost=payload.points_cost,
        stock=payload.stock,
        rarity=payload.rarity,
        image_url=payload.image_url,
    )
    db.add(reward)
    db.flush()
    record_audit_log(db, actor_id=actor.id, actor_label=actor.display_name, action="reward.create", resource=f"reward:{reward.id}")
    db.commit()
    return {"id": str(reward.id), "name": reward.name, "points_cost": reward.points_cost, "stock": reward.stock}


def redeem_reward(db: Session, payload: RedeemRewardRequest, user: AuthenticatedUser) -> dict[str, Any]:
    if payload.idempotency_key:
        dup = db.scalar(select(PointsTransaction).where(PointsTransaction.idempotency_key == payload.idempotency_key))
        if dup is not None:
            return {"duplicate": True, "transaction_id": str(dup.id), "verification_status": dup.verification_status}

    reward_id = uuid.UUID(payload.reward_id)
    reward = db.get(RewardCatalog, reward_id)
    if reward is None or not reward.is_active:
        raise NotFoundError("Reward not found")
    if reward.stock <= 0:
        raise ConflictError("Reward is out of stock")

    profile = db.get(Profile, user.id)
    if profile is None or profile.points_balance < reward.points_cost:
        raise ConflictError("Insufficient points balance")

    existing_active = db.scalar(
        select(PointsTransaction.id).where(
            PointsTransaction.user_id == user.id,
            PointsTransaction.reward_id == reward_id,
            PointsTransaction.tx_type == "redeem",
            PointsTransaction.verification_status != "rejected",
        )
    )
    if existing_active is not None:
        raise ConflictError("You already have an active redemption for this reward")

    profile.points_balance -= reward.points_cost
    profile.total_redeemed += reward.points_cost
    reward.stock -= 1
    tx = PointsTransaction(
        user_id=user.id,
        reward_id=reward_id,
        tx_type="redeem",
        points=reward.points_cost,
        reason=f"Redeemed {reward.name}",
        verification_status="pending",
        idempotency_key=payload.idempotency_key,
    )
    db.add(tx)
    db.commit()
    db.refresh(tx)
    return {
        "duplicate": False,
        "transaction_id": str(tx.id),
        "reward_name": reward.name,
        "points_spent": reward.points_cost,
        "remaining_balance": profile.points_balance,
        "verification_status": tx.verification_status,
    }


def list_user_transactions(db: Session, user_id: uuid.UUID) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(PointsTransaction)
        .where(PointsTransaction.user_id == user_id)
        .order_by(PointsTransaction.created_at.desc())
        .limit(100)
    ).all()
    return [
        {
            "id": str(t.id),
            "tx_type": t.tx_type,
            "points": t.points,
            "reason": t.reason,
            "verification_status": t.verification_status,
            "created_at": t.created_at.isoformat() if t.created_at else None,
        }
        for t in rows
    ]


def verify_redemption(
    db: Session, tx_id: uuid.UUID, payload: VerifyRewardRequest, actor: AuthenticatedUser
) -> dict[str, Any]:
    tx = db.get(PointsTransaction, tx_id)
    if tx is None or tx.tx_type != "redeem":
        raise NotFoundError("Redemption transaction not found")
    if tx.verification_status == payload.status:
        return {"transaction_id": str(tx.id), "verification_status": tx.verification_status}
    tx.verification_status = payload.status
    tx.admin_notes = payload.notes
    if payload.status == "rejected":
        profile = db.get(Profile, tx.user_id)
        if profile is not None:
            profile.points_balance += tx.points
            profile.total_redeemed = max(0, profile.total_redeemed - tx.points)
        if tx.reward_id is not None:
            reward = db.get(RewardCatalog, tx.reward_id)
            if reward is not None:
                reward.stock += 1
    record_audit_log(
        db,
        actor_id=actor.id,
        actor_label=actor.display_name,
        action="reward.verify",
        resource=f"tx:{tx.id}",
        new_state={"status": payload.status},
    )
    db.commit()
    return {"transaction_id": str(tx.id), "verification_status": tx.verification_status}


def get_leaderboard(db: Session, limit: int = 50) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(Profile)
        .where(Profile.status == "active", or_(Profile.total_earned > 0, Profile.points_balance > 0))
        .order_by(desc(Profile.points_balance), desc(Profile.total_earned), desc(Profile.prediction_accuracy))
        .limit(min(100, max(1, limit)))
    ).all()
    return [
        {
            "rank": idx + 1,
            "user_id": str(p.id),
            "username": p.username,
            "display_name": p.display_name,
            "avatar_initials": p.avatar_initials,
            "points": p.points_balance,
            "accuracy": float(p.prediction_accuracy),
            "streak": p.winning_streak,
            "level": p.level,
        }
        for idx, p in enumerate(rows)
    ]


def list_notifications(db: Session, user_id: uuid.UUID) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(Notification)
        .where(or_(Notification.user_id == user_id, Notification.user_id.is_(None)))
        .order_by(Notification.created_at.desc())
        .limit(50)
    ).all()
    return [
        {
            "id": str(n.id),
            "category": n.category,
            "title": n.title,
            "body": n.body,
            "spoiler_body": n.spoiler_body,
            "is_read": n.is_read,
            "created_at": n.created_at.isoformat() if n.created_at else None,
        }
        for n in rows
    ]


def mark_notification_read(db: Session, notif_id: uuid.UUID, user_id: uuid.UUID) -> None:
    notif = db.get(Notification, notif_id)
    if notif is None:
        raise NotFoundError("Notification not found")
    if notif.user_id is not None and notif.user_id != user_id:
        raise NotFoundError("Notification not found")
    notif.is_read = True
    db.commit()


def update_notification_pref(db: Session, user_id: uuid.UUID, category: str, enabled: bool) -> dict[str, Any]:
    pref = db.get(NotificationPreference, (user_id, category))
    if pref is None:
        pref = NotificationPreference(user_id=user_id, category=category, enabled=enabled)
        db.add(pref)
    else:
        pref.enabled = enabled
    db.commit()
    return {"category": category, "enabled": enabled}
