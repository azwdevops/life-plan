from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, field_validator


class AzwLyricsPlaylistCreate(BaseModel):
    name: str
    description: Optional[str] = None
    blog_id: int

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("name cannot be blank")
        return value.strip()


class AzwLyricsPlaylistUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None


class AzwLyricsPlaylistOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: Optional[str]
    blog_id: int
    videos_count: int
    created_at: Optional[datetime]
    updated_at: Optional[datetime]


class AzwLyricsVideoPlaylistRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class AzwLyricsVideoCreate(BaseModel):
    title: str
    youtube_url: str
    description: Optional[str] = None
    blog_id: int
    playlist_ids: list[int] = []

    @field_validator("title", "youtube_url")
    @classmethod
    def not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("cannot be blank")
        return value.strip()


class AzwLyricsVideoUpdate(BaseModel):
    title: Optional[str] = None
    youtube_url: Optional[str] = None
    description: Optional[str] = None
    playlist_ids: Optional[list[int]] = None


class AzwLyricsVideoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    youtube_url: str
    youtube_id: Optional[str]
    thumbnail_url: Optional[str]
    description: Optional[str]
    blog_id: int
    playlists: list[AzwLyricsVideoPlaylistRef]
    created_at: Optional[datetime]


class AzwLyricsVideoTimestampCreate(BaseModel):
    video_id: int
    blog_id: int
    name: str
    seconds_list: list[int]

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


class AzwLyricsVideoTimestampUpdate(BaseModel):
    blog_id: int
    name: Optional[str] = None
    seconds_list: Optional[list[int]] = None

    @field_validator("seconds_list")
    @classmethod
    def seconds_list_valid(cls, value: Optional[list[int]]) -> Optional[list[int]]:
        if value is None:
            return value
        cleaned = sorted({v for v in value if v >= 0})
        if not cleaned:
            raise ValueError("seconds_list cannot be empty")
        return cleaned


class AzwLyricsVideoTimestampBulkDelete(BaseModel):
    blog_id: int
    ids: list[int]

    @field_validator("ids")
    @classmethod
    def ids_not_empty(cls, value: list[int]) -> list[int]:
        unique = list(dict.fromkeys(value))
        if not unique:
            raise ValueError("ids cannot be empty")
        return unique


class AzwLyricsVideoTimestampOut(BaseModel):
    id: int
    name: str
    seconds_list: list[int]
