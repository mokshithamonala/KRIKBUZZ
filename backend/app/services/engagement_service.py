"""Engagement services: polls, quizzes, and community posts/reactions/reports."""

from __future__ import annotations

import uuid
from typing import Any, Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.dependencies import AuthenticatedUser
from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError
from app.database.models import (
    CommunityPost,
    ModerationReport,
    PointsTransaction,
    Poll,
    PollOption,
    PollVote,
    PostReaction,
    Profile,
    Quiz,
    QuizAttempt,
    QuizQuestion,
)
from app.realtime.connection_manager import connection_manager
from app.realtime.match_events import poll_updated_event
from app.schemas.engagement import (
    CreateCommunityPostRequest,
    CreatePollRequest,
    CreateQuizRequest,
    ReactionRequest,
    ReportPostRequest,
    SubmitQuizAttemptRequest,
)
from app.services.audit_service import record_audit_log


# --- POLLS ---
def list_polls(db: Session, match_id: Optional[uuid.UUID] = None, user_id: Optional[uuid.UUID] = None) -> list[dict[str, Any]]:
    stmt = select(Poll).order_by(Poll.created_at.desc())
    if match_id is not None:
        stmt = stmt.where(Poll.match_id == match_id)
    polls = db.scalars(stmt.limit(50)).all()
    results = []
    for poll in polls:
        options = db.scalars(select(PollOption).where(PollOption.poll_id == poll.id)).all()
        user_vote = None
        if user_id is not None:
            v = db.scalar(select(PollVote.option_id).where(PollVote.poll_id == poll.id, PollVote.user_id == user_id))
            user_vote = str(v) if v else None
        results.append(
            {
                "id": str(poll.id),
                "match_id": str(poll.match_id) if poll.match_id else None,
                "question": poll.question,
                "status": poll.status,
                "user_vote_option_id": user_vote,
                "options": [{"id": str(o.id), "label": o.label, "vote_count": o.vote_count} for o in options],
            }
        )
    return results


def create_poll(db: Session, payload: CreatePollRequest, actor: AuthenticatedUser) -> dict[str, Any]:
    poll = Poll(
        match_id=uuid.UUID(payload.match_id) if payload.match_id else None,
        question=payload.question.strip(),
        created_by=actor.id,
    )
    db.add(poll)
    db.flush()
    opts = []
    for label in payload.options:
        opt = PollOption(poll_id=poll.id, label=label.strip())
        db.add(opt)
        opts.append(opt)
    record_audit_log(db, actor_id=actor.id, actor_label=actor.display_name, action="poll.create", resource=f"poll:{poll.id}")
    db.commit()
    return {
        "id": str(poll.id),
        "question": poll.question,
        "status": poll.status,
        "options": [{"id": str(o.id), "label": o.label, "vote_count": o.vote_count} for o in opts],
    }


async def vote_poll(db: Session, poll_id: uuid.UUID, option_id: uuid.UUID, user: AuthenticatedUser) -> dict[str, Any]:
    poll = db.get(Poll, poll_id)
    if poll is None or poll.status != "open":
        raise ConflictError("Poll is closed or does not exist")
    option = db.get(PollOption, option_id)
    if option is None or option.poll_id != poll_id:
        raise NotFoundError("Poll option not found")

    dup = db.scalar(select(PollVote.id).where(PollVote.poll_id == poll_id, PollVote.user_id == user.id))
    if dup is not None:
        raise ConflictError("You have already voted in this poll")

    db.add(PollVote(poll_id=poll_id, option_id=option_id, user_id=user.id))
    option.vote_count += 1
    db.commit()

    options = db.scalars(select(PollOption).where(PollOption.poll_id == poll_id)).all()
    opts_data = [{"id": str(o.id), "label": o.label, "vote_count": o.vote_count} for o in options]
    if poll.match_id is not None:
        await connection_manager.broadcast_match(str(poll.match_id), poll_updated_event(str(poll.match_id), str(poll_id), opts_data))
    return {"poll_id": str(poll_id), "voted_option_id": str(option_id), "options": opts_data}


# --- QUIZZES ---
def list_quizzes(db: Session) -> list[dict[str, Any]]:
    rows = db.scalars(select(Quiz).order_by(Quiz.created_at.desc()).limit(50)).all()
    return [
        {
            "id": str(q.id),
            "match_id": str(q.match_id) if q.match_id else None,
            "title": q.title,
            "category": q.category,
            "status": q.status,
            "question_count": int(db.scalar(select(func.count(QuizQuestion.id)).where(QuizQuestion.quiz_id == q.id)) or 0),
        }
        for q in rows
    ]


def get_quiz_detail(db: Session, quiz_id: uuid.UUID) -> dict[str, Any]:
    quiz = db.get(Quiz, quiz_id)
    if quiz is None:
        raise NotFoundError("Quiz not found")
    questions = db.scalars(
        select(QuizQuestion).where(QuizQuestion.quiz_id == quiz_id).order_by(QuizQuestion.sort_order.asc())
    ).all()
    # Never leak `correct_index` before user submits attempt!
    return {
        "id": str(quiz.id),
        "title": quiz.title,
        "category": quiz.category,
        "status": quiz.status,
        "questions": [
            {
                "id": str(qq.id),
                "prompt": qq.prompt,
                "options": list(qq.options or []),
                "time_limit_sec": qq.time_limit_sec,
                "points": qq.points,
            }
            for qq in questions
        ],
    }


def create_quiz(db: Session, payload: CreateQuizRequest, actor: AuthenticatedUser) -> dict[str, Any]:
    quiz = Quiz(
        title=payload.title.strip(),
        category=payload.category,
        match_id=uuid.UUID(payload.match_id) if payload.match_id else None,
        status="live",
        created_by=actor.id,
    )
    db.add(quiz)
    db.flush()
    for idx, q in enumerate(payload.questions):
        db.add(
            QuizQuestion(
                quiz_id=quiz.id,
                prompt=q.prompt.strip(),
                options=q.options,
                correct_index=min(q.correct_index, len(q.options) - 1),
                time_limit_sec=q.time_limit_sec,
                points=q.points,
                explanation=q.explanation,
                sort_order=idx,
            )
        )
    record_audit_log(db, actor_id=actor.id, actor_label=actor.display_name, action="quiz.create", resource=f"quiz:{quiz.id}")
    db.commit()
    return {"id": str(quiz.id), "title": quiz.title, "status": quiz.status}


def submit_quiz_attempt(db: Session, quiz_id: uuid.UUID, payload: SubmitQuizAttemptRequest, user: AuthenticatedUser) -> dict[str, Any]:
    quiz = db.get(Quiz, quiz_id)
    if quiz is None:
        raise NotFoundError("Quiz not found")
    dup = db.scalar(select(QuizAttempt.id).where(QuizAttempt.quiz_id == quiz_id, QuizAttempt.user_id == user.id))
    if dup is not None:
        raise ConflictError("You already completed this quiz")

    questions = db.scalars(
        select(QuizQuestion).where(QuizQuestion.quiz_id == quiz_id).order_by(QuizQuestion.sort_order.asc())
    ).all()
    correct_count = 0
    score = 0
    explanations = []
    for idx, qq in enumerate(questions):
        picked = payload.answers[idx] if idx < len(payload.answers) else -1
        is_right = picked == qq.correct_index
        if is_right:
            correct_count += 1
            score += qq.points
        explanations.append({"question_id": str(qq.id), "correct_index": qq.correct_index, "is_correct": is_right, "explanation": qq.explanation})

    attempt = QuizAttempt(
        quiz_id=quiz_id,
        user_id=user.id,
        score=score,
        correct_count=correct_count,
        total_questions=len(questions),
    )
    db.add(attempt)
    if score > 0:
        profile = db.get(Profile, user.id)
        if profile is not None:
            profile.points_balance += score
            profile.total_earned += score
            profile.quizzes_completed += 1
        db.add(
            PointsTransaction(
                user_id=user.id,
                tx_type="earn",
                points=score,
                reason=f"Quiz completed: {quiz.title}",
                verification_status="verified",
                idempotency_key=f"quiz:{quiz_id}:user:{user.id}",
            )
        )
    db.commit()
    return {
        "quiz_id": str(quiz_id),
        "score": score,
        "correct_count": correct_count,
        "total_questions": len(questions),
        "review": explanations,
    }


# --- COMMUNITY ---
def list_posts(db: Session, room_id: str, limit: int = 50) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(CommunityPost)
        .where(CommunityPost.room_id == room_id, CommunityPost.is_removed.is_(False))
        .order_by(CommunityPost.created_at.desc())
        .limit(min(100, max(1, limit)))
    ).all()
    results = []
    for p in rows:
        author = db.get(Profile, p.author_id)
        reactions = db.execute(
            select(PostReaction.reaction, func.count(PostReaction.id))
            .where(PostReaction.post_id == p.id)
            .group_by(PostReaction.reaction)
        ).all()
        results.append(
            {
                "id": str(p.id),
                "room_id": p.room_id,
                "parent_id": str(p.parent_id) if p.parent_id else None,
                "author": author.display_name if author else "Fan",
                "author_initials": author.avatar_initials if author else "FN",
                "body": p.body,
                "flagged": p.flagged,
                "reactions": {r[0]: int(r[1]) for r in reactions},
                "created_at": p.created_at.isoformat() if p.created_at else None,
            }
        )
    return results


def create_post(db: Session, payload: CreateCommunityPostRequest, user: AuthenticatedUser) -> dict[str, Any]:
    post = CommunityPost(
        room_id=payload.room_id.strip(),
        match_id=uuid.UUID(payload.match_id) if payload.match_id else None,
        author_id=user.id,
        parent_id=uuid.UUID(payload.parent_id) if payload.parent_id else None,
        body=payload.body.strip(),
    )
    db.add(post)
    db.commit()
    db.refresh(post)
    return {
        "id": str(post.id),
        "room_id": post.room_id,
        "author": user.display_name,
        "body": post.body,
        "created_at": post.created_at.isoformat() if post.created_at else None,
    }


def delete_post(db: Session, post_id: uuid.UUID, user: AuthenticatedUser) -> None:
    post = db.get(CommunityPost, post_id)
    if post is None:
        raise NotFoundError("Post not found")
    is_mod = any(r in ("MODERATOR", "ADMIN", "SUPER_ADMIN") for r in user.roles)
    if post.author_id != user.id and not is_mod:
        raise ForbiddenError("You can only delete your own posts")
    post.is_removed = True
    db.commit()


def toggle_reaction(db: Session, post_id: uuid.UUID, payload: ReactionRequest, user: AuthenticatedUser) -> dict[str, Any]:
    existing = db.scalar(
        select(PostReaction).where(
            PostReaction.post_id == post_id,
            PostReaction.user_id == user.id,
            PostReaction.reaction == payload.reaction,
        )
    )
    if existing is not None:
        db.delete(existing)
        active = False
    else:
        db.add(PostReaction(post_id=post_id, user_id=user.id, reaction=payload.reaction))
        active = True
    db.commit()
    return {"post_id": str(post_id), "reaction": payload.reaction, "active": active}


def report_post(db: Session, post_id: uuid.UUID, payload: ReportPostRequest, user: AuthenticatedUser) -> dict[str, Any]:
    post = db.get(CommunityPost, post_id)
    if post is None:
        raise NotFoundError("Post not found")
    post.flagged = True
    post.flag_reason = payload.reason.strip()
    report = ModerationReport(post_id=post_id, reporter_id=user.id, reason=payload.reason.strip())
    db.add(report)
    db.commit()
    return {"report_id": str(report.id), "status": report.status}
