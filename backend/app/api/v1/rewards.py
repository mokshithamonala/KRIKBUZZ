"""Rewards catalog, redemptions, and points ledger endpoints."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser, get_current_user, require_role
from app.core.security import Role
from app.database.connection import get_db
from app.schemas.engagement import CreateRewardRequest, RedeemRewardRequest, VerifyRewardRequest
from app.services import reward_service

router = APIRouter(prefix="/rewards", tags=["Rewards"])


@router.get("")
def list_rewards(db: Session = Depends(get_db)):
    return reward_service.list_rewards(db)


@router.post("", status_code=201)
def create_reward(
    payload: CreateRewardRequest,
    actor: AuthenticatedUser = Depends(require_role(Role.ADMIN)),
    db: Session = Depends(get_db),
):
    return reward_service.create_reward(db, payload, actor)


@router.post("/redeem", status_code=201)
def redeem_reward(
    payload: RedeemRewardRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return reward_service.redeem_reward(db, payload, user)


@router.get("/transactions/me")
def my_transactions(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return reward_service.list_user_transactions(db, user.id)


@router.patch("/transactions/{tx_id}/verify")
def verify_redemption(
    tx_id: uuid.UUID,
    payload: VerifyRewardRequest,
    actor: AuthenticatedUser = Depends(require_role(Role.ADMIN)),
    db: Session = Depends(get_db),
):
    return reward_service.verify_redemption(db, tx_id, payload, actor)
