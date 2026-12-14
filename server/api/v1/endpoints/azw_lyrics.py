from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from api.v1.endpoints.auth import get_current_user
from core.database import get_db
from core.security import verify_password
from models.azw_lyrics import AzwLyricsBlog, AzwLyricsLabel, AzwLyricsLyrics, azw_lyrics_lyrics_labels
from models.azw_lyrics_playlists import AzwLyricsPlaylist, AzwLyricsVideo, AzwLyricsVideoTimestamp
from models.user import User
from schemas.azw_lyrics import (
    AzwLyricsActiveBlogOut,
    AzwLyricsBlogCreate,
    AzwLyricsBlogOut,
    AzwLyricsImportPayload,
    AzwLyricsImportResult,
    AzwLyricsLabelCreate,
    AzwLyricsLabelOut,
    AzwLyricsLabelResetRequest,
    AzwLyricsLabelUpdate,
)

router = APIRouter()


def _slugify(name: str) -> str:
    return name.lower().replace(" ", "-")


@router.get("/blogs", response_model=list[AzwLyricsBlogOut])
def get_blogs(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return db.query(AzwLyricsBlog).order_by(AzwLyricsBlog.name).all()


@router.post("/blogs", response_model=AzwLyricsBlogOut, status_code=status.HTTP_201_CREATED)
def create_blog(
    payload: AzwLyricsBlogCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    existing = db.query(AzwLyricsBlog).filter(AzwLyricsBlog.slug == payload.slug).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Blog with slug '{payload.slug}' already exists")

    blog = AzwLyricsBlog(name=payload.name, slug=payload.slug)
    db.add(blog)
    db.commit()
    db.refresh(blog)
    return blog


@router.put("/blogs/{blog_id}", response_model=AzwLyricsBlogOut)
def update_blog(
    blog_id: int,
    payload: AzwLyricsBlogCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    blog = db.query(AzwLyricsBlog).filter(AzwLyricsBlog.id == blog_id).first()
    if not blog:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Blog not found")

    existing = db.query(AzwLyricsBlog).filter(AzwLyricsBlog.slug == payload.slug, AzwLyricsBlog.id != blog_id).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Blog with slug '{payload.slug}' already exists")

    blog.name = payload.name
    blog.slug = payload.slug
    db.commit()
    db.refresh(blog)
    return blog


@router.get("/blogs/{blog_slug}/active", response_model=AzwLyricsActiveBlogOut)
def get_active_blog(blog_slug: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    blog = db.query(AzwLyricsBlog).filter(AzwLyricsBlog.slug == blog_slug).first()
    if not blog:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Blog not found")

    labels = db.query(AzwLyricsLabel).filter(AzwLyricsLabel.blog_id == blog.id).order_by(AzwLyricsLabel.name).all()
    return {"blog": blog, "labels": labels}


@router.get("/labels", response_model=list[AzwLyricsLabelOut])
def get_labels(
    blog_id: int = Query(...), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    return db.query(AzwLyricsLabel).filter(AzwLyricsLabel.blog_id == blog_id).order_by(AzwLyricsLabel.name).all()


@router.post("/labels", response_model=AzwLyricsLabelOut, status_code=status.HTTP_201_CREATED)
def create_label(
    payload: AzwLyricsLabelCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    blog = db.query(AzwLyricsBlog).filter(AzwLyricsBlog.id == payload.blog_id).first()
    if not blog:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Blog not found")

    existing = (
        db.query(AzwLyricsLabel)
        .filter(AzwLyricsLabel.name == payload.name, AzwLyricsLabel.blog_id == payload.blog_id)
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="A label with this name already exists in this blog"
        )

    label = AzwLyricsLabel(name=payload.name, slug=_slugify(payload.name), blog_id=payload.blog_id)
    db.add(label)
    db.commit()
    db.refresh(label)
    return label


@router.put("/labels/{label_id}", response_model=AzwLyricsLabelOut)
def update_label(
    label_id: int,
    payload: AzwLyricsLabelUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    label = db.query(AzwLyricsLabel).filter(AzwLyricsLabel.id == label_id).first()
    if not label:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Label not found")

    slug = _slugify(payload.name)
    duplicate = (
        db.query(AzwLyricsLabel)
        .filter(
            AzwLyricsLabel.blog_id == label.blog_id,
            AzwLyricsLabel.id != label.id,
            or_(AzwLyricsLabel.name == payload.name, AzwLyricsLabel.slug == slug),
        )
        .first()
    )
    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="A label with this name already exists in this blog"
        )

    label.name = payload.name
    label.slug = slug
    db.commit()
    db.refresh(label)
    return label


@router.delete("/labels/{label_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_label(label_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    label = db.query(AzwLyricsLabel).filter(AzwLyricsLabel.id == label_id).first()
    if not label:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Label not found")

    lyrics_count = (
        db.query(func.count())
        .select_from(azw_lyrics_lyrics_labels)
        .filter(azw_lyrics_lyrics_labels.c.label_id == label_id)
        .scalar()
    )
    if lyrics_count:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Cannot delete this label, it is used by {lyrics_count} "
                f"{'lyric' if lyrics_count == 1 else 'lyrics'}. Remove it from those lyrics first."
            ),
        )

    db.delete(label)
    db.commit()


@router.post("/labels/{label_id}/reset")
def reset_label(
    label_id: int,
    payload: AzwLyricsLabelResetRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not verify_password(payload.password, current_user.hashed_password):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Incorrect password")

    label = db.query(AzwLyricsLabel).filter(AzwLyricsLabel.id == label_id).first()
    if not label:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Label not found")

    result = db.execute(azw_lyrics_lyrics_labels.delete().where(azw_lyrics_lyrics_labels.c.label_id == label_id))
    db.commit()

    removed = result.rowcount
    return {
        "message": f"Label \"{label.name}\" removed from {removed} {'song' if removed == 1 else 'songs'}",
        "removed_count": removed,
    }


@router.post("/import", response_model=AzwLyricsImportResult)
def import_azw_lyrics_data(
    payload: AzwLyricsImportPayload,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.exported_by_email.strip().lower() != current_user.email.strip().lower():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This export was created by a different account than the one you're logged in as.",
        )

    try:
        blog_id_map: dict[int, int] = {}
        for blog_data in payload.blogs:
            blog = AzwLyricsBlog(name=blog_data.name, slug=blog_data.slug)
            db.add(blog)
            db.flush()
            blog_id_map[blog_data.id] = blog.id

        label_id_map: dict[int, int] = {}
        for label_data in payload.labels:
            label = AzwLyricsLabel(
                name=label_data.name,
                slug=label_data.slug,
                blog_id=blog_id_map[label_data.blog_id],
            )
            db.add(label)
            db.flush()
            label_id_map[label_data.id] = label.id

        for lyrics_data in payload.lyrics:
            lyrics = AzwLyricsLyrics(
                title=lyrics_data.title,
                verses=lyrics_data.verses,
                has_chorus=lyrics_data.has_chorus,
                chorus=lyrics_data.chorus,
                beat_number=lyrics_data.beat_number,
                is_published=lyrics_data.is_published,
                suno_lyrics=lyrics_data.suno_lyrics,
                suno_styles=lyrics_data.suno_styles,
                blog_id=blog_id_map[lyrics_data.blog_id],
            )
            if lyrics_data.label_ids:
                lyrics.labels = [
                    db.get(AzwLyricsLabel, label_id_map[old_label_id]) for old_label_id in lyrics_data.label_ids
                ]
            db.add(lyrics)

        video_id_map: dict[int, int] = {}
        for video_data in payload.videos:
            video = AzwLyricsVideo(
                title=video_data.title,
                youtube_url=video_data.youtube_url,
                youtube_id=video_data.youtube_id,
                thumbnail_url=video_data.thumbnail_url,
                description=video_data.description,
                blog_id=blog_id_map[video_data.blog_id],
            )
            db.add(video)
            db.flush()
            video_id_map[video_data.id] = video.id

        for playlist_data in payload.playlists:
            playlist = AzwLyricsPlaylist(
                name=playlist_data.name,
                description=playlist_data.description,
                blog_id=blog_id_map[playlist_data.blog_id],
            )
            if playlist_data.video_ids:
                playlist.videos = [
                    db.get(AzwLyricsVideo, video_id_map[old_video_id]) for old_video_id in playlist_data.video_ids
                ]
            db.add(playlist)

        for timestamp_data in payload.video_timestamps:
            timestamp = AzwLyricsVideoTimestamp(
                video_id=video_id_map[timestamp_data.video_id],
                name=timestamp_data.name,
                seconds=timestamp_data.seconds,
                seconds_cues=timestamp_data.seconds_cues,
            )
            db.add(timestamp)

        db.commit()
    except Exception:
        db.rollback()
        raise

    return AzwLyricsImportResult(
        blogs=len(payload.blogs),
        labels=len(payload.labels),
        lyrics=len(payload.lyrics),
        videos=len(payload.videos),
        playlists=len(payload.playlists),
        video_timestamps=len(payload.video_timestamps),
    )
