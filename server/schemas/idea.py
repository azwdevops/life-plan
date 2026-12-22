from datetime import datetime
from typing import List

from pydantic import BaseModel, Field


class IdeaCategoryOut(BaseModel):
    id: str
    name: str


class IdeaOut(BaseModel):
    id: str
    content: str
    category_ids: List[str] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class IdeaStoreOut(BaseModel):
    categories: List[IdeaCategoryOut] = Field(default_factory=list)
    ideas: List[IdeaOut] = Field(default_factory=list)


class IdeaCategoryCreate(BaseModel):
    name: str = Field(..., max_length=256)


class IdeaCategoryPatch(BaseModel):
    name: str = Field(..., max_length=256)


class IdeaCreate(BaseModel):
    content: str
    category_ids: List[str] = Field(default_factory=list)


class IdeaPatch(BaseModel):
    content: str
    category_ids: List[str] = Field(default_factory=list)


class IdeaImportBookIdeasRequest(BaseModel):
    category_id: str = Field(..., max_length=64)


class IdeaImportBookIdeasResponse(BaseModel):
    imported_count: int
