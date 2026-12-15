from typing import Optional

from pydantic import BaseModel, field_validator


class AzwLyricsBlogOut(BaseModel):
    id: int
    name: str
    slug: str

    class Config:
        from_attributes = True


class AzwLyricsBlogCreate(BaseModel):
    name: str
    slug: str

    @field_validator("name", "slug")
    @classmethod
    def not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field is required")
        return value


class AzwLyricsBlogDeleteRequest(BaseModel):
    password: str


class AzwLyricsLabelOut(BaseModel):
    id: int
    name: str
    slug: str
    blog_id: int

    class Config:
        from_attributes = True


class AzwLyricsLabelCreate(BaseModel):
    name: str
    blog_id: int

    @field_validator("name")
    @classmethod
    def not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field is required")
        return value


class AzwLyricsLabelUpdate(BaseModel):
    name: str

    @field_validator("name")
    @classmethod
    def not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field is required")
        return value


class AzwLyricsLabelResetRequest(BaseModel):
    password: str


class AzwLyricsActiveBlogOut(BaseModel):
    blog: AzwLyricsBlogOut
    labels: list[AzwLyricsLabelOut]


class AzwLyricsLyricsOut(BaseModel):
    id: int
    title: str
    verses: str
    chorus: str
    has_chorus: bool
    labels: list[AzwLyricsLabelOut]
    blog_id: int
    beat_number: Optional[str] = None
    is_published: bool
    suno_lyrics: Optional[str] = None
    suno_styles: Optional[str] = None

    class Config:
        from_attributes = True


class AzwLyricsLyricsCreate(BaseModel):
    title: str
    verses: str
    chorus: str = ""
    has_chorus: bool
    blog_id: int
    label_ids: list[int]
    beat_number: Optional[str] = None
    is_published: bool = False
    suno_lyrics: Optional[str] = None
    suno_styles: Optional[str] = None

    @field_validator("title", "verses")
    @classmethod
    def not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field is required")
        return value

    @field_validator("label_ids")
    @classmethod
    def not_empty(cls, value: list[int]) -> list[int]:
        if not value:
            raise ValueError("At least one label is required")
        return value


class AzwLyricsLyricsUpdate(AzwLyricsLyricsCreate):
    pass


class AzwLyricsLyricsTitleOut(BaseModel):
    id: int
    title: str
    is_published: bool
    verses: str
    chorus: str

    class Config:
        from_attributes = True


class AzwLyricsLyricsIdTitleOut(BaseModel):
    id: int
    title: str

    class Config:
        from_attributes = True


class AzwLyricsBulkPublishRequest(BaseModel):
    lyrics_ids: list[int]
    is_published: bool

    @field_validator("lyrics_ids")
    @classmethod
    def not_empty(cls, value: list[int]) -> list[int]:
        if not value:
            raise ValueError("lyrics_ids is required")
        return value


class AzwLyricsBulkAddLabelRequest(BaseModel):
    lyrics_ids: list[int]
    label_id: int
    beat_number: Optional[str] = None

    @field_validator("lyrics_ids")
    @classmethod
    def not_empty(cls, value: list[int]) -> list[int]:
        if not value:
            raise ValueError("lyrics_ids is required")
        return value


class AzwLyricsScrapeRequest(BaseModel):
    url: str
    blog_id: int

    @field_validator("url")
    @classmethod
    def not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field is required")
        return value
