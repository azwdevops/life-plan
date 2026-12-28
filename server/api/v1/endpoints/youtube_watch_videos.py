import re
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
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
from models.youtube_watch_video import (
    YoutubeWatchVideo,
    YoutubeWatchVideoTimestamp,
    youtube_watch_video_playlists,
)
from schemas.youtube_media import (
    YoutubePlaylistOut,
    YoutubeVideoPlaylistRef,
    YoutubeVideoTimestampBulkDelete,
    YoutubeVideoTimestampCreate,
    YoutubeVideoTimestampOut,
    YoutubeVideoTimestampUpdate,
)
from schemas.youtube_watch_video import (
    YoutubeWatchVideoConvertOut,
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
    YoutubeWatchVideo.watched_percent,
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


def _owned_playlists(db: Session, user: User, playlist_ids: list[int]) -> list[AzwLyricsPlaylist]:
    if not playlist_ids:
        return []
    return (
        db.query(AzwLyricsPlaylist)
        .filter(AzwLyricsPlaylist.id.in_(playlist_ids), AzwLyricsPlaylist.user_id == user.id)
        .all()
    )


def _set_video_playlists(db: Session, video_id: int, playlists: list[AzwLyricsPlaylist]) -> None:
    db.execute(
        youtube_watch_video_playlists.delete().where(
            youtube_watch_video_playlists.c.watch_video_id == video_id
        )
    )
    if playlists:
        db.execute(
            youtube_watch_video_playlists.insert(),
            [{"watch_video_id": video_id, "playlist_id": playlist.id} for playlist in playlists],
        )


def _playlist_refs_by_video(db: Session, video_ids: list[int]) -> dict[int, list[YoutubeVideoPlaylistRef]]:
    if not video_ids:
        return {}
    rows = (
        db.query(
            youtube_watch_video_playlists.c.watch_video_id,
            AzwLyricsPlaylist.id,
            AzwLyricsPlaylist.name,
        )
        .join(AzwLyricsPlaylist, AzwLyricsPlaylist.id == youtube_watch_video_playlists.c.playlist_id)
        .filter(youtube_watch_video_playlists.c.watch_video_id.in_(video_ids))
        .order_by(AzwLyricsPlaylist.name)
        .all()
    )
    refs: dict[int, list[YoutubeVideoPlaylistRef]] = {}
    for video_id, playlist_id, name in rows:
        refs.setdefault(video_id, []).append(YoutubeVideoPlaylistRef(id=playlist_id, name=name))
    return refs


def _videos_out(db: Session, videos: list[YoutubeWatchVideo]) -> list[YoutubeWatchVideoOut]:
    refs = _playlist_refs_by_video(db, [video.id for video in videos])
    return [
        YoutubeWatchVideoOut(
            id=video.id,
            name=video.name,
            url=video.url,
            youtube_video_id=video.youtube_video_id,
            resume_seconds=video.resume_seconds,
            watched_percent=video.watched_percent,
            playlists=refs.get(video.id, []),
            created_at=video.created_at,
        )
        for video in videos
    ]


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


@router.get("", response_model=list[YoutubeWatchVideoOut])
def list_videos(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    videos = (
        db.query(YoutubeWatchVideo)
        .options(load_only(*_OUT_COLUMNS))
        .filter(YoutubeWatchVideo.user_id == current_user.id)
        .order_by(YoutubeWatchVideo.created_at.desc(), YoutubeWatchVideo.id.desc())
        .all()
    )
    return _videos_out(db, videos)


@router.get("/playlists", response_model=list[YoutubePlaylistOut])
def list_playlists(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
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
    counts = {}
    if playlists:
        counts = dict(
            db.query(
                youtube_watch_video_playlists.c.playlist_id,
                func.count(youtube_watch_video_playlists.c.watch_video_id),
            )
            .filter(youtube_watch_video_playlists.c.playlist_id.in_([p.id for p in playlists]))
            .group_by(youtube_watch_video_playlists.c.playlist_id)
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


@router.get("/playlists/{playlist_id}/videos", response_model=list[YoutubeWatchVideoOut])
def list_playlist_videos(
    playlist_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    owned = (
        db.query(AzwLyricsPlaylist.id)
        .filter(AzwLyricsPlaylist.id == playlist_id, AzwLyricsPlaylist.user_id == current_user.id)
        .first()
    )
    if not owned:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playlist not found")
    videos = (
        db.query(YoutubeWatchVideo)
        .options(load_only(*_OUT_COLUMNS))
        .join(
            youtube_watch_video_playlists,
            youtube_watch_video_playlists.c.watch_video_id == YoutubeWatchVideo.id,
        )
        .filter(
            youtube_watch_video_playlists.c.playlist_id == playlist_id,
            YoutubeWatchVideo.user_id == current_user.id,
        )
        .order_by(YoutubeWatchVideo.created_at.desc(), YoutubeWatchVideo.id.desc())
        .all()
    )
    return _videos_out(db, videos)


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
        db.flush()
        playlists = _owned_playlists(db, current_user, payload.playlist_ids)
        if playlists:
            _set_video_playlists(db, video.id, playlists)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This video is already saved")
    except Exception:
        db.rollback()
        raise
    db.refresh(video)
    return _videos_out(db, [video])[0]


@router.post("/timestamps", response_model=YoutubeVideoTimestampOut, status_code=status.HTTP_201_CREATED)
def create_timestamp(
    payload: YoutubeVideoTimestampCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    video = _owned_video(db, current_user, payload.video_id)
    _assert_valid_end(payload.end_seconds, payload.seconds_list)
    timestamp = YoutubeWatchVideoTimestamp(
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


@router.post("/timestamps/bulk-delete", status_code=status.HTTP_204_NO_CONTENT)
def bulk_delete_timestamps(
    payload: YoutubeVideoTimestampBulkDelete,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    owned_ids = [
        row[0]
        for row in db.query(YoutubeWatchVideoTimestamp.id)
        .join(YoutubeWatchVideo, YoutubeWatchVideoTimestamp.video_id == YoutubeWatchVideo.id)
        .filter(
            YoutubeWatchVideoTimestamp.id.in_(payload.ids),
            YoutubeWatchVideo.user_id == current_user.id,
        )
        .all()
    ]
    try:
        if owned_ids:
            db.query(YoutubeWatchVideoTimestamp).filter(
                YoutubeWatchVideoTimestamp.id.in_(owned_ids)
            ).delete(synchronize_session=False)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def _owned_timestamp(db: Session, user: User, timestamp_id: int) -> YoutubeWatchVideoTimestamp:
    timestamp = (
        db.query(YoutubeWatchVideoTimestamp)
        .join(YoutubeWatchVideo, YoutubeWatchVideoTimestamp.video_id == YoutubeWatchVideo.id)
        .filter(YoutubeWatchVideoTimestamp.id == timestamp_id, YoutubeWatchVideo.user_id == user.id)
        .first()
    )
    if not timestamp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Timestamp not found")
    return timestamp


def _cues_list(timestamp: YoutubeWatchVideoTimestamp) -> list[int]:
    raw = timestamp.seconds_cues
    if isinstance(raw, list) and raw:
        cleaned = sorted({int(v) for v in raw if isinstance(v, (int, float)) and v >= 0})
        if cleaned:
            return cleaned
    return [timestamp.seconds] if timestamp.seconds is not None else [0]


def _timestamp_out(timestamp: YoutubeWatchVideoTimestamp) -> YoutubeVideoTimestampOut:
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


@router.put("/timestamps/{timestamp_id}", response_model=YoutubeVideoTimestampOut)
def update_timestamp(
    timestamp_id: int,
    payload: YoutubeVideoTimestampUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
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


@router.delete("/timestamps/{timestamp_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_timestamp(
    timestamp_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    timestamp = _owned_timestamp(db, current_user, timestamp_id)
    try:
        db.delete(timestamp)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{video_id}", response_model=YoutubeWatchVideoOut)
def get_video(
    video_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _videos_out(db, [_owned_video(db, current_user, video_id)])[0]


@router.get("/{video_id}/timestamps", response_model=list[YoutubeVideoTimestampOut])
def list_timestamps(
    video_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    video = _owned_video(db, current_user, video_id)
    timestamps = (
        db.query(YoutubeWatchVideoTimestamp)
        .filter(YoutubeWatchVideoTimestamp.video_id == video.id)
        .order_by(YoutubeWatchVideoTimestamp.seconds.asc(), YoutubeWatchVideoTimestamp.id.asc())
        .all()
    )
    return [_timestamp_out(timestamp) for timestamp in timestamps]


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
        video.watched_percent = None

    video.name = payload.name
    video.url = payload.url
    video.youtube_video_id = youtube_video_id
    try:
        if payload.playlist_ids is not None:
            _set_video_playlists(db, video.id, _owned_playlists(db, current_user, payload.playlist_ids))
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This video is already saved")
    except Exception:
        db.rollback()
        raise
    db.refresh(video)
    return _videos_out(db, [video])[0]


@router.put("/{video_id}/position", status_code=status.HTTP_204_NO_CONTENT)
def save_position(
    video_id: int,
    payload: YoutubeWatchVideoPosition,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    values = {YoutubeWatchVideo.resume_seconds: payload.seconds}
    if payload.watched_percent is not None:
        values[YoutubeWatchVideo.watched_percent] = payload.watched_percent
    try:
        updated = (
            db.query(YoutubeWatchVideo)
            .filter(YoutubeWatchVideo.id == video_id, YoutubeWatchVideo.user_id == current_user.id)
            .update(values, synchronize_session=False)
        )
        db.commit()
    except Exception:
        db.rollback()
        raise
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{video_id}/convert", response_model=YoutubeWatchVideoConvertOut)
def convert_to_playlists_and_videos(
    video_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    source = _owned_video(db, current_user, video_id)
    playlist_ids = [
        row[0]
        for row in db.query(youtube_watch_video_playlists.c.playlist_id)
        .join(AzwLyricsPlaylist, AzwLyricsPlaylist.id == youtube_watch_video_playlists.c.playlist_id)
        .filter(
            youtube_watch_video_playlists.c.watch_video_id == source.id,
            AzwLyricsPlaylist.user_id == current_user.id,
        )
        .all()
    ]
    source_timestamps = (
        db.query(YoutubeWatchVideoTimestamp)
        .filter(YoutubeWatchVideoTimestamp.video_id == source.id)
        .all()
    )

    try:
        target = (
            db.query(AzwLyricsVideo)
            .filter(
                AzwLyricsVideo.user_id == current_user.id,
                AzwLyricsVideo.source_watch_video_id == source.id,
            )
            .first()
        )
        if target is None:
            target = (
                db.query(AzwLyricsVideo)
                .filter(
                    AzwLyricsVideo.user_id == current_user.id,
                    AzwLyricsVideo.youtube_id == source.youtube_video_id,
                    AzwLyricsVideo.source_watch_video_id.is_(None),
                )
                .first()
            )
        created = target is None
        if created:
            target = AzwLyricsVideo(user_id=current_user.id)
            db.add(target)
        target.title = source.name
        target.youtube_url = source.url
        target.youtube_id = source.youtube_video_id
        target.thumbnail_url = f"https://img.youtube.com/vi/{source.youtube_video_id}/maxresdefault.jpg"
        target.source_watch_video_id = source.id
        db.flush()

        existing_links = {
            row[0]
            for row in db.query(azw_lyrics_playlist_videos.c.playlist_id)
            .filter(azw_lyrics_playlist_videos.c.video_id == target.id)
            .all()
        }
        wanted_links = set(playlist_ids)
        new_links = [pid for pid in playlist_ids if pid not in existing_links]
        stale_links = [pid for pid in existing_links if pid not in wanted_links]
        if stale_links:
            db.execute(
                azw_lyrics_playlist_videos.delete().where(
                    azw_lyrics_playlist_videos.c.video_id == target.id,
                    azw_lyrics_playlist_videos.c.playlist_id.in_(stale_links),
                )
            )
        if new_links:
            db.execute(
                azw_lyrics_playlist_videos.insert(),
                [{"playlist_id": pid, "video_id": target.id} for pid in new_links],
            )

        target_stamps = (
            db.query(AzwLyricsVideoTimestamp)
            .filter(AzwLyricsVideoTimestamp.video_id == target.id)
            .all()
        )
        linked_stamps = {
            stamp.source_watch_timestamp_id: stamp
            for stamp in target_stamps
            if stamp.source_watch_timestamp_id is not None
        }
        unlinked_stamps = {}
        for stamp in target_stamps:
            if stamp.source_watch_timestamp_id is None:
                unlinked_stamps.setdefault((stamp.name, tuple(_cues_list(stamp))), []).append(stamp)

        copied = 0
        updated_stamps = 0
        for stamp in source_timestamps:
            cues = _cues_list(stamp)
            existing = linked_stamps.get(stamp.id)
            if existing is not None:
                if (
                    existing.name != stamp.name
                    or _cues_list(existing) != cues
                    or existing.end_seconds != stamp.end_seconds
                ):
                    existing.name = stamp.name
                    existing.seconds = cues[0]
                    existing.seconds_cues = cues
                    existing.end_seconds = stamp.end_seconds
                    updated_stamps += 1
                continue
            candidates = unlinked_stamps.get((stamp.name, tuple(cues)))
            if candidates:
                matched = candidates.pop()
                matched.source_watch_timestamp_id = stamp.id
                matched.end_seconds = stamp.end_seconds
                continue
            db.add(
                AzwLyricsVideoTimestamp(
                    video_id=target.id,
                    name=stamp.name,
                    seconds=cues[0],
                    seconds_cues=cues,
                    end_seconds=stamp.end_seconds,
                    source_watch_timestamp_id=stamp.id,
                )
            )
            copied += 1
        db.commit()
    except Exception:
        db.rollback()
        raise
    return YoutubeWatchVideoConvertOut(
        video_id=target.id,
        created=created,
        playlists_linked=len(new_links),
        playlists_removed=len(stale_links),
        timestamps_copied=copied,
        timestamps_updated=updated_stamps,
    )


@router.delete("/{video_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_video(
    video_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        owned = (
            db.query(YoutubeWatchVideo.id)
            .filter(YoutubeWatchVideo.id == video_id, YoutubeWatchVideo.user_id == current_user.id)
            .first()
        )
        if not owned:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video not found")
        db.query(YoutubeWatchVideoTimestamp).filter(
            YoutubeWatchVideoTimestamp.video_id == video_id
        ).delete(synchronize_session=False)
        db.execute(
            youtube_watch_video_playlists.delete().where(
                youtube_watch_video_playlists.c.watch_video_id == video_id
            )
        )
        db.query(YoutubeWatchVideo).filter(YoutubeWatchVideo.id == video_id).delete(
            synchronize_session=False
        )
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise
    return Response(status_code=status.HTTP_204_NO_CONTENT)
