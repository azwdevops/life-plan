import re
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, load_only

from api.v1.endpoints.auth import get_current_user
from core.database import get_db
from models.user import User
from models.youtube_watch_video import YoutubeWatchVideo
from schemas.youtube_watch_video import (
    YoutubeWatchVideoCreate,
    YoutubeWatchVideoOut,
    YoutubeWatchVideoPosition,
    YoutubeWatchVideoUpdate,
)

router = APIRouter()

_ID_PATTERNS = [
    re.compile(r"youtu\.be/([A-Za-z0-9_-]{11})"),
    re.compile(r"youtube(?:-nocookie)?\.com/(?:embed|shorts|live|v)/([A-Za-z0-9_-]{11})"),
    re.compile(r"youtube(?:-nocookie)?\.com/watch\?(?:.*&)?v=([A-Za-z0-9_-]{11})"),
]

_OUT_COLUMNS = (
    YoutubeWatchVideo.id,
    YoutubeWatchVideo.name,
    YoutubeWatchVideo.url,
    YoutubeWatchVideo.youtube_video_id,
    YoutubeWatchVideo.resume_seconds,
    YoutubeWatchVideo.created_at,
)


def _extract_video_id(url: str) -> Optional[str]:
    for pattern in _ID_PATTERNS:
        match = pattern.search(url)
        if match:
            return match.group(1)
    return None


def _owned_video(db: Session, user: User, video_id: int) -> YoutubeWatchVideo:
    video = (
        db.query(YoutubeWatchVideo)
        .options(load_only(*_OUT_COLUMNS))
        .filter(YoutubeWatchVideo.id == video_id, YoutubeWatchVideo.user_id == user.id)
        .first()
    )
    if not video:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video not found")
    return video


def _assert_not_duplicate(
    db: Session, user: User, youtube_video_id: str, exclude_id: Optional[int] = None
) -> None:
    query = db.query(YoutubeWatchVideo.name).filter(
        YoutubeWatchVideo.user_id == user.id,
        YoutubeWatchVideo.youtube_video_id == youtube_video_id,
    )
    if exclude_id is not None:
        query = query.filter(YoutubeWatchVideo.id != exclude_id)
    existing = query.first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f'This video is already saved as "{existing.name}"',
        )


@router.get("", response_model=List[YoutubeWatchVideoOut])
def list_videos(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(YoutubeWatchVideo)
        .options(load_only(*_OUT_COLUMNS))
        .filter(YoutubeWatchVideo.user_id == current_user.id)
        .order_by(YoutubeWatchVideo.created_at.desc(), YoutubeWatchVideo.id.desc())
        .all()
    )


@router.post("", response_model=YoutubeWatchVideoOut, status_code=status.HTTP_201_CREATED)
def create_video(
    payload: YoutubeWatchVideoCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    youtube_video_id = _extract_video_id(payload.url)
    if not youtube_video_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid YouTube URL")
    _assert_not_duplicate(db, current_user, youtube_video_id)

    video = YoutubeWatchVideo(
        user_id=current_user.id,
        name=payload.name,
        url=payload.url,
        youtube_video_id=youtube_video_id,
        resume_seconds=0,
    )
    try:
        db.add(video)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This video is already saved")
    except Exception:
        db.rollback()
        raise
    db.refresh(video)
    return video


@router.get("/{video_id}", response_model=YoutubeWatchVideoOut)
def get_video(
    video_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _owned_video(db, current_user, video_id)


@router.put("/{video_id}", response_model=YoutubeWatchVideoOut)
def update_video(
    video_id: int,
    payload: YoutubeWatchVideoUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    video = _owned_video(db, current_user, video_id)
    youtube_video_id = _extract_video_id(payload.url)
    if not youtube_video_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid YouTube URL")
    if youtube_video_id != video.youtube_video_id:
        _assert_not_duplicate(db, current_user, youtube_video_id, exclude_id=video.id)
        video.resume_seconds = 0

    video.name = payload.name
    video.url = payload.url
    video.youtube_video_id = youtube_video_id
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This video is already saved")
    except Exception:
        db.rollback()
        raise
    db.refresh(video)
    return video


@router.put("/{video_id}/position", status_code=status.HTTP_204_NO_CONTENT)
def save_position(
    video_id: int,
    payload: YoutubeWatchVideoPosition,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        updated = (
            db.query(YoutubeWatchVideo)
            .filter(YoutubeWatchVideo.id == video_id, YoutubeWatchVideo.user_id == current_user.id)
            .update({YoutubeWatchVideo.resume_seconds: payload.seconds}, synchronize_session=False)
        )
        db.commit()
    except Exception:
        db.rollback()
        raise
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/{video_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_video(
    video_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        deleted = (
            db.query(YoutubeWatchVideo)
            .filter(YoutubeWatchVideo.id == video_id, YoutubeWatchVideo.user_id == current_user.id)
            .delete(synchronize_session=False)
        )
        db.commit()
    except Exception:
        db.rollback()
        raise
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
