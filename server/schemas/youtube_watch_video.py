from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


class YoutubePlaylistCreate(BaseModel):
    name: str
    description: Optional[str] = None

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("name cannot be blank")
        return value.strip()


class YoutubePlaylistUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None


class YoutubePlaylistOut(BaseModel):
    id: int
    name: str
    description: Optional[str]
    videos_count: int
    created_at: Optional[datetime]
    updated_at: Optional[datetime]


class YoutubeVideoPlaylistRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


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


class YoutubeVideoTimestampCreate(BaseModel):
    video_id: int
    name: str
    seconds_list: list[int]
    end_seconds: Optional[int] = Field(default=None, ge=0, le=604800)

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("name cannot be blank")
        return value.strip()

    @field_validator("seconds_list")
    @classmethod
    def seconds_list_not_empty(cls, value: list[int]) -> list[int]:
        cleaned = sorted({v for v in value if v >= 0})
        if not cleaned:
            raise ValueError("seconds_list cannot be empty")
        return cleaned


class YoutubeVideoTimestampUpdate(BaseModel):
    name: Optional[str] = None
    seconds_list: Optional[list[int]] = None
    end_seconds: Optional[int] = Field(default=None, ge=0, le=604800)

    @field_validator("seconds_list")
    @classmethod
    def seconds_list_valid(cls, value: Optional[list[int]]) -> Optional[list[int]]:
        if value is None:
            return value
        cleaned = sorted({v for v in value if v >= 0})
        if not cleaned:
            raise ValueError("seconds_list cannot be empty")
        return cleaned


class YoutubeVideoTimestampBulkDelete(BaseModel):
    ids: list[int]

    @field_validator("ids")
    @classmethod
    def ids_not_empty(cls, value: list[int]) -> list[int]:
        unique = list(dict.fromkeys(value))
        if not unique:
            raise ValueError("ids cannot be empty")
        return unique


class YoutubeVideoTimestampOut(BaseModel):
    id: int
    name: str
    seconds_list: list[int]
    end_seconds: Optional[int] = None


class YoutubeTimestampQueueRequest(BaseModel):
    video_ids: list[int] = Field(min_length=1, max_length=2000)


class YoutubeTimestampQueueOut(YoutubeVideoTimestampOut):
    video_id: int


class YoutubeBulkPlaylistUpdate(BaseModel):
    video_ids: list[int] = Field(min_length=1, max_length=2000)
    add_playlist_ids: list[int] = Field(default_factory=list, max_length=500)
    remove_playlist_ids: list[int] = Field(default_factory=list, max_length=500)
