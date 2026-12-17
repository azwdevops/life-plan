from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

from core.google_drive import normalize_drive_folder_id


class OpsGuardianDatabaseBackupOut(BaseModel):
    id: int
    name: str
    db_type: Literal["postgresql", "mongodb"]
    db_name: str
    backup_path: str
    google_drive_folder_id: str
    is_active: bool
    latest_backup_datetime: Optional[datetime] = None
    is_running: bool
    last_run_status: Optional[str] = None
    last_run_error: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class OpsGuardianDatabaseBackupCreate(BaseModel):
    name: str = Field(..., max_length=255)
    db_type: Literal["postgresql", "mongodb"] = "postgresql"
    db_name: str = Field(..., max_length=255)
    backup_path: str = Field(..., max_length=500)
    google_drive_folder_id: str
    is_active: bool = True

    @field_validator("google_drive_folder_id")
    @classmethod
    def normalize_folder_id(cls, v: str) -> str:
        return normalize_drive_folder_id(v)


class OpsGuardianDatabaseBackupUpdate(OpsGuardianDatabaseBackupCreate):
    pass


class OpsGuardianFileBackupOut(BaseModel):
    id: int
    name: str
    source_path: str
    google_drive_folder_id: str
    is_active: bool
    latest_backup_datetime: Optional[datetime] = None
    is_running: bool
    last_run_status: Optional[str] = None
    last_run_error: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class OpsGuardianFileBackupCreate(BaseModel):
    name: str = Field(..., max_length=255)
    source_path: str = Field(..., max_length=500)
    google_drive_folder_id: str
    is_active: bool = True

    @field_validator("google_drive_folder_id")
    @classmethod
    def normalize_folder_id(cls, v: str) -> str:
        return normalize_drive_folder_id(v)


class OpsGuardianFileBackupUpdate(OpsGuardianFileBackupCreate):
    pass
