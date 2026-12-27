from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


class YoutubeWatchVideoCreate(BaseModel):
    name: str
    url: str

    @field_validator("name")
    @classmethod
    def _clean_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Name is required")
        if len(v) > 255:
            raise ValueError("Name is too long")
        return v

    @field_validator("url")
    @classmethod
    def _clean_url(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("URL is required")
        if len(v) > 500:
            raise ValueError("URL is too long")
        return v


class YoutubeWatchVideoUpdate(YoutubeWatchVideoCreate):
    pass


class YoutubeWatchVideoPosition(BaseModel):
    seconds: int = Field(ge=0, le=604800)


class YoutubeWatchVideoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    url: str
    youtube_video_id: str
    resume_seconds: int
    created_at: datetime
