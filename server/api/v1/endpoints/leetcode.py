from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from api.v1.endpoints.auth import get_current_user
from core.database import get_db
from models.leetcode import LeetCodeAlgorithm, LeetCodeQuestion
from models.user import User
from schemas.leetcode import (
    LeetCodeAlgorithmCreate,
    LeetCodeAlgorithmOut,
    LeetCodeQuestionCreate,
    LeetCodeQuestionOut,
    LeetCodeQuestionUpdate,
)

router = APIRouter()


def _get_question_for_user(db: Session, user_id: int, question_id: int) -> LeetCodeQuestion:
    question = (
        db.query(LeetCodeQuestion)
        .filter(LeetCodeQuestion.id == question_id, LeetCodeQuestion.user_id == user_id)
        .first()
    )
    if not question:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found")
    return question


def _ensure_unique(db: Session, user_id: int, name: str, url: str, exclude_id: int | None = None) -> None:
    query = db.query(LeetCodeQuestion).filter(
        LeetCodeQuestion.user_id == user_id,
        or_(func.lower(LeetCodeQuestion.name) == name.lower(), LeetCodeQuestion.url == url),
    )
    if exclude_id is not None:
        query = query.filter(LeetCodeQuestion.id != exclude_id)
    existing = query.first()
    if existing:
        if existing.url == url:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="A question with this URL is already tracked.")
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="A question with this name is already tracked.")


def _get_algorithms_for_user(db: Session, user_id: int, algorithm_ids: list[int]) -> list[LeetCodeAlgorithm]:
    if not algorithm_ids:
        return []
    algorithms = (
        db.query(LeetCodeAlgorithm)
        .filter(LeetCodeAlgorithm.user_id == user_id, LeetCodeAlgorithm.id.in_(algorithm_ids))
        .all()
    )
    if len(algorithms) != len(set(algorithm_ids)):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="One or more algorithms not found")
    return algorithms


@router.get("/algorithms", response_model=list[LeetCodeAlgorithmOut])
def list_leetcode_algorithms(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return (
        db.query(LeetCodeAlgorithm)
        .filter(LeetCodeAlgorithm.user_id == current_user.id)
        .order_by(LeetCodeAlgorithm.name.asc())
        .all()
    )


@router.post("/algorithms", response_model=LeetCodeAlgorithmOut, status_code=status.HTTP_201_CREATED)
def create_leetcode_algorithm(
    payload: LeetCodeAlgorithmCreate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    existing = (
        db.query(LeetCodeAlgorithm)
        .filter(LeetCodeAlgorithm.user_id == current_user.id, func.lower(LeetCodeAlgorithm.name) == payload.name.lower())
        .first()
    )
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This algorithm already exists.")
    algorithm = LeetCodeAlgorithm(user_id=current_user.id, name=payload.name)
    db.add(algorithm)
    db.commit()
    db.refresh(algorithm)
    return algorithm


@router.delete("/algorithms/{algorithm_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_leetcode_algorithm(
    algorithm_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    algorithm = (
        db.query(LeetCodeAlgorithm)
        .filter(LeetCodeAlgorithm.id == algorithm_id, LeetCodeAlgorithm.user_id == current_user.id)
        .first()
    )
    if not algorithm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Algorithm not found")
    db.delete(algorithm)
    db.commit()


@router.get("/", response_model=list[LeetCodeQuestionOut])
def list_leetcode_questions(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return (
        db.query(LeetCodeQuestion)
        .filter(LeetCodeQuestion.user_id == current_user.id)
        .order_by(
            LeetCodeQuestion.is_highlighted.desc(),
            LeetCodeQuestion.highlighted_at.desc(),
            LeetCodeQuestion.created_at.desc(),
        )
        .all()
    )


@router.post("/", response_model=LeetCodeQuestionOut, status_code=status.HTTP_201_CREATED)
def create_leetcode_question(
    payload: LeetCodeQuestionCreate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    _ensure_unique(db, current_user.id, payload.name, payload.url)
    question = LeetCodeQuestion(
        user_id=current_user.id,
        name=payload.name,
        url=payload.url,
        difficulty=payload.difficulty,
        is_reviewed=False,
        algorithms=_get_algorithms_for_user(db, current_user.id, payload.algorithm_ids),
    )
    db.add(question)
    db.commit()
    db.refresh(question)
    return question


@router.put("/{question_id}", response_model=LeetCodeQuestionOut)
def update_leetcode_question(
    question_id: int,
    payload: LeetCodeQuestionUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    question = _get_question_for_user(db, current_user.id, question_id)
    _ensure_unique(db, current_user.id, payload.name, payload.url, exclude_id=question.id)
    question.name = payload.name
    question.url = payload.url
    question.difficulty = payload.difficulty
    question.algorithms = _get_algorithms_for_user(db, current_user.id, payload.algorithm_ids)

    if payload.is_reviewed and not question.is_reviewed:
        question.reviewed_at = datetime.now(timezone.utc)
    elif not payload.is_reviewed:
        question.reviewed_at = None
    question.is_reviewed = payload.is_reviewed

    if payload.is_highlighted and not question.is_highlighted:
        question.highlighted_at = datetime.now(timezone.utc)
    elif not payload.is_highlighted:
        question.highlighted_at = None
    question.is_highlighted = payload.is_highlighted

    db.commit()
    db.refresh(question)
    return question


@router.delete("/{question_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_leetcode_question(
    question_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    question = _get_question_for_user(db, current_user.id, question_id)
    db.delete(question)
    db.commit()
