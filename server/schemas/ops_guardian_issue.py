from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


class OpsGuardianIssueCategoryOut(BaseModel):
    id: int
    name: str
    column_number: int

    class Config:
        from_attributes = True


class OpsGuardianIssueCategoryIn(BaseModel):
    name: str = Field(..., max_length=100)
    column_number: int = Field(..., ge=1)


class OpsGuardianIssueProjectOut(BaseModel):
    id: int
    name: str

    class Config:
        from_attributes = True


class OpsGuardianIssueUserOut(BaseModel):
    id: int
    first_name: str

    class Config:
        from_attributes = True


class OpsGuardianIssueCommentOut(BaseModel):
    id: int
    text: str
    created_at: datetime
    author: Optional[OpsGuardianIssueUserOut] = None

    class Config:
        from_attributes = True


class OpsGuardianIssueCommentIn(BaseModel):
    text: str = Field(..., min_length=1)


class OpsGuardianIssueOut(BaseModel):
    id: int
    title: str
    description: Optional[str] = None
    priority: Literal["low", "medium", "high"]
    created_at: datetime
    updated_at: datetime
    project: OpsGuardianIssueProjectOut
    category: Optional[OpsGuardianIssueCategoryOut] = None
    assignee: Optional[OpsGuardianIssueUserOut] = None
    comment_count: int = 0

    class Config:
        from_attributes = True


class OpsGuardianIssueCreate(BaseModel):
    title: str = Field(..., max_length=300)
    description: Optional[str] = None
    priority: Literal["low", "medium", "high"] = "medium"
    project_id: int
    category_id: Optional[int] = None
    assignee_user_id: Optional[int] = None


class OpsGuardianIssueUpdate(OpsGuardianIssueCreate):
    pass


class OpsGuardianIssueCategoryMove(BaseModel):
    category_id: Optional[int] = None
