import re
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func
from sqlalchemy.orm import Session, load_only

from api.v1.endpoints.auth import get_current_user
from core.database import get_db
from models.azw_lyrics_playlists import (
    AzwLyricsPlaylist,
    AzwLyricsVideo,
    AzwLyricsVideoTimestamp,
    azw_lyrics_playlist_videos,
)
from models.user import User
from models.youtube_watch_video import youtube_watch_video_playlists
from schemas.youtube_media import (
    YoutubePlaylistCreate,
    YoutubePlaylistOut,
    YoutubePlaylistUpdate,
    YoutubeVideoCreate,
    YoutubeVideoOut,
    YoutubeVideoPlaylistRef,
    YoutubeVideoPosition,
    YoutubeVideoTimestampBulkDelete,
    YoutubeVideoTimestampCreate,
    YoutubeVideoTimestampOut,
    YoutubeVideoTimestampUpdate,
    YoutubeVideoUpdate,
)

router = APIRouter()

_ID_PATTERNS = [
    re.compile(r"youtu\.be/([A-Za-z0-9_-]{11})"),
    re.compile(r"youtube(?:-nocookie)?\.com/(?:embed|shorts|live|v)/([A-Za-z0-9_-]{11})"),
    re.compile(r"youtube(?:-nocookie)?\.com/watch\?(?:.*&)?v=([A-Za-z0-9_-]{11})"),
]

_VIDEO_COLUMNS = (
    AzwLyricsVideo.id,
    AzwLyricsVideo.title,
    AzwLyricsVideo.youtube_url,
    AzwLyricsVideo.youtube_id,
    AzwLyricsVideo.thumbnail_url,
    AzwLyricsVideo.description,
    AzwLyricsVideo.resume_seconds,
    AzwLyricsVideo.created_at,
)


def _extract_youtube_id(url: str) -> Optional[str]:
    for pattern in _ID_PATTERNS:
        match = pattern.search(url)
        if match:
            return match.group(1)
    return None


def _thumbnail(youtube_id: str) -> str:
    return f"https://img.youtube.com/vi/{youtube_id}/maxresdefault.jpg"


def _playlist_refs_by_video(db: Session, video_ids: list[int]) -> dict[int, list[YoutubeVideoPlaylistRef]]:
    if not video_ids:
        return {}
    rows = (
        db.query(azw_lyrics_playlist_videos.c.video_id, AzwLyricsPlaylist.id, AzwLyricsPlaylist.name)
        .join(AzwLyricsPlaylist, AzwLyricsPlaylist.id == azw_lyrics_playlist_videos.c.playlist_id)
        .filter(azw_lyrics_playlist_videos.c.video_id.in_(video_ids))
        .order_by(AzwLyricsPlaylist.name)
        .all()
    )
    refs: dict[int, list[YoutubeVideoPlaylistRef]] = {}
    for video_id, playlist_id, name in rows:
        refs.setdefault(video_id, []).append(YoutubeVideoPlaylistRef(id=playlist_id, name=name))
    return refs


def _videos_out(db: Session, videos: list[AzwLyricsVideo]) -> list[YoutubeVideoOut]:
    refs = _playlist_refs_by_video(db, [video.id for video in videos])
    return [
        YoutubeVideoOut(
            id=video.id,
            title=video.title,
            youtube_url=video.youtube_url,
            youtube_id=video.youtube_id,
            thumbnail_url=video.thumbnail_url,
            description=video.description,
            resume_seconds=video.resume_seconds or 0,
            playlists=refs.get(video.id, []),
            created_at=video.created_at,
        )
        for video in videos
    ]


def _owned_video(db: Session, user: User, video_id: int) -> AzwLyricsVideo:
    video = (
        db.query(AzwLyricsVideo)
        .filter(AzwLyricsVideo.id == video_id, AzwLyricsVideo.user_id == user.id)
        .first()
    )
    if not video:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video not found")
    return video


def _owned_playlist(db: Session, user: User, playlist_id: int) -> AzwLyricsPlaylist:
    playlist = (
        db.query(AzwLyricsPlaylist)
        .filter(AzwLyricsPlaylist.id == playlist_id, AzwLyricsPlaylist.user_id == user.id)
        .first()
    )
    if not playlist:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playlist not found")
    return playlist


def _owned_playlists(db: Session, user: User, playlist_ids: list[int]) -> list[AzwLyricsPlaylist]:
    if not playlist_ids:
        return []
    return (
        db.query(AzwLyricsPlaylist)
        .filter(AzwLyricsPlaylist.id.in_(playlist_ids), AzwLyricsPlaylist.user_id == user.id)
        .all()
    )


def _set_video_playlists(db: Session, video_id: int, playlists: list[AzwLyricsPlaylist]) -> None:
    db.execute(azw_lyrics_playlist_videos.delete().where(azw_lyrics_playlist_videos.c.video_id == video_id))
    if playlists:
        db.execute(
            azw_lyrics_playlist_videos.insert(),
            [{"playlist_id": playlist.id, "video_id": video_id} for playlist in playlists],
        )


def _playlists_out(db: Session, playlists: list[AzwLyricsPlaylist]) -> list[YoutubePlaylistOut]:
    if not playlists:
        return []
    counts = dict(
        db.query(azw_lyrics_playlist_videos.c.playlist_id, func.count(azw_lyrics_playlist_videos.c.video_id))
        .filter(azw_lyrics_playlist_videos.c.playlist_id.in_([playlist.id for playlist in playlists]))
        .group_by(azw_lyrics_playlist_videos.c.playlist_id)
        .all()
    )
    return [
        YoutubePlaylistOut(
            id=playlist.id,
            name=playlist.name,
            description=playlist.description,
            videos_count=counts.get(playlist.id, 0),
            created_at=playlist.created_at,
            updated_at=playlist.updated_at,
        )
        for playlist in playlists
    ]


@router.get("/playlists", response_model=list[YoutubePlaylistOut])
def get_playlists(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    playlists = (
        db.query(AzwLyricsPlaylist)
        .options(
            load_only(
                AzwLyricsPlaylist.id,
                AzwLyricsPlaylist.name,
                AzwLyricsPlaylist.description,
                AzwLyricsPlaylist.created_at,
                AzwLyricsPlaylist.updated_at,
            )
        )
        .filter(AzwLyricsPlaylist.user_id == current_user.id)
        .order_by(AzwLyricsPlaylist.name)
        .all()
    )
    return _playlists_out(db, playlists)


@router.post("/playlists", response_model=YoutubePlaylistOut, status_code=status.HTTP_201_CREATED)
def create_playlist(
    payload: YoutubePlaylistCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    playlist = AzwLyricsPlaylist(name=payload.name, description=payload.description, user_id=current_user.id)
    try:
        db.add(playlist)
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(playlist)
    return _playlists_out(db, [playlist])[0]


@router.put("/playlists/{playlist_id}", response_model=YoutubePlaylistOut)
def update_playlist(
    playlist_id: int,
    payload: YoutubePlaylistUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    playlist = _owned_playlist(db, current_user, playlist_id)
    try:
        if payload.name is not None:
            playlist.name = payload.name.strip() or playlist.name
        if payload.description is not None:
            playlist.description = payload.description
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(playlist)
    return _playlists_out(db, [playlist])[0]


@router.delete("/playlists/{playlist_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_playlist(
    playlist_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    playlist = _owned_playlist(db, current_user, playlist_id)
    in_use = (
        db.query(func.count(azw_lyrics_playlist_videos.c.video_id))
        .filter(azw_lyrics_playlist_videos.c.playlist_id == playlist.id)
        .scalar()
    ) or (
        db.query(func.count(youtube_watch_video_playlists.c.watch_video_id))
        .filter(youtube_watch_video_playlists.c.playlist_id == playlist.id)
        .scalar()
    )
    if in_use:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete playlist with videos. Please remove all videos first.",
        )
    try:
        db.delete(playlist)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/playlists/{playlist_id}/videos", response_model=list[YoutubeVideoOut])
def get_playlist_videos(
    playlist_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    playlist = _owned_playlist(db, current_user, playlist_id)
    videos = (
        db.query(AzwLyricsVideo)
        .options(load_only(*_VIDEO_COLUMNS))
        .join(azw_lyrics_playlist_videos, azw_lyrics_playlist_videos.c.video_id == AzwLyricsVideo.id)
        .filter(azw_lyrics_playlist_videos.c.playlist_id == playlist.id, AzwLyricsVideo.user_id == current_user.id)
        .order_by(func.lower(AzwLyricsVideo.title))
        .all()
    )
    return _videos_out(db, videos)


@router.get("/videos", response_model=list[YoutubeVideoOut])
def get_videos(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    videos = (
        db.query(AzwLyricsVideo)
        .options(load_only(*_VIDEO_COLUMNS))
        .filter(AzwLyricsVideo.user_id == current_user.id)
        .order_by(func.lower(AzwLyricsVideo.title))
        .all()
    )
    return _videos_out(db, videos)


@router.get("/videos/{video_id}", response_model=YoutubeVideoOut)
def get_video(video_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    video = (
        db.query(AzwLyricsVideo)
        .options(load_only(*_VIDEO_COLUMNS))
        .filter(AzwLyricsVideo.id == video_id, AzwLyricsVideo.user_id == current_user.id)
        .first()
    )
    if not video:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video not found")
    return _videos_out(db, [video])[0]


@router.put("/videos/{video_id}/position", status_code=status.HTTP_204_NO_CONTENT)
def save_video_position(
    video_id: int,
    payload: YoutubeVideoPosition,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        updated = (
            db.query(AzwLyricsVideo)
            .filter(AzwLyricsVideo.id == video_id, AzwLyricsVideo.user_id == current_user.id)
            .update({AzwLyricsVideo.resume_seconds: payload.seconds}, synchronize_session=False)
        )
        db.commit()
    except Exception:
        db.rollback()
        raise
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/videos", response_model=YoutubeVideoOut, status_code=status.HTTP_201_CREATED)
def create_video(
    payload: YoutubeVideoCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    youtube_id = _extract_youtube_id(payload.youtube_url)
    if not youtube_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid YouTube URL")

    playlists = _owned_playlists(db, current_user, payload.playlist_ids)
    existing = (
        db.query(AzwLyricsVideo)
        .filter(AzwLyricsVideo.youtube_id == youtube_id, AzwLyricsVideo.user_id == current_user.id)
        .first()
    )
    try:
        if existing:
            if playlists:
                _set_video_playlists(db, existing.id, playlists)
            video = existing
        else:
            video = AzwLyricsVideo(
                title=payload.title,
                youtube_url=payload.youtube_url,
                youtube_id=youtube_id,
                thumbnail_url=_thumbnail(youtube_id),
                description=payload.description,
                user_id=current_user.id,
            )
            db.add(video)
            db.flush()
            if playlists:
                _set_video_playlists(db, video.id, playlists)
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(video)
    return _videos_out(db, [video])[0]


@router.put("/videos/{video_id}", response_model=YoutubeVideoOut)
def update_video(
    video_id: int,
    payload: YoutubeVideoUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    video = _owned_video(db, current_user, video_id)
    new_youtube_id: Optional[str] = None
    new_url: Optional[str] = None
    if payload.youtube_url is not None and payload.youtube_url.strip() != video.youtube_url:
        new_url = payload.youtube_url.strip()
        new_youtube_id = _extract_youtube_id(new_url)
        if not new_youtube_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid YouTube URL")
        duplicate = (
            db.query(AzwLyricsVideo.id)
            .filter(
                AzwLyricsVideo.youtube_id == new_youtube_id,
                AzwLyricsVideo.user_id == current_user.id,
                AzwLyricsVideo.id != video.id,
            )
            .first()
        )
        if duplicate:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, detail="Another video already uses this YouTube URL"
            )

    try:
        if payload.title is not None:
            video.title = payload.title
        if new_url and new_youtube_id:
            video.youtube_url = new_url
            video.youtube_id = new_youtube_id
            video.thumbnail_url = _thumbnail(new_youtube_id)
        if payload.description is not None:
            video.description = payload.description
        if payload.playlist_ids is not None:
            _set_video_playlists(db, video.id, _owned_playlists(db, current_user, payload.playlist_ids))
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(video)
    return _videos_out(db, [video])[0]


@router.delete("/videos/{video_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_video(video_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    video = _owned_video(db, current_user, video_id)
    try:
        db.query(AzwLyricsVideoTimestamp).filter(AzwLyricsVideoTimestamp.video_id == video.id).delete(
            synchronize_session=False
        )
        db.execute(azw_lyrics_playlist_videos.delete().where(azw_lyrics_playlist_videos.c.video_id == video.id))
        db.query(AzwLyricsVideo).filter(AzwLyricsVideo.id == video.id).delete(synchronize_session=False)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def _owned_timestamp(db: Session, user: User, timestamp_id: int) -> AzwLyricsVideoTimestamp:
    timestamp = (
        db.query(AzwLyricsVideoTimestamp)
        .join(AzwLyricsVideo, AzwLyricsVideoTimestamp.video_id == AzwLyricsVideo.id)
        .filter(AzwLyricsVideoTimestamp.id == timestamp_id, AzwLyricsVideo.user_id == user.id)
        .first()
    )
    if not timestamp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Timestamp not found")
    return timestamp


def _cues_list(timestamp: AzwLyricsVideoTimestamp) -> list[int]:
    raw = timestamp.seconds_cues
    if isinstance(raw, list) and raw:
        cleaned = sorted({int(v) for v in raw if isinstance(v, (int, float)) and v >= 0})
        if cleaned:
            return cleaned
    return [timestamp.seconds] if timestamp.seconds is not None else [0]


def _timestamp_out(timestamp: AzwLyricsVideoTimestamp) -> YoutubeVideoTimestampOut:
    return YoutubeVideoTimestampOut(
        id=timestamp.id,
        name=timestamp.name,
        seconds_list=_cues_list(timestamp),
        end_seconds=timestamp.end_seconds,
    )


def _assert_valid_end(end_seconds: Optional[int], cues: list[int]) -> None:
    if end_seconds is not None and end_seconds <= cues[0]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="End time must be after the first start time"
        )


@router.get("/videos/{video_id}/timestamps", response_model=list[YoutubeVideoTimestampOut])
def get_video_timestamps(
    video_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    video = _owned_video(db, current_user, video_id)
    timestamps = (
        db.query(AzwLyricsVideoTimestamp)
        .filter(AzwLyricsVideoTimestamp.video_id == video.id)
        .order_by(AzwLyricsVideoTimestamp.seconds.asc(), AzwLyricsVideoTimestamp.id.asc())
        .all()
    )
    return [_timestamp_out(timestamp) for timestamp in timestamps]


@router.post("/video-timestamps", response_model=YoutubeVideoTimestampOut, status_code=status.HTTP_201_CREATED)
def create_video_timestamp(
    payload: YoutubeVideoTimestampCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    video = _owned_video(db, current_user, payload.video_id)
    _assert_valid_end(payload.end_seconds, payload.seconds_list)
    timestamp = AzwLyricsVideoTimestamp(
        video_id=video.id,
        name=payload.name,
        seconds=payload.seconds_list[0],
        seconds_cues=payload.seconds_list,
        end_seconds=payload.end_seconds,
    )
    try:
        db.add(timestamp)
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(timestamp)
    return _timestamp_out(timestamp)


@router.post("/video-timestamps/bulk-delete", status_code=status.HTTP_204_NO_CONTENT)
def bulk_delete_video_timestamps(
    payload: YoutubeVideoTimestampBulkDelete,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    owned_ids = [
        row[0]
        for row in db.query(AzwLyricsVideoTimestamp.id)
        .join(AzwLyricsVideo, AzwLyricsVideoTimestamp.video_id == AzwLyricsVideo.id)
        .filter(AzwLyricsVideoTimestamp.id.in_(payload.ids), AzwLyricsVideo.user_id == current_user.id)
        .all()
    ]
    try:
        if owned_ids:
            db.query(AzwLyricsVideoTimestamp).filter(AzwLyricsVideoTimestamp.id.in_(owned_ids)).delete(
                synchronize_session=False
            )
        db.commit()
    except Exception:
        db.rollback()
        raise
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put("/video-timestamps/{timestamp_id}", response_model=YoutubeVideoTimestampOut)
def update_video_timestamp(
    timestamp_id: int,
    payload: YoutubeVideoTimestampUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    timestamp = _owned_timestamp(db, current_user, timestamp_id)
    next_cues = payload.seconds_list if payload.seconds_list is not None else _cues_list(timestamp)
    next_end = payload.end_seconds if "end_seconds" in payload.model_fields_set else timestamp.end_seconds
    _assert_valid_end(next_end, next_cues)
    try:
        if payload.name is not None:
            timestamp.name = payload.name.strip() or timestamp.name
        if payload.seconds_list is not None:
            timestamp.seconds_cues = payload.seconds_list
            timestamp.seconds = payload.seconds_list[0]
        timestamp.end_seconds = next_end
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(timestamp)
    return _timestamp_out(timestamp)


@router.delete("/video-timestamps/{timestamp_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_video_timestamp(
    timestamp_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    timestamp = _owned_timestamp(db, current_user, timestamp_id)
    try:
        db.delete(timestamp)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return Response(status_code=status.HTTP_204_NO_CONTENT)
