from datetime import datetime

from pydantic import BaseModel, Field


class OpsGuardianProjectLogOut(BaseModel):
    id: int
    log_name: str
    log_location: str
    enabled: bool

    class Config:
        from_attributes = True


class OpsGuardianProjectLogIn(BaseModel):
    log_name: str = Field(..., max_length=200)
    log_location: str = Field(..., max_length=500)
    enabled: bool = True


class OpsGuardianProjectLogsUpdate(BaseModel):
    logs: list[OpsGuardianProjectLogIn]


class OpsGuardianProjectOut(BaseModel):
    id: int
    name: str
    url: str
    is_live: bool
    created_at: datetime
    logs: list[OpsGuardianProjectLogOut] = []

    class Config:
        from_attributes = True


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
    response_time_ms: int | None = None
