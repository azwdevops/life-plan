from datetime import datetime
from typing import List

from pydantic import BaseModel, Field


class LowEnergyItemOut(BaseModel):
    id: str
    text: str
    created_at: datetime


class LowEnergyItemListOut(BaseModel):
    items: List[LowEnergyItemOut] = Field(default_factory=list)


class LowEnergyItemCreate(BaseModel):
    text: str = Field(..., max_length=512)


class LowEnergyItemPatch(BaseModel):
    text: str = Field(..., max_length=512)
