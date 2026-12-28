from datetime import datetime

from typing import Optional

from pydantic import BaseModel, Field, field_validator

from schemas.youtube_media import YoutubeVideoPlaylistRef


class YoutubeWatchVideoCreate(BaseModel):
    name: str
    url: str
    playlist_ids: list[int] = []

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
    playlist_ids: Optional[list[int]] = None


class YoutubeWatchVideoPosition(BaseModel):
    seconds: int = Field(ge=0, le=604800)
    watched_percent: Optional[int] = Field(default=None, ge=0, le=100)


class YoutubeWatchVideoOut(BaseModel):
    id: int
    name: str
    url: str
    youtube_video_id: str
    resume_seconds: int
    watched_percent: Optional[int]
    playlists: list[YoutubeVideoPlaylistRef]
    created_at: datetime


class YoutubeWatchVideoConvertOut(BaseModel):
    video_id: int
    created: bool
    playlists_linked: int
    playlists_removed: int = 0
    timestamps_copied: int
    timestamps_updated: int = 0
