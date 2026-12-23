import re

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from api.v1.endpoints.auth import get_current_user
from core.database import get_db
from models.azw_lyrics_playlists import AzwLyricsPlaylist, AzwLyricsVideo, AzwLyricsVideoTimestamp
from models.user import User
from schemas.azw_lyrics_playlists import (
    AzwLyricsPlaylistCreate,
    AzwLyricsPlaylistOut,
    AzwLyricsPlaylistUpdate,
    AzwLyricsVideoCreate,
    AzwLyricsVideoOut,
    AzwLyricsVideoTimestampBulkDelete,
    AzwLyricsVideoTimestampCreate,
    AzwLyricsVideoTimestampOut,
    AzwLyricsVideoTimestampUpdate,
    AzwLyricsVideoUpdate,
)

router = APIRouter()

YOUTUBE_ID_PATTERNS = [
    re.compile(r"(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})"),
    re.compile(r"youtube\.com\/watch\?.*v=([a-zA-Z0-9_-]{11})"),
]


def _extract_youtube_id(url: str) -> str | None:
    for pattern in YOUTUBE_ID_PATTERNS:
        match = pattern.search(url)
        if match:
            return match.group(1)
    return None


def _playlist_out(playlist: AzwLyricsPlaylist) -> AzwLyricsPlaylistOut:
    return AzwLyricsPlaylistOut(
        id=playlist.id,
        name=playlist.name,
        description=playlist.description,
        blog_id=playlist.blog_id,
        videos_count=playlist.videos.count(),
        created_at=playlist.created_at,
        updated_at=playlist.updated_at,
    )


@router.get("/playlists", response_model=list[AzwLyricsPlaylistOut])
def get_playlists(blog_id: int = Query(...), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    playlists = (
        db.query(AzwLyricsPlaylist).filter(AzwLyricsPlaylist.blog_id == blog_id).order_by(AzwLyricsPlaylist.name).all()
    )
    return [_playlist_out(playlist) for playlist in playlists]


@router.post("/playlists", response_model=AzwLyricsPlaylistOut, status_code=status.HTTP_201_CREATED)
def create_playlist(payload: AzwLyricsPlaylistCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    try:
        playlist = AzwLyricsPlaylist(name=payload.name, description=payload.description, blog_id=payload.blog_id)
        db.add(playlist)
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(playlist)
    return _playlist_out(playlist)


@router.put("/playlists/{playlist_id}", response_model=AzwLyricsPlaylistOut)
def update_playlist(
    playlist_id: int,
    payload: AzwLyricsPlaylistUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    playlist = db.query(AzwLyricsPlaylist).filter(AzwLyricsPlaylist.id == playlist_id).first()
    if not playlist:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playlist not found")

    try:
        if payload.name is not None:
            playlist.name = payload.name
        if payload.description is not None:
            playlist.description = payload.description
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(playlist)
    return _playlist_out(playlist)


@router.delete("/playlists/{playlist_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_playlist(playlist_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    playlist = db.query(AzwLyricsPlaylist).filter(AzwLyricsPlaylist.id == playlist_id).first()
    if not playlist:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playlist not found")

    if playlist.videos.count() > 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot delete playlist with videos. Please remove all videos first."
        )

    try:
        db.delete(playlist)
        db.commit()
    except Exception:
        db.rollback()
        raise


@router.get("/playlists/{playlist_id}/videos", response_model=list[AzwLyricsVideoOut])
def get_playlist_videos(playlist_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    playlist = db.query(AzwLyricsPlaylist).filter(AzwLyricsPlaylist.id == playlist_id).first()
    if not playlist:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playlist not found")
    return sorted(playlist.videos.all(), key=lambda video: video.title.lower())


@router.get("/videos", response_model=list[AzwLyricsVideoOut])
def get_videos(blog_id: int = Query(...), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    videos = db.query(AzwLyricsVideo).filter(AzwLyricsVideo.blog_id == blog_id).order_by(AzwLyricsVideo.title).all()
    return videos


@router.post("/videos", response_model=AzwLyricsVideoOut, status_code=status.HTTP_201_CREATED)
def create_video(payload: AzwLyricsVideoCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    youtube_id = _extract_youtube_id(payload.youtube_url)
    if not youtube_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid YouTube URL")

    existing_video = (
        db.query(AzwLyricsVideo)
        .filter(AzwLyricsVideo.youtube_id == youtube_id, AzwLyricsVideo.blog_id == payload.blog_id)
        .first()
    )
    if existing_video:
        try:
            if payload.playlist_ids:
                playlists = (
                    db.query(AzwLyricsPlaylist)
                    .filter(AzwLyricsPlaylist.id.in_(payload.playlist_ids), AzwLyricsPlaylist.blog_id == payload.blog_id)
                    .all()
                )
                existing_video.playlists = playlists
                db.commit()
        except Exception:
            db.rollback()
            raise
        db.refresh(existing_video)
        return existing_video

    try:
        video = AzwLyricsVideo(
            title=payload.title,
            youtube_url=payload.youtube_url,
            youtube_id=youtube_id,
            thumbnail_url=f"https://img.youtube.com/vi/{youtube_id}/maxresdefault.jpg",
            description=payload.description,
            blog_id=payload.blog_id,
        )
        if payload.playlist_ids:
            video.playlists = (
                db.query(AzwLyricsPlaylist)
                .filter(AzwLyricsPlaylist.id.in_(payload.playlist_ids), AzwLyricsPlaylist.blog_id == payload.blog_id)
                .all()
            )
        db.add(video)
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(video)
    return video


@router.put("/videos/{video_id}", response_model=AzwLyricsVideoOut)
def update_video(
    video_id: int, payload: AzwLyricsVideoUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    video = db.query(AzwLyricsVideo).filter(AzwLyricsVideo.id == video_id).first()
    if not video:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video not found")

    try:
        if payload.title is not None:
            video.title = payload.title
        if payload.youtube_url is not None and payload.youtube_url.strip() != video.youtube_url:
            new_url = payload.youtube_url.strip()
            new_youtube_id = _extract_youtube_id(new_url)
            if not new_youtube_id:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid YouTube URL")
            duplicate = (
                db.query(AzwLyricsVideo.id)
                .filter(
                    AzwLyricsVideo.youtube_id == new_youtube_id,
                    AzwLyricsVideo.blog_id == video.blog_id,
                    AzwLyricsVideo.id != video.id,
                )
                .first()
            )
            if duplicate:
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Another video already uses this YouTube URL")
            video.youtube_url = new_url
            video.youtube_id = new_youtube_id
            video.thumbnail_url = f"https://img.youtube.com/vi/{new_youtube_id}/maxresdefault.jpg"
        if payload.description is not None:
            video.description = payload.description
        if payload.playlist_ids is not None:
            video.playlists = (
                db.query(AzwLyricsPlaylist)
                .filter(AzwLyricsPlaylist.id.in_(payload.playlist_ids), AzwLyricsPlaylist.blog_id == video.blog_id)
                .all()
            )
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(video)
    return video


@router.delete("/videos/{video_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_video(video_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    video = db.query(AzwLyricsVideo).filter(AzwLyricsVideo.id == video_id).first()
    if not video:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video not found")

    try:
        db.delete(video)
        db.commit()
    except Exception:
        db.rollback()
        raise


def _timestamp_for_blog(db: Session, timestamp_id: int, blog_id: int) -> AzwLyricsVideoTimestamp | None:
    return (
        db.query(AzwLyricsVideoTimestamp)
        .join(AzwLyricsVideo, AzwLyricsVideoTimestamp.video_id == AzwLyricsVideo.id)
        .filter(AzwLyricsVideoTimestamp.id == timestamp_id, AzwLyricsVideo.blog_id == blog_id)
        .first()
    )


def _cues_list(timestamp: AzwLyricsVideoTimestamp) -> list[int]:
    raw = timestamp.seconds_cues
    if isinstance(raw, list) and raw:
        cleaned = sorted({int(v) for v in raw if isinstance(v, (int, float)) and v >= 0})
        if cleaned:
            return cleaned
    return [timestamp.seconds] if timestamp.seconds is not None else [0]


def _timestamp_out(timestamp: AzwLyricsVideoTimestamp) -> AzwLyricsVideoTimestampOut:
    return AzwLyricsVideoTimestampOut(id=timestamp.id, name=timestamp.name, seconds_list=_cues_list(timestamp))


@router.get("/videos/{video_id}/timestamps", response_model=list[AzwLyricsVideoTimestampOut])
def get_video_timestamps(
    video_id: int, blog_id: int = Query(...), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    video = db.query(AzwLyricsVideo).filter(AzwLyricsVideo.id == video_id, AzwLyricsVideo.blog_id == blog_id).first()
    if not video:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video not found")

    timestamps = video.timestamps.order_by(AzwLyricsVideoTimestamp.seconds.asc(), AzwLyricsVideoTimestamp.id.asc()).all()
    return [_timestamp_out(timestamp) for timestamp in timestamps]


@router.post("/video-timestamps", response_model=AzwLyricsVideoTimestampOut, status_code=status.HTTP_201_CREATED)
def create_video_timestamp(
    payload: AzwLyricsVideoTimestampCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    video = (
        db.query(AzwLyricsVideo)
        .filter(AzwLyricsVideo.id == payload.video_id, AzwLyricsVideo.blog_id == payload.blog_id)
        .first()
    )
    if not video:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video not found")

    try:
        timestamp = AzwLyricsVideoTimestamp(
            video_id=video.id, name=payload.name, seconds=payload.seconds_list[0], seconds_cues=payload.seconds_list
        )
        db.add(timestamp)
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(timestamp)
    return _timestamp_out(timestamp)


@router.put("/video-timestamps/{timestamp_id}", response_model=AzwLyricsVideoTimestampOut)
def update_video_timestamp(
    timestamp_id: int,
    payload: AzwLyricsVideoTimestampUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    timestamp = _timestamp_for_blog(db, timestamp_id, payload.blog_id)
    if not timestamp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Timestamp not found")

    try:
        if payload.name is not None:
            timestamp.name = payload.name
        if payload.seconds_list is not None:
            timestamp.seconds_cues = payload.seconds_list
            timestamp.seconds = payload.seconds_list[0]
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(timestamp)
    return _timestamp_out(timestamp)


@router.post("/video-timestamps/bulk-delete", status_code=status.HTTP_204_NO_CONTENT)
def bulk_delete_video_timestamps(
    payload: AzwLyricsVideoTimestampBulkDelete, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    try:
        timestamps = (
            db.query(AzwLyricsVideoTimestamp)
            .join(AzwLyricsVideo, AzwLyricsVideoTimestamp.video_id == AzwLyricsVideo.id)
            .filter(AzwLyricsVideoTimestamp.id.in_(payload.ids), AzwLyricsVideo.blog_id == payload.blog_id)
            .all()
        )
        for timestamp in timestamps:
            db.delete(timestamp)
        db.commit()
    except Exception:
        db.rollback()
        raise


@router.delete("/video-timestamps/{timestamp_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_video_timestamp(
    timestamp_id: int, blog_id: int = Query(...), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    timestamp = _timestamp_for_blog(db, timestamp_id, blog_id)
    if not timestamp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Timestamp not found")

    try:
        db.delete(timestamp)
        db.commit()
    except Exception:
        db.rollback()
        raise
