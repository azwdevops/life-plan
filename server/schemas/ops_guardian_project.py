from datetime import datetime

from pydantic import BaseModel, Field


class OpsGuardianProjectOut(BaseModel):
    id: int
    name: str
    url: str
    is_live: bool
    created_at: datetime


class OpsGuardianProjectCreate(BaseModel):
    name: str = Field(..., max_length=200)
    url: str = Field(..., max_length=500)
    is_live: bool = False


class OpsGuardianProjectUpdate(BaseModel):
    name: str = Field(..., max_length=200)
    url: str = Field(..., max_length=500)
    is_live: bool = False


class OpsGuardianProjectUrlStatus(BaseModel):
    status: str
