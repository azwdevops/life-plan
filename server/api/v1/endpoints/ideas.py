import uuid

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from api.v1.endpoints.auth import get_current_user
from core.database import get_db
from models.idea import Idea as IdeaModel, IdeaCategory as IdeaCategoryModel, IdeaCategoryLink
from models.user import User
from schemas.idea import (
    IdeaCategoryCreate,
    IdeaCategoryOut,
    IdeaCategoryPatch,
    IdeaCreate,
    IdeaOut,
    IdeaPatch,
    IdeaStoreOut,
)

router = APIRouter()


def _cat_client_id(row: IdeaCategoryModel) -> str:
    return row.client_id[:64]


def _idea_to_out(row: IdeaModel) -> IdeaOut:
    category_ids = [link.category.client_id[:64] for link in row.category_links if link.category]
    return IdeaOut(
        id=row.client_id[:64],
        content=row.content,
        category_ids=category_ids,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def _build_store_out(db: Session, user_id: int) -> IdeaStoreOut:
    cats = (
        db.query(IdeaCategoryModel)
        .filter(IdeaCategoryModel.user_id == user_id)
        .order_by(IdeaCategoryModel.created_at.asc(), IdeaCategoryModel.id.asc())
        .all()
    )
    ideas = (
        db.query(IdeaModel)
        .options(joinedload(IdeaModel.category_links).joinedload(IdeaCategoryLink.category))
        .filter(IdeaModel.user_id == user_id)
        .order_by(IdeaModel.created_at.asc(), IdeaModel.id.asc())
        .all()
    )
    return IdeaStoreOut(
        categories=[IdeaCategoryOut(id=_cat_client_id(c), name=c.name) for c in cats],
        ideas=[_idea_to_out(i) for i in ideas],
    )


def _get_category_for_user(db: Session, user_id: int, client_id: str) -> IdeaCategoryModel:
    cid = client_id[:64]
    row = (
        db.query(IdeaCategoryModel)
        .filter(IdeaCategoryModel.user_id == user_id, IdeaCategoryModel.client_id == cid)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found")
    return row


def _normalized_category_name(name: str) -> str:
    return name.strip().lower()[:256]


def _category_name_taken(
    db: Session, user_id: int, name: str, exclude_category_pk: int | None = None
) -> bool:
    key = _normalized_category_name(name)
    if not key:
        return False
    q = db.query(IdeaCategoryModel.id).filter(
        IdeaCategoryModel.user_id == user_id,
        func.lower(IdeaCategoryModel.name) == key,
    )
    if exclude_category_pk is not None:
        q = q.filter(IdeaCategoryModel.id != exclude_category_pk)
    return q.first() is not None


def _get_idea_for_user(db: Session, user_id: int, client_id: str) -> IdeaModel:
    cid = client_id[:64]
    row = (
        db.query(IdeaModel)
        .options(joinedload(IdeaModel.category_links).joinedload(IdeaCategoryLink.category))
        .filter(IdeaModel.user_id == user_id, IdeaModel.client_id == cid)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Idea not found")
    return row


def _resolve_category_pks(db: Session, user_id: int, category_ids: list[str]) -> list[int]:
    pks: list[int] = []
    for cid in category_ids:
        pks.append(_get_category_for_user(db, user_id, cid).id)
    return pks


def _set_idea_categories(db: Session, idea: IdeaModel, category_pks: list[int]) -> None:
    db.query(IdeaCategoryLink).filter(IdeaCategoryLink.idea_id == idea.id).delete()
    for pk in category_pks:
        db.add(IdeaCategoryLink(idea_id=idea.id, category_id=pk))


@router.get("/", response_model=IdeaStoreOut)
async def get_idea_store(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _build_store_out(db, current_user.id)


@router.post("/categories", response_model=IdeaCategoryOut)
async def create_idea_category(
    body: IdeaCategoryCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    name = body.name.strip()
    if not name:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Name is required")

    # When the caller supplies client_id (offline-created rows syncing up from mobile),
    # this is an upsert: re-syncing the same create never produces a duplicate row.
    existing = None
    if body.client_id:
        cid = body.client_id[:64]
        existing = (
            db.query(IdeaCategoryModel)
            .filter(IdeaCategoryModel.user_id == current_user.id, IdeaCategoryModel.client_id == cid)
            .first()
        )

    if _category_name_taken(db, current_user.id, name, exclude_category_pk=existing.id if existing else None):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="A category with this name already exists"
        )

    if existing:
        existing.name = name[:256]
        db.commit()
        db.refresh(existing)
        return IdeaCategoryOut(id=_cat_client_id(existing), name=existing.name)

    row = IdeaCategoryModel(
        user_id=current_user.id,
        client_id=(body.client_id[:64] if body.client_id else str(uuid.uuid4())[:64]),
        name=name[:256],
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return IdeaCategoryOut(id=_cat_client_id(row), name=row.name)


@router.patch("/categories/{client_id}", response_model=IdeaCategoryOut)
async def patch_idea_category(
    client_id: str,
    body: IdeaCategoryPatch,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = _get_category_for_user(db, current_user.id, client_id)
    name = body.name.strip()
    if not name:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Name is required")
    if _category_name_taken(db, current_user.id, name, exclude_category_pk=row.id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="A category with this name already exists"
        )
    row.name = name[:256]
    db.commit()
    db.refresh(row)
    return IdeaCategoryOut(id=_cat_client_id(row), name=row.name)


@router.delete("/categories/{client_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_idea_category(
    client_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = _get_category_for_user(db, current_user.id, client_id)
    db.delete(row)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/", response_model=IdeaOut)
async def create_idea(
    body: IdeaCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    content = body.content.strip()
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Content is required")
    category_pks = _resolve_category_pks(db, current_user.id, body.category_ids)

    # Same upsert-by-client_id treatment as create_idea_category, for the same reason.
    existing = None
    if body.client_id:
        cid = body.client_id[:64]
        existing = (
            db.query(IdeaModel)
            .filter(IdeaModel.user_id == current_user.id, IdeaModel.client_id == cid)
            .first()
        )

    if existing:
        existing.content = content
        _set_idea_categories(db, existing, category_pks)
        db.commit()
        return _get_idea_for_user(db, current_user.id, existing.client_id)

    row = IdeaModel(
        user_id=current_user.id,
        client_id=(body.client_id[:64] if body.client_id else str(uuid.uuid4())[:64]),
        content=content,
    )
    db.add(row)
    db.flush()
    _set_idea_categories(db, row, category_pks)
    db.commit()
    return _get_idea_for_user(db, current_user.id, row.client_id)


@router.patch("/{client_id}", response_model=IdeaOut)
async def patch_idea(
    client_id: str,
    body: IdeaPatch,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = _get_idea_for_user(db, current_user.id, client_id)
    content = body.content.strip()
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Content is required")
    category_pks = _resolve_category_pks(db, current_user.id, body.category_ids)
    row.content = content
    _set_idea_categories(db, row, category_pks)
    db.commit()
    return _get_idea_for_user(db, current_user.id, row.client_id)


@router.delete("/{client_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_idea(
    client_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = _get_idea_for_user(db, current_user.id, client_id)
    db.delete(row)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
