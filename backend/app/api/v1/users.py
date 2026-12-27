"""User profile and preference endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser, get_current_user
from app.core.exceptions import ConflictError, NotFoundError
from app.database.connection import get_db
from app.database.models import Profile, UserPreference
from app.schemas.auth import AuthUserResponse
from app.schemas.common import PreferencesUpdateRequest, ProfileUpdateRequest
from app.services.auth_service import get_profile_response

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/me", response_model=AuthUserResponse)
def read_me(user: AuthenticatedUser = Depends(get_current_user), db: Session = Depends(get_db)):
    return get_profile_response(db, user.id)


@router.patch("/me", response_model=AuthUserResponse)
def update_me(
    payload: ProfileUpdateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = db.get(Profile, user.id)
    if profile is None:
        raise NotFoundError("Profile not found")
    if payload.username is not None and payload.username.lower() != profile.username:
        taken = db.scalar(select(Profile.id).where(Profile.username == payload.username.lower()))
        if taken is not None:
            raise ConflictError("Username is already taken")
        profile.username = payload.username.lower()
    if payload.display_name is not None:
        profile.display_name = payload.display_name.strip()
    if payload.bio is not None:
        profile.bio = payload.bio.strip()
    if payload.favourite_teams is not None:
        profile.favourite_teams = payload.favourite_teams[:12]
    if payload.favourite_players is not None:
        profile.favourite_players = payload.favourite_players[:20]
    db.commit()
    return get_profile_response(db, user.id)


@router.get("/me/preferences")
def get_preferences(user: AuthenticatedUser = Depends(get_current_user), db: Session = Depends(get_db)):
    pref = db.get(UserPreference, user.id)
    if pref is None:
        pref = UserPreference(user_id=user.id)
        db.add(pref)
        db.commit()
        db.refresh(pref)
    return {
        "spoiler_enabled": pref.spoiler_enabled,
        "hide_live_scores": pref.hide_live_scores,
        "hide_wickets": pref.hide_wickets,
        "hide_results": pref.hide_results,
        "hide_boundaries": pref.hide_boundaries,
        "hide_summaries": pref.hide_summaries,
        "spoiler_delay_minutes": pref.spoiler_delay_minutes,
        "commentary_style": pref.commentary_style,
        "commentary_language": pref.commentary_language,
        "explanation_level": pref.explanation_level,
        "connectivity_mode": pref.connectivity_mode,
        "timeline_delay_seconds": pref.timeline_delay_seconds,
        "quiet_mode": pref.quiet_mode,
    }


@router.patch("/me/preferences")
def update_preferences(
    payload: PreferencesUpdateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = db.get(UserPreference, user.id)
    if pref is None:
        pref = UserPreference(user_id=user.id)
        db.add(pref)
    for k, v in payload.model_dump(exclude_none=True).items():
        setattr(pref, k, v)
    db.commit()
    return get_preferences(user=user, db=db)


@router.get("/me/dashboard")
def get_my_dashboard(user: AuthenticatedUser = Depends(get_current_user), db: Session = Depends(get_db)):
    from sqlalchemy import func
    from app.database.models import Notification, PointsTransaction, Prediction, QuizAttempt, UserAchievement

    profile = db.get(Profile, user.id)
    if profile is None:
        raise NotFoundError("Profile not found")

    preds = db.scalars(
        select(Prediction).where(Prediction.user_id == user.id).order_by(Prediction.submitted_at.desc()).limit(50)
    ).all()
    total_preds = len(preds)
    settled_preds = [p for p in preds if p.settled_at is not None]
    correct_preds = sum(1 for p in settled_preds if p.status == "CORRECT")
    pred_points = sum(int(p.points_awarded or 0) for p in preds)
    accuracy = round((correct_preds / len(settled_preds)) * 100.0, 1) if settled_preds else None

    quizzes = db.scalars(
        select(QuizAttempt).where(QuizAttempt.user_id == user.id).order_by(QuizAttempt.completed_at.desc()).limit(50)
    ).all()
    quiz_xp = sum(int(q.score or 0) for q in quizzes)
    quiz_correct = sum(int(q.correct_count or 0) for q in quizzes)

    txs = db.scalars(
        select(PointsTransaction).where(PointsTransaction.user_id == user.id).order_by(PointsTransaction.created_at.desc()).limit(50)
    ).all()
    redeemed_txs = [t for t in txs if t.tx_type == "redeem" and t.verification_status != "rejected"]
    goodies_count = len(redeemed_txs)

    unlocked_achievements = int(
        db.scalar(
            select(func.count(UserAchievement.achievement_id)).where(
                UserAchievement.user_id == user.id,
                UserAchievement.unlocked_at.is_not(None),
            )
        )
        or 0
    )

    notifs = db.scalars(
        select(Notification).where(Notification.user_id == user.id).order_by(Notification.created_at.desc()).limit(20)
    ).all()
    unread_notifs = sum(1 for n in notifs if not n.is_read)

    has_score_activity = (profile.total_earned or 0) > 0 or (profile.points_balance or 0) > 0
    rank: int | None = None
    if has_score_activity:
        higher_count = int(
            db.scalar(
                select(func.count(Profile.id)).where(
                    Profile.status == "active",
                    Profile.points_balance > profile.points_balance,
                )
            )
            or 0
        )
        rank = higher_count + 1

    profile_payload = get_profile_response(db, user.id).model_dump()
    return {
        "user": profile_payload,
        "xp_points": profile.points_balance,
        "leaderboard_rank": rank,
        "profile": profile_payload,
        "created_at": profile.created_at.isoformat() if profile.created_at else None,
        "stats": {
            "total_predictions": total_preds,
            "correct_predictions": correct_preds,
            "prediction_accuracy": accuracy,
            "prediction_points": pred_points,
            "quiz_attempts": len(quizzes),
            "quiz_attempts_count": len(quizzes),
            "correct_quiz_answers": quiz_correct,
            "quiz_xp": quiz_xp,
            "total_xp": profile.points_balance,
            "total_earned": profile.total_earned,
            "total_redeemed": profile.total_redeemed,
            "goodies_collected": goodies_count,
            "rewards_unlocked": goodies_count,
            "achievements_unlocked": unlocked_achievements,
            "unread_notifications": unread_notifs,
            "leaderboard_rank": rank,
        },
        "predictions": [
            {
                "id": str(p.id),
                "match_id": str(p.match_id),
                "over_number": p.over_number,
                "bucket": p.predicted_bucket,
                "predicted_bucket": p.predicted_bucket,
                "status": p.status,
                "actual_runs": p.actual_runs,
                "actual_bucket": p.actual_bucket,
                "points_awarded": p.points_awarded,
                "submitted_at": p.submitted_at.isoformat() if p.submitted_at else None,
            }
            for p in preds
        ],
        "quiz_attempts": [
            {
                "id": str(q.id),
                "quiz_id": str(q.quiz_id),
                "score": q.score,
                "correct_count": q.correct_count,
                "total_questions": q.total_questions,
                "completed_at": q.completed_at.isoformat() if q.completed_at else None,
            }
            for q in quizzes
        ],
        "transactions": [
            {
                "id": str(t.id),
                "reward_id": str(t.reward_id) if t.reward_id else None,
                "tx_type": t.tx_type,
                "points": t.points,
                "reason": t.reason,
                "verification_status": t.verification_status,
                "created_at": t.created_at.isoformat() if t.created_at else None,
            }
            for t in txs
        ],
        "notifications": [
            {
                "id": str(n.id),
                "category": n.category,
                "title": n.title,
                "body": n.body,
                "read": n.is_read,
                "created_at": n.created_at.isoformat() if n.created_at else None,
            }
            for n in notifs
        ],
    }
