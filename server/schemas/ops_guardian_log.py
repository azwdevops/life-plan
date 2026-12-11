from pydantic import BaseModel, Field


class OpsGuardianLogReadOut(BaseModel):
    lines: list[str]
    total_lines: int


class OpsGuardianLogClearIn(BaseModel):
    project_id: int
    log_name: str = Field(..., max_length=200)
    password: str


class OpsGuardianLogClearOut(BaseModel):
    message: str
