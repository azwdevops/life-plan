from datetime import datetime
from typing import Optional

from pydantic import BaseModel, field_validator

from models.leetcode import LeetCodeDifficulty


class LeetCodeQuestionOut(BaseModel):
    id: int
    name: str
    url: str
    difficulty: LeetCodeDifficulty
    is_reviewed: bool
    reviewed_at: Optional[datetime] = None
    is_highlighted: bool

    class Config:
        from_attributes = True


class LeetCodeQuestionCreate(BaseModel):
    name: str
    url: str
    difficulty: LeetCodeDifficulty

    @field_validator("name", "url")
    @classmethod
    def not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field is required")
        return value


class LeetCodeQuestionUpdate(LeetCodeQuestionCreate):
    is_reviewed: bool
    is_highlighted: bool
