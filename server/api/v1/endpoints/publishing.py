from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, load_only, selectinload

from api.v1.endpoints.auth import get_current_user
from core.database import get_db
from models.publishing import (
    PublishingBook,
    PublishingBookPublication,
    PublishingPlatform,
    PublishingVoice,
)
from models.user import User
from schemas.publishing import (
    PublicationOut,
    PublishingBookCreate,
    PublishingBookOut,
    PublishingBookUpdate,
    PublishingPlatformOut,
    PublishingPlatformWrite,
    PublishingVoiceOut,
    PublishingVoiceWrite,
)

router = APIRouter()


def _book_out(book: PublishingBook) -> PublishingBookOut:
    return PublishingBookOut(
        id=book.id,
        title=book.title,
        audio_voice=book.audio_voice,
        publications=[
            PublicationOut(platform_id=p.platform_id, published_on=p.published_on)
            for p in book.publications
        ],
    )


def _get_owned_book(db: Session, user_id: int, book_id: int) -> PublishingBook:
    book = (
        db.query(PublishingBook)
        .options(selectinload(PublishingBook.publications))
        .filter(PublishingBook.id == book_id, PublishingBook.user_id == user_id)
        .first()
    )
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found")
    return book


def _get_owned_platform(db: Session, user_id: int, platform_id: int) -> PublishingPlatform:
    platform = (
        db.query(PublishingPlatform)
        .filter(PublishingPlatform.id == platform_id, PublishingPlatform.user_id == user_id)
        .first()
    )
    if not platform:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Platform not found")
    return platform


def _commit_platform(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="You already have that platform"
        )


@router.get("/platforms", response_model=list[PublishingPlatformOut])
async def list_platforms(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(PublishingPlatform.id, PublishingPlatform.name, PublishingPlatform.weekly_limit)
        .filter(PublishingPlatform.user_id == current_user.id)
        .order_by(func.lower(PublishingPlatform.name))
        .all()
    )
    return [PublishingPlatformOut(id=r.id, name=r.name, weekly_limit=r.weekly_limit) for r in rows]


@router.post("/platforms", response_model=PublishingPlatformOut, status_code=status.HTTP_201_CREATED)
async def create_platform(
    body: PublishingPlatformWrite,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    platform = PublishingPlatform(
        user_id=current_user.id, name=body.name, weekly_limit=body.weekly_limit
    )
    db.add(platform)
    _commit_platform(db)
    return PublishingPlatformOut(
        id=platform.id, name=platform.name, weekly_limit=platform.weekly_limit
    )


@router.patch("/platforms/{platform_id}", response_model=PublishingPlatformOut)
async def update_platform(
    platform_id: int,
    body: PublishingPlatformWrite,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    platform = _get_owned_platform(db, current_user.id, platform_id)
    platform.name = body.name
    platform.weekly_limit = body.weekly_limit
    _commit_platform(db)
    return PublishingPlatformOut(
        id=platform.id, name=platform.name, weekly_limit=platform.weekly_limit
    )


@router.delete("/platforms/{platform_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_platform(
    platform_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    platform = _get_owned_platform(db, current_user.id, platform_id)
    in_use = (
        db.query(PublishingBookPublication.id)
        .filter(PublishingBookPublication.platform_id == platform.id)
        .first()
    )
    if in_use:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Books are marked as published here. Untick them first.",
        )
    db.delete(platform)
    db.commit()


@router.get("/voices", response_model=list[PublishingVoiceOut])
async def list_voices(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(PublishingVoice.id, PublishingVoice.name)
        .filter(PublishingVoice.user_id == current_user.id)
        .order_by(func.lower(PublishingVoice.name))
        .all()
    )
    return [PublishingVoiceOut(id=r.id, name=r.name) for r in rows]


@router.post("/voices", response_model=PublishingVoiceOut, status_code=status.HTTP_201_CREATED)
async def create_voice(
    body: PublishingVoiceWrite,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    voice = PublishingVoice(user_id=current_user.id, name=body.name)
    db.add(voice)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="You already have that voice"
        )
    return PublishingVoiceOut(id=voice.id, name=voice.name)


@router.get("/books", response_model=list[PublishingBookOut])
async def list_books(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    books = (
        db.query(PublishingBook)
        .options(
            load_only(PublishingBook.id, PublishingBook.title, PublishingBook.audio_voice),
            selectinload(PublishingBook.publications).load_only(
                PublishingBookPublication.platform_id,
                PublishingBookPublication.published_on,
            ),
        )
        .filter(PublishingBook.user_id == current_user.id)
        .order_by(func.lower(PublishingBook.title))
        .all()
    )
    return [_book_out(b) for b in books]


@router.post("/books", response_model=PublishingBookOut, status_code=status.HTTP_201_CREATED)
async def create_book(
    body: PublishingBookCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    book = PublishingBook(
        user_id=current_user.id, title=body.title, audio_voice=body.audio_voice
    )
    db.add(book)
    db.commit()
    return PublishingBookOut(
        id=book.id, title=body.title, audio_voice=body.audio_voice, publications=[]
    )


@router.put("/books/{book_id}", response_model=PublishingBookOut)
async def update_book(
    book_id: int,
    body: PublishingBookUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    book = _get_owned_book(db, current_user.id, book_id)
    wanted = {p.platform_id: p.published_on for p in body.publications}
    if wanted:
        owned = (
            db.query(func.count(PublishingPlatform.id))
            .filter(
                PublishingPlatform.user_id == current_user.id,
                PublishingPlatform.id.in_(wanted),
            )
            .scalar()
        )
        if owned != len(wanted):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Platform not found"
            )

    book.title = body.title
    book.audio_voice = body.audio_voice
    existing = {p.platform_id: p for p in book.publications}
    for platform_id, publication in existing.items():
        if platform_id not in wanted:
            book.publications.remove(publication)
    for platform_id, published_on in wanted.items():
        if platform_id in existing:
            existing[platform_id].published_on = published_on
        else:
            book.publications.append(
                PublishingBookPublication(platform_id=platform_id, published_on=published_on)
            )
    result = _book_out(book)
    db.commit()
    return result


@router.delete("/books/{book_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_book(
    book_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.delete(_get_owned_book(db, current_user.id, book_id))
    db.commit()
