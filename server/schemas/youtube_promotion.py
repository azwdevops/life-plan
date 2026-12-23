from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, field_validator, model_validator


class YoutubeVideoOut(BaseModel):
    id: int
    youtube_video_id: str
    title: str
    thumbnail_url: Optional[str] = None
    published_at: Optional[datetime] = None
    url: str
    view_count: Optional[int] = None
    views_last_28_days: Optional[int] = None
    stats_synced_at: Optional[datetime] = None
    promotes_count: int = 0
    promoted_in_count: int = 0


class YoutubeVideoBriefOut(BaseModel):
    id: int
    youtube_video_id: str
    title: str
    channel_id: Optional[int] = None
    channel_title: Optional[str] = None


class YoutubeVideoSyncOut(BaseModel):
    added: int
    updated: int
    total: int
    last_28_days_available: bool = True


class PromotionTypeCreate(BaseModel):
    name: str

    @field_validator("name")
    @classmethod
    def _clean_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Name is required")
        if len(v) > 80:
            raise ValueError("Name is too long")
        return v


class PromotionTypeUpdate(PromotionTypeCreate):
    pass


class PromotionTypeOut(BaseModel):
    id: int
    name: str
    usage_count: int = 0


class PromotionTargetOut(BaseModel):
    kind: Literal["video", "channel", "external_channel"]
    id: int
    youtube_id: str
    title: str
    thumbnail_url: Optional[str] = None
    subtitle: Optional[str] = None
    url: str


class PromotionOut(BaseModel):
    id: int
    type_id: int
    type_name: str
    target: PromotionTargetOut


class PromotedInSourceOut(BaseModel):
    id: int
    youtube_video_id: str
    title: str
    thumbnail_url: Optional[str] = None
    channel_title: Optional[str] = None
    url: str


class PromotedInOut(BaseModel):
    id: int
    type_id: int
    type_name: str
    source_video: PromotedInSourceOut


class VideoPromotionsOut(BaseModel):
    promotes: list[PromotionOut]
    promoted_in: list[PromotedInOut]


class PromotionCreate(BaseModel):
    source_video_id: int
    type_id: int
    target_video_id: Optional[int] = None
    target_channel_id: Optional[int] = None
    target_url: Optional[str] = None

    @model_validator(mode="after")
    def _exactly_one_target(self):
        given = [
            self.target_video_id is not None,
            self.target_channel_id is not None,
            bool(self.target_url and self.target_url.strip()),
        ]
        if sum(given) != 1:
            raise ValueError("Provide exactly one target")
        return self
