import uuid

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from api.v1.endpoints.auth import get_current_user
from core.database import get_db
from models.low_energy_item import LowEnergyItem as LowEnergyItemModel
from models.user import User
from schemas.low_energy_item import (
    LowEnergyItemCreate,
    LowEnergyItemListOut,
    LowEnergyItemOut,
    LowEnergyItemPatch,
)

router = APIRouter()


def _to_out(row: LowEnergyItemModel) -> LowEnergyItemOut:
    return LowEnergyItemOut(id=row.client_id[:64], text=row.text, created_at=row.created_at)


def _get_item_for_user(db: Session, user_id: int, client_id: str) -> LowEnergyItemModel:
    cid = client_id[:64]
    row = (
        db.query(LowEnergyItemModel)
        .filter(LowEnergyItemModel.user_id == user_id, LowEnergyItemModel.client_id == cid)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Item not found")
    return row


@router.get("/", response_model=LowEnergyItemListOut)
async def list_low_energy_items(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(LowEnergyItemModel)
        .filter(LowEnergyItemModel.user_id == current_user.id)
        .order_by(LowEnergyItemModel.created_at.asc(), LowEnergyItemModel.id.asc())
        .all()
    )
    return LowEnergyItemListOut(items=[_to_out(r) for r in rows])


@router.post("/", response_model=LowEnergyItemOut)
async def create_low_energy_item(
    body: LowEnergyItemCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    text = body.text.strip()
    if not text:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Text is required")
    row = LowEnergyItemModel(
        user_id=current_user.id,
        client_id=str(uuid.uuid4())[:64],
        text=text[:512],
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _to_out(row)


@router.patch("/{client_id}", response_model=LowEnergyItemOut)
async def patch_low_energy_item(
    client_id: str,
    body: LowEnergyItemPatch,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = _get_item_for_user(db, current_user.id, client_id)
    text = body.text.strip()
    if not text:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Text is required")
    row.text = text[:512]
    db.commit()
    db.refresh(row)
    return _to_out(row)


@router.delete("/{client_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_low_energy_item(
    client_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = _get_item_for_user(db, current_user.id, client_id)
    db.delete(row)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
