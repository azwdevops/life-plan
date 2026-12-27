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


class YoutubeVideoCreate(BaseModel):
    title: str
    youtube_url: str
    description: Optional[str] = None
    playlist_ids: list[int] = []

    @field_validator("title", "youtube_url")
    @classmethod
    def not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("cannot be blank")
        return value.strip()


class YoutubeVideoUpdate(BaseModel):
    title: Optional[str] = None
    youtube_url: Optional[str] = None
    description: Optional[str] = None
    playlist_ids: Optional[list[int]] = None


class YoutubeVideoOut(BaseModel):
    id: int
    title: str
    youtube_url: str
    youtube_id: Optional[str]
    thumbnail_url: Optional[str]
    description: Optional[str]
    resume_seconds: int = 0
    playlists: list[YoutubeVideoPlaylistRef]
    created_at: Optional[datetime]


class YoutubeVideoPosition(BaseModel):
    seconds: int = Field(ge=0, le=604800)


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
