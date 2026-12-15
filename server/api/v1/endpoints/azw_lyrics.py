import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, selectinload

from api.v1.endpoints.auth import get_current_user
from core.database import get_db
from core.security import verify_password
from core.utils_azw_lyrics_scraper import extract_lyrics_title_and_labels
from models.azw_lyrics import AzwLyricsBlog, AzwLyricsLabel, AzwLyricsLyrics, azw_lyrics_lyrics_labels
from models.azw_lyrics_playlists import (
    AzwLyricsPlaylist,
    AzwLyricsVideo,
    AzwLyricsVideoTimestamp,
    azw_lyrics_playlist_videos,
)
from models.user import User
from schemas.azw_lyrics import (
    AzwLyricsActiveBlogOut,
    AzwLyricsBlogCreate,
    AzwLyricsBlogDeleteRequest,
    AzwLyricsBlogOut,
    AzwLyricsBulkAddLabelRequest,
    AzwLyricsBulkPublishRequest,
    AzwLyricsLabelCreate,
    AzwLyricsLabelOut,
    AzwLyricsLabelResetRequest,
    AzwLyricsLabelUpdate,
    AzwLyricsLyricsCreate,
    AzwLyricsLyricsIdTitleOut,
    AzwLyricsLyricsOut,
    AzwLyricsLyricsTitleOut,
    AzwLyricsLyricsUpdate,
    AzwLyricsScrapeRequest,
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


@router.delete("/blogs/{blog_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_blog(
    blog_id: int,
    payload: AzwLyricsBlogDeleteRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not verify_password(payload.password, current_user.hashed_password):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Incorrect password")

    blog = db.query(AzwLyricsBlog).filter(AzwLyricsBlog.id == blog_id).first()
    if not blog:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Blog not found")

    try:
        label_ids = [row.id for row in db.query(AzwLyricsLabel.id).filter(AzwLyricsLabel.blog_id == blog_id).all()]
        lyrics_ids = [row.id for row in db.query(AzwLyricsLyrics.id).filter(AzwLyricsLyrics.blog_id == blog_id).all()]
        video_ids = [row.id for row in db.query(AzwLyricsVideo.id).filter(AzwLyricsVideo.blog_id == blog_id).all()]
        playlist_ids = [
            row.id for row in db.query(AzwLyricsPlaylist.id).filter(AzwLyricsPlaylist.blog_id == blog_id).all()
        ]

        if lyrics_ids or label_ids:
            db.execute(
                azw_lyrics_lyrics_labels.delete().where(
                    or_(
                        azw_lyrics_lyrics_labels.c.lyrics_id.in_(lyrics_ids),
                        azw_lyrics_lyrics_labels.c.label_id.in_(label_ids),
                    )
                )
            )
        if playlist_ids or video_ids:
            db.execute(
                azw_lyrics_playlist_videos.delete().where(
                    or_(
                        azw_lyrics_playlist_videos.c.playlist_id.in_(playlist_ids),
                        azw_lyrics_playlist_videos.c.video_id.in_(video_ids),
                    )
                )
            )
        if video_ids:
            db.query(AzwLyricsVideoTimestamp).filter(AzwLyricsVideoTimestamp.video_id.in_(video_ids)).delete(
                synchronize_session=False
            )

        db.query(AzwLyricsLyrics).filter(AzwLyricsLyrics.blog_id == blog_id).delete(synchronize_session=False)
        db.query(AzwLyricsVideo).filter(AzwLyricsVideo.blog_id == blog_id).delete(synchronize_session=False)
        db.query(AzwLyricsPlaylist).filter(AzwLyricsPlaylist.blog_id == blog_id).delete(synchronize_session=False)
        db.query(AzwLyricsLabel).filter(AzwLyricsLabel.blog_id == blog_id).delete(synchronize_session=False)
        db.delete(blog)
        db.commit()
    except Exception:
        db.rollback()
        raise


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


@router.get("/labels/{label_id}/lyrics", response_model=list[AzwLyricsLyricsOut])
def get_label_lyrics(label_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    label = db.query(AzwLyricsLabel).filter(AzwLyricsLabel.id == label_id).first()
    if not label:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Label not found")

    return (
        db.query(AzwLyricsLyrics)
        .filter(AzwLyricsLyrics.labels.any(AzwLyricsLabel.id == label_id))
        .options(selectinload(AzwLyricsLyrics.labels))
        .order_by(AzwLyricsLyrics.title)
        .all()
    )


@router.get("/labels/{label_id}/lyrics-titles", response_model=list[AzwLyricsLyricsIdTitleOut])
def get_label_lyrics_titles(
    label_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    label = db.query(AzwLyricsLabel).filter(AzwLyricsLabel.id == label_id).first()
    if not label:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Label not found")

    return (
        db.query(AzwLyricsLyrics)
        .filter(AzwLyricsLyrics.labels.any(AzwLyricsLabel.id == label_id))
        .order_by(AzwLyricsLyrics.title)
        .all()
    )


@router.get("/blogs/{blog_id}/drafts", response_model=list[AzwLyricsLyricsOut])
def get_blog_drafts(blog_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return (
        db.query(AzwLyricsLyrics)
        .filter(AzwLyricsLyrics.blog_id == blog_id, AzwLyricsLyrics.is_published.is_(False))
        .options(selectinload(AzwLyricsLyrics.labels))
        .order_by(AzwLyricsLyrics.title)
        .all()
    )


@router.get("/blogs/{blog_id}/recordings", response_model=list[AzwLyricsLyricsOut])
def get_blog_recordings(blog_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return (
        db.query(AzwLyricsLyrics)
        .filter(
            AzwLyricsLyrics.blog_id == blog_id,
            AzwLyricsLyrics.labels.any(func.lower(AzwLyricsLabel.name) == "suno"),
        )
        .options(selectinload(AzwLyricsLyrics.labels))
        .order_by(AzwLyricsLyrics.title)
        .all()
    )


@router.get("/blogs/{blog_id}/lyrics-titles", response_model=list[AzwLyricsLyricsTitleOut])
def get_blog_lyrics_titles(blog_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return db.query(AzwLyricsLyrics).filter(AzwLyricsLyrics.blog_id == blog_id).order_by(AzwLyricsLyrics.title).all()


@router.get("/lyrics/search", response_model=list[AzwLyricsLyricsOut])
def search_lyrics(
    blog_id: int = Query(...),
    q: str = Query(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    search_term = q.strip()
    if not search_term:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Search term is required")

    pattern = f"%{search_term}%"
    return (
        db.query(AzwLyricsLyrics)
        .filter(
            AzwLyricsLyrics.blog_id == blog_id,
            or_(
                AzwLyricsLyrics.title.ilike(pattern),
                AzwLyricsLyrics.verses.ilike(pattern),
                AzwLyricsLyrics.chorus.ilike(pattern),
            ),
        )
        .options(selectinload(AzwLyricsLyrics.labels))
        .order_by(AzwLyricsLyrics.title)
        .all()
    )


@router.put("/lyrics/bulk-publish-status")
def bulk_update_lyrics_publish_status(
    payload: AzwLyricsBulkPublishRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    updated = (
        db.query(AzwLyricsLyrics)
        .filter(AzwLyricsLyrics.id.in_(payload.lyrics_ids))
        .update({AzwLyricsLyrics.is_published: payload.is_published}, synchronize_session=False)
    )
    db.commit()
    return {"message": "Lyrics publish status updated successfully", "updated_count": updated}


@router.put("/lyrics/bulk-add-label")
def bulk_add_label_to_lyrics(
    payload: AzwLyricsBulkAddLabelRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    label = db.query(AzwLyricsLabel).filter(AzwLyricsLabel.id == payload.label_id).first()
    if not label:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Label not found")

    target_lyrics = (
        db.query(AzwLyricsLyrics)
        .filter(AzwLyricsLyrics.id.in_(payload.lyrics_ids), AzwLyricsLyrics.blog_id == label.blog_id)
        .options(selectinload(AzwLyricsLyrics.labels))
        .all()
    )
    if not target_lyrics:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No matching lyrics found for this label's blog")

    try:
        added_count = 0
        already_count = 0
        for lyrics in target_lyrics:
            if any(existing.id == label.id for existing in lyrics.labels):
                already_count += 1
                continue
            lyrics.labels.append(label)
            added_count += 1
            if payload.beat_number:
                lyrics.beat_number = payload.beat_number
        db.commit()
    except Exception:
        db.rollback()
        raise

    message = f"Label \"{label.name}\" added to {added_count} {'song' if added_count == 1 else 'songs'}"
    if already_count:
        message += f" ({already_count} already had it)"
    return {"message": message, "added_count": added_count}


@router.get("/lyrics/{lyrics_id}", response_model=AzwLyricsLyricsOut)
def get_lyrics(lyrics_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    lyrics = (
        db.query(AzwLyricsLyrics)
        .filter(AzwLyricsLyrics.id == lyrics_id)
        .options(selectinload(AzwLyricsLyrics.labels))
        .first()
    )
    if not lyrics:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lyrics not found")
    return lyrics


@router.post("/lyrics", response_model=AzwLyricsLyricsOut, status_code=status.HTTP_201_CREATED)
def create_lyrics(
    payload: AzwLyricsLyricsCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    blog = db.query(AzwLyricsBlog).filter(AzwLyricsBlog.id == payload.blog_id).first()
    if not blog:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Blog not found")

    labels = db.query(AzwLyricsLabel).filter(AzwLyricsLabel.id.in_(payload.label_ids)).all()

    lyrics = AzwLyricsLyrics(
        title=payload.title,
        verses=payload.verses,
        has_chorus=payload.has_chorus,
        chorus=payload.chorus if payload.has_chorus else "",
        beat_number=payload.beat_number,
        blog_id=payload.blog_id,
        labels=labels,
        is_published=payload.is_published,
        suno_lyrics=payload.suno_lyrics,
        suno_styles=payload.suno_styles,
    )
    db.add(lyrics)
    db.commit()
    db.refresh(lyrics)
    return lyrics


@router.post("/lyrics/scrape", response_model=AzwLyricsLyricsOut, status_code=status.HTTP_201_CREATED)
def scrape_lyrics(
    payload: AzwLyricsScrapeRequest, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    blog = db.query(AzwLyricsBlog).filter(AzwLyricsBlog.id == payload.blog_id).first()
    if not blog:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Blog not found")

    try:
        scraped = extract_lyrics_title_and_labels(payload.url)
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Failed to fetch URL: {exc}")
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Error processing content: {exc}")

    if not scraped["lyrics"]:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No lyrics content found on the page")

    try:
        labels_to_add = []
        for label_name in scraped["labels"]:
            label_name = label_name.strip()
            if not label_name:
                continue
            existing_label = (
                db.query(AzwLyricsLabel)
                .filter(AzwLyricsLabel.name == label_name, AzwLyricsLabel.blog_id == payload.blog_id)
                .first()
            )
            if existing_label:
                labels_to_add.append(existing_label)
            else:
                new_label = AzwLyricsLabel(name=label_name, slug=_slugify(label_name), blog_id=payload.blog_id)
                db.add(new_label)
                db.flush()
                labels_to_add.append(new_label)

        lyrics = AzwLyricsLyrics(
            title=scraped["title"],
            verses=scraped["lyrics"],
            has_chorus=True,
            chorus="",
            beat_number=None,
            blog_id=payload.blog_id,
            labels=labels_to_add,
            is_published=False,
        )
        db.add(lyrics)
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(lyrics)
    return lyrics


@router.put("/lyrics/{lyrics_id}", response_model=AzwLyricsLyricsOut)
def update_lyrics(
    lyrics_id: int,
    payload: AzwLyricsLyricsUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    lyrics = (
        db.query(AzwLyricsLyrics)
        .filter(AzwLyricsLyrics.id == lyrics_id)
        .options(selectinload(AzwLyricsLyrics.labels))
        .first()
    )
    if not lyrics:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lyrics not found")

    blog = db.query(AzwLyricsBlog).filter(AzwLyricsBlog.id == payload.blog_id).first()
    if not blog:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Blog not found")

    labels = db.query(AzwLyricsLabel).filter(AzwLyricsLabel.id.in_(payload.label_ids)).all()

    lyrics.title = payload.title
    lyrics.verses = payload.verses
    lyrics.has_chorus = payload.has_chorus
    lyrics.chorus = payload.chorus if payload.has_chorus else ""
    lyrics.beat_number = payload.beat_number
    lyrics.blog_id = payload.blog_id
    lyrics.labels = labels
    lyrics.is_published = payload.is_published
    lyrics.suno_lyrics = payload.suno_lyrics
    lyrics.suno_styles = payload.suno_styles
    db.commit()
    db.refresh(lyrics)
    return lyrics
