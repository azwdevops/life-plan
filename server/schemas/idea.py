from datetime import datetime
from typing import List, Optional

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
    client_id: Optional[str] = Field(default=None, max_length=64)


class IdeaCategoryPatch(BaseModel):
    name: str = Field(..., max_length=256)


class IdeaCreate(BaseModel):
    content: str
    category_ids: List[str] = Field(default_factory=list)
    client_id: Optional[str] = Field(default=None, max_length=64)


class IdeaPatch(BaseModel):
    content: str
    category_ids: List[str] = Field(default_factory=list)
