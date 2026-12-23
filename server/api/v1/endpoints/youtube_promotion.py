from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

import youtube_api
from api.v1.endpoints.auth import get_current_user
from api.v1.endpoints.youtube import _ensure_fresh_access_token, _get_owned_channel
from core.database import get_db
from models.user import User
from models.youtube_channel import YoutubeAccount, YoutubeChannel
from models.youtube_promotion import (
    YoutubeExternalChannel,
    YoutubePromotion,
    YoutubePromotionType,
    YoutubeVideo,
)
from schemas.youtube_promotion import (
    PromotedInOut,
    PromotedInSourceOut,
    PromotionCreate,
    PromotionOut,
    PromotionTargetOut,
    PromotionTypeCreate,
    PromotionTypeOut,
    PromotionTypeUpdate,
    VideoPromotionsOut,
    YoutubeVideoBriefOut,
    YoutubeVideoOut,
    YoutubeVideoSyncOut,
)

router = APIRouter()


def _video_url(youtube_video_id: str) -> str:
    return f"https://www.youtube.com/watch?v={youtube_video_id}"


def _channel_url(youtube_channel_id: str) -> str:
    return f"https://www.youtube.com/channel/{youtube_channel_id}"


def _parse_dt(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


def _video_channel_title(video: YoutubeVideo) -> Optional[str]:
    if video.channel is not None:
        return video.channel.display_name or video.channel.title
    return video.external_channel_title


def _owned_video(db: Session, user: User, video_id: int) -> YoutubeVideo:
    video = (
        db.query(YoutubeVideo)
        .filter(YoutubeVideo.id == video_id, YoutubeVideo.user_id == user.id)
        .first()
    )
    if not video:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video not found")
    return video


def _owned_type(db: Session, user: User, type_id: int) -> YoutubePromotionType:
    ptype = (
        db.query(YoutubePromotionType)
        .filter(YoutubePromotionType.id == type_id, YoutubePromotionType.user_id == user.id)
        .first()
    )
    if not ptype:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Promotion type not found")
    return ptype


def _any_access_token(db: Session, user: User) -> str:
    account = (
        db.query(YoutubeAccount)
        .filter(YoutubeAccount.user_id == user.id)
        .order_by(YoutubeAccount.id)
        .first()
    )
    if not account:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Connect a YouTube account first to look up external items",
        )
    return _ensure_fresh_access_token(db, account)


def _target_out(p: YoutubePromotion) -> PromotionTargetOut:
    if p.target_video is not None:
        v = p.target_video
        return PromotionTargetOut(
            kind="video",
            id=v.id,
            youtube_id=v.youtube_video_id,
            title=v.title,
            thumbnail_url=v.thumbnail_url,
            subtitle=_video_channel_title(v),
            url=_video_url(v.youtube_video_id),
        )
    if p.target_channel is not None:
        c = p.target_channel
        return PromotionTargetOut(
            kind="channel",
            id=c.id,
            youtube_id=c.youtube_channel_id,
            title=c.display_name or c.title,
            thumbnail_url=c.thumbnail_url,
            subtitle=c.title if c.display_name and c.display_name != c.title else None,
            url=_channel_url(c.youtube_channel_id),
        )
    e = p.target_external_channel
    return PromotionTargetOut(
        kind="external_channel",
        id=e.id,
        youtube_id=e.youtube_channel_id,
        title=e.title,
        thumbnail_url=e.thumbnail_url,
        subtitle="External channel",
        url=_channel_url(e.youtube_channel_id),
    )


def _promotion_out(p: YoutubePromotion) -> PromotionOut:
    return PromotionOut(id=p.id, type_id=p.type_id, type_name=p.type.name, target=_target_out(p))


def _promoted_in_out(p: YoutubePromotion) -> PromotedInOut:
    s = p.source_video
    return PromotedInOut(
        id=p.id,
        type_id=p.type_id,
        type_name=p.type.name,
        source_video=PromotedInSourceOut(
            id=s.id,
            youtube_video_id=s.youtube_video_id,
            title=s.title,
            thumbnail_url=s.thumbnail_url,
            channel_title=_video_channel_title(s),
            url=_video_url(s.youtube_video_id),
        ),
    )


def _target_options():
    return (
        joinedload(YoutubePromotion.type).load_only(YoutubePromotionType.name),
        joinedload(YoutubePromotion.target_video)
        .load_only(
            YoutubeVideo.youtube_video_id,
            YoutubeVideo.title,
            YoutubeVideo.thumbnail_url,
            YoutubeVideo.external_channel_title,
        )
        .joinedload(YoutubeVideo.channel)
        .load_only(YoutubeChannel.title, YoutubeChannel.display_name),
        joinedload(YoutubePromotion.target_channel).load_only(
            YoutubeChannel.youtube_channel_id,
            YoutubeChannel.title,
            YoutubeChannel.display_name,
            YoutubeChannel.thumbnail_url,
        ),
        joinedload(YoutubePromotion.target_external_channel).load_only(
            YoutubeExternalChannel.youtube_channel_id,
            YoutubeExternalChannel.title,
            YoutubeExternalChannel.thumbnail_url,
        ),
    )


def _source_options():
    return (
        joinedload(YoutubePromotion.type).load_only(YoutubePromotionType.name),
        joinedload(YoutubePromotion.source_video)
        .load_only(
            YoutubeVideo.youtube_video_id,
            YoutubeVideo.title,
            YoutubeVideo.thumbnail_url,
            YoutubeVideo.external_channel_title,
        )
        .joinedload(YoutubeVideo.channel)
        .load_only(YoutubeChannel.title, YoutubeChannel.display_name),
    )


@router.post("/channels/{channel_id}/videos/sync", response_model=YoutubeVideoSyncOut)
async def sync_channel_videos(
    channel_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    channel = _get_owned_channel(db, current_user, channel_id)
    access_token = _ensure_fresh_access_token(db, channel.account)
    try:
        remote = youtube_api.list_channel_uploads(access_token, channel.youtube_channel_id)
    except youtube_api.YoutubeApiError as e:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(e))

    unique = {r["video_id"]: r for r in remote}
    added = 0
    updated = 0

    view_counts: dict[str, int] = {}
    views_28: Optional[dict[str, int]] = None
    if unique:
        try:
            view_counts = youtube_api.get_video_view_counts(access_token, list(unique))
        except youtube_api.YoutubeApiError:
            view_counts = {}
        views_28 = youtube_api.get_video_views_last_28_days(
            access_token, channel.youtube_channel_id, list(unique)
        )
    stats_time = datetime.now(timezone.utc)

    try:
        existing: dict[str, YoutubeVideo] = {}
        if unique:
            rows = (
                db.query(YoutubeVideo)
                .filter(
                    YoutubeVideo.user_id == current_user.id,
                    YoutubeVideo.youtube_video_id.in_(list(unique)),
                )
                .all()
            )
            existing = {r.youtube_video_id: r for r in rows}
        for video_id, item in unique.items():
            published_at = _parse_dt(item.get("published_at"))
            row = existing.get(video_id)
            if row is None:
                db.add(
                    YoutubeVideo(
                        user_id=current_user.id,
                        channel_id=channel.id,
                        youtube_video_id=video_id,
                        title=item["title"][:500],
                        thumbnail_url=item.get("thumbnail_url"),
                        published_at=published_at,
                        view_count=view_counts.get(video_id),
                        views_last_28_days=(views_28.get(video_id, 0) if views_28 is not None else None),
                        stats_synced_at=stats_time,
                    )
                )
                added += 1
                continue
            if video_id in view_counts:
                row.view_count = view_counts[video_id]
            if views_28 is not None:
                row.views_last_28_days = views_28.get(video_id, 0)
            row.stats_synced_at = stats_time
            changed = False
            if row.channel_id != channel.id:
                row.channel_id = channel.id
                row.external_channel_title = None
                changed = True
            if row.title != item["title"][:500]:
                row.title = item["title"][:500]
                changed = True
            if item.get("thumbnail_url") and row.thumbnail_url != item["thumbnail_url"]:
                row.thumbnail_url = item["thumbnail_url"]
                changed = True
            if published_at and row.published_at != published_at:
                row.published_at = published_at
                changed = True
            if changed:
                updated += 1
        db.commit()
    except Exception:
        db.rollback()
        raise

    total = (
        db.query(func.count(YoutubeVideo.id))
        .filter(YoutubeVideo.user_id == current_user.id, YoutubeVideo.channel_id == channel.id)
        .scalar()
    )
    return YoutubeVideoSyncOut(
        added=added,
        updated=updated,
        total=total or 0,
        last_28_days_available=views_28 is not None,
    )


@router.get("/channels/{channel_id}/videos", response_model=list[YoutubeVideoOut])
async def list_channel_videos(
    channel_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    channel = _get_owned_channel(db, current_user, channel_id)
    promotes_sq = (
        db.query(
            YoutubePromotion.source_video_id.label("video_id"),
            func.count(YoutubePromotion.id).label("n"),
        )
        .group_by(YoutubePromotion.source_video_id)
        .subquery()
    )
    promoted_sq = (
        db.query(
            YoutubePromotion.target_video_id.label("video_id"),
            func.count(YoutubePromotion.id).label("n"),
        )
        .filter(YoutubePromotion.target_video_id.isnot(None))
        .group_by(YoutubePromotion.target_video_id)
        .subquery()
    )
    rows = (
        db.query(
            YoutubeVideo.id,
            YoutubeVideo.youtube_video_id,
            YoutubeVideo.title,
            YoutubeVideo.thumbnail_url,
            YoutubeVideo.published_at,
            YoutubeVideo.view_count,
            YoutubeVideo.views_last_28_days,
            YoutubeVideo.stats_synced_at,
            func.coalesce(promotes_sq.c.n, 0),
            func.coalesce(promoted_sq.c.n, 0),
        )
        .outerjoin(promotes_sq, promotes_sq.c.video_id == YoutubeVideo.id)
        .outerjoin(promoted_sq, promoted_sq.c.video_id == YoutubeVideo.id)
        .filter(YoutubeVideo.user_id == current_user.id, YoutubeVideo.channel_id == channel.id)
        .order_by(YoutubeVideo.published_at.desc().nullslast(), YoutubeVideo.id.desc())
        .all()
    )
    return [
        YoutubeVideoOut(
            id=r[0],
            youtube_video_id=r[1],
            title=r[2],
            thumbnail_url=r[3],
            published_at=r[4],
            url=_video_url(r[1]),
            view_count=r[5],
            views_last_28_days=r[6],
            stats_synced_at=r[7],
            promotes_count=r[8],
            promoted_in_count=r[9],
        )
        for r in rows
    ]


@router.get("/videos", response_model=list[YoutubeVideoBriefOut])
async def list_all_videos(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(
            YoutubeVideo.id,
            YoutubeVideo.youtube_video_id,
            YoutubeVideo.title,
            YoutubeVideo.channel_id,
            func.coalesce(
                YoutubeChannel.display_name,
                YoutubeChannel.title,
                YoutubeVideo.external_channel_title,
            ),
        )
        .outerjoin(YoutubeChannel, YoutubeChannel.id == YoutubeVideo.channel_id)
        .filter(YoutubeVideo.user_id == current_user.id)
        .order_by(YoutubeVideo.published_at.desc().nullslast(), YoutubeVideo.id.desc())
        .all()
    )
    return [
        YoutubeVideoBriefOut(
            id=r[0], youtube_video_id=r[1], title=r[2], channel_id=r[3], channel_title=r[4]
        )
        for r in rows
    ]


@router.get("/videos/{video_id}/promotions", response_model=VideoPromotionsOut)
async def get_video_promotions(
    video_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    video = _owned_video(db, current_user, video_id)
    promotes = (
        db.query(YoutubePromotion)
        .options(*_target_options())
        .filter(YoutubePromotion.source_video_id == video.id)
        .order_by(YoutubePromotion.id)
        .all()
    )
    promoted_in = (
        db.query(YoutubePromotion)
        .options(*_source_options())
        .filter(YoutubePromotion.target_video_id == video.id)
        .order_by(YoutubePromotion.id)
        .all()
    )
    return VideoPromotionsOut(
        promotes=[_promotion_out(p) for p in promotes],
        promoted_in=[_promoted_in_out(p) for p in promoted_in],
    )


@router.get("/channels/{channel_id}/promoted-in", response_model=list[PromotedInOut])
async def get_channel_promoted_in(
    channel_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    channel = _get_owned_channel(db, current_user, channel_id)
    rows = (
        db.query(YoutubePromotion)
        .options(*_source_options())
        .join(YoutubeVideo, YoutubeVideo.id == YoutubePromotion.source_video_id)
        .filter(
            YoutubePromotion.target_channel_id == channel.id,
            YoutubeVideo.user_id == current_user.id,
        )
        .order_by(YoutubePromotion.id)
        .all()
    )
    return [_promoted_in_out(p) for p in rows]


def _resolve_url_target(db: Session, user: User, source: YoutubeVideo, url: str) -> dict:
    parsed = youtube_api.parse_youtube_url(url)
    if not parsed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Couldn't recognise that as a YouTube video or channel link",
        )
    kind, ident = parsed
    access_token = _any_access_token(db, user)
    try:
        if kind == "video":
            existing = (
                db.query(YoutubeVideo)
                .filter(YoutubeVideo.user_id == user.id, YoutubeVideo.youtube_video_id == ident)
                .first()
            )
            if existing is None:
                info = youtube_api.get_videos(access_token, [ident]).get(ident)
                if not info:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND, detail="Video not found on YouTube"
                    )
                existing = YoutubeVideo(
                    user_id=user.id,
                    channel_id=None,
                    youtube_video_id=ident,
                    title=info["title"][:500],
                    thumbnail_url=info.get("thumbnail_url"),
                    published_at=_parse_dt(info.get("published_at")),
                    external_channel_title=(info.get("channel_title") or None),
                )
                db.add(existing)
                db.flush()
            if existing.id == source.id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="A video can't promote itself",
                )
            return {"target_video_id": existing.id}

        if kind == "handle":
            remote = youtube_api.get_channel_by_handle(access_token, ident)
        else:
            remote = youtube_api.get_channel(access_token, ident)
    except youtube_api.YoutubeApiError as e:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(e))

    if not remote:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Channel not found on YouTube")
    youtube_channel_id = remote["id"]
    linked = (
        db.query(YoutubeChannel)
        .join(YoutubeAccount, YoutubeAccount.id == YoutubeChannel.account_id)
        .filter(
            YoutubeAccount.user_id == user.id,
            YoutubeChannel.youtube_channel_id == youtube_channel_id,
        )
        .first()
    )
    if linked:
        return {"target_channel_id": linked.id}
    external = (
        db.query(YoutubeExternalChannel)
        .filter(
            YoutubeExternalChannel.user_id == user.id,
            YoutubeExternalChannel.youtube_channel_id == youtube_channel_id,
        )
        .first()
    )
    if external is None:
        snippet = remote.get("snippet", {})
        external = YoutubeExternalChannel(
            user_id=user.id,
            youtube_channel_id=youtube_channel_id,
            title=(snippet.get("title") or youtube_channel_id)[:255],
            thumbnail_url=youtube_api.pick_thumbnail(snippet),
        )
        db.add(external)
        db.flush()
    return {"target_external_channel_id": external.id}


@router.post("/promotions", response_model=PromotionOut, status_code=status.HTTP_201_CREATED)
async def create_promotion(
    payload: PromotionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    source = _owned_video(db, current_user, payload.source_video_id)
    ptype = _owned_type(db, current_user, payload.type_id)
    try:
        if payload.target_video_id is not None:
            target = _owned_video(db, current_user, payload.target_video_id)
            if target.id == source.id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST, detail="A video can't promote itself"
                )
            target_cols = {"target_video_id": target.id}
        elif payload.target_channel_id is not None:
            channel = _get_owned_channel(db, current_user, payload.target_channel_id)
            target_cols = {"target_channel_id": channel.id}
        else:
            target_cols = _resolve_url_target(db, current_user, source, payload.target_url or "")

        duplicate = (
            db.query(YoutubePromotion.id)
            .filter(
                YoutubePromotion.source_video_id == source.id,
                YoutubePromotion.type_id == ptype.id,
                *[getattr(YoutubePromotion, col) == val for col, val in target_cols.items()],
            )
            .first()
        )
        if duplicate:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This promotion is already recorded",
            )
        promotion = YoutubePromotion(source_video_id=source.id, type_id=ptype.id, **target_cols)
        db.add(promotion)
        db.commit()
        promotion_id = promotion.id
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="This promotion is already recorded"
        )
    except Exception:
        db.rollback()
        raise

    loaded = (
        db.query(YoutubePromotion)
        .options(*_target_options())
        .filter(YoutubePromotion.id == promotion_id)
        .one()
    )
    return _promotion_out(loaded)


@router.delete("/promotions/{promotion_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_promotion(
    promotion_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    promotion = (
        db.query(YoutubePromotion)
        .join(YoutubeVideo, YoutubeVideo.id == YoutubePromotion.source_video_id)
        .filter(YoutubePromotion.id == promotion_id, YoutubeVideo.user_id == current_user.id)
        .first()
    )
    if not promotion:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Promotion not found")
    try:
        db.delete(promotion)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return None


@router.get("/promotion-types", response_model=list[PromotionTypeOut])
async def list_promotion_types(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(
            YoutubePromotionType.id,
            YoutubePromotionType.name,
            func.count(YoutubePromotion.id),
        )
        .outerjoin(YoutubePromotion, YoutubePromotion.type_id == YoutubePromotionType.id)
        .filter(YoutubePromotionType.user_id == current_user.id)
        .group_by(YoutubePromotionType.id, YoutubePromotionType.name)
        .order_by(func.lower(YoutubePromotionType.name))
        .all()
    )
    return [PromotionTypeOut(id=r[0], name=r[1], usage_count=r[2]) for r in rows]


def _assert_type_name_free(
    db: Session, user: User, name: str, exclude_id: Optional[int] = None
) -> None:
    q = db.query(YoutubePromotionType.id).filter(
        YoutubePromotionType.user_id == user.id,
        func.lower(YoutubePromotionType.name) == name.lower(),
    )
    if exclude_id is not None:
        q = q.filter(YoutubePromotionType.id != exclude_id)
    if q.first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="A promotion type with that name exists"
        )


@router.post(
    "/promotion-types", response_model=PromotionTypeOut, status_code=status.HTTP_201_CREATED
)
async def create_promotion_type(
    payload: PromotionTypeCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _assert_type_name_free(db, current_user, payload.name)
    try:
        ptype = YoutubePromotionType(user_id=current_user.id, name=payload.name)
        db.add(ptype)
        db.commit()
        db.refresh(ptype)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="A promotion type with that name exists"
        )
    except Exception:
        db.rollback()
        raise
    return PromotionTypeOut(id=ptype.id, name=ptype.name, usage_count=0)


@router.patch("/promotion-types/{type_id}", response_model=PromotionTypeOut)
async def update_promotion_type(
    type_id: int,
    payload: PromotionTypeUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ptype = _owned_type(db, current_user, type_id)
    _assert_type_name_free(db, current_user, payload.name, exclude_id=ptype.id)
    try:
        ptype.name = payload.name
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="A promotion type with that name exists"
        )
    except Exception:
        db.rollback()
        raise
    usage = (
        db.query(func.count(YoutubePromotion.id))
        .filter(YoutubePromotion.type_id == ptype.id)
        .scalar()
    )
    return PromotionTypeOut(id=ptype.id, name=ptype.name, usage_count=usage or 0)


@router.delete("/promotion-types/{type_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_promotion_type(
    type_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ptype = _owned_type(db, current_user, type_id)
    in_use = (
        db.query(YoutubePromotion.id).filter(YoutubePromotion.type_id == ptype.id).first()
    )
    if in_use:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This type is used by existing promotions",
        )
    try:
        db.delete(ptype)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return None
