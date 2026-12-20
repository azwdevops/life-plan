from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, Field

PendingWorkStatus = Literal["pending", "ongoing", "completed"]


class PendingWorkCategoryOut(BaseModel):
    id: str
    name: str


class PendingWorkItemOut(BaseModel):
    id: str
    category_id: str
    title: str
    status: PendingWorkStatus
    created_at: datetime
    ongoing_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    duration_days: Optional[int] = None


class PendingWorkStoreOut(BaseModel):
    v: int = 1
    categories: List[PendingWorkCategoryOut] = Field(default_factory=list)
    items: List[PendingWorkItemOut] = Field(default_factory=list)


class PendingWorkCategoryCreate(BaseModel):
    name: str = Field(..., max_length=256)


class PendingWorkCategoryPatch(BaseModel):
    name: str = Field(..., max_length=256)


class PendingWorkCategoryDeleteRequest(BaseModel):
    password: str


class PendingWorkItemCreate(BaseModel):
    category_id: str = Field(..., max_length=64)
    title: str = Field(..., max_length=512)
    created_at: Optional[datetime] = None


class PendingWorkItemPatch(BaseModel):
    title: str = Field(..., max_length=512)
    created_at: Optional[datetime] = None


class PendingWorkItemStatusPatch(BaseModel):
    status: PendingWorkStatus
    ongoing_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None


class PendingWorkCategoryCreateResponse(BaseModel):
    category: PendingWorkCategoryOut
