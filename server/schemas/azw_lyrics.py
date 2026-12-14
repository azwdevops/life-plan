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


# --- Import (one-time migration from the standalone AZW Lyrics app) ---


class AzwLyricsImportBlog(BaseModel):
    id: int
    name: str
    slug: str


class AzwLyricsImportLabel(BaseModel):
    id: int
    name: str
    slug: str
    blog_id: int


class AzwLyricsImportLyrics(BaseModel):
    id: int
    title: str
    verses: str
    has_chorus: bool
    chorus: str
    beat_number: Optional[str] = None
    is_published: bool = False
    suno_lyrics: Optional[str] = None
    suno_styles: Optional[str] = None
    blog_id: int
    label_ids: list[int] = []


class AzwLyricsImportVideo(BaseModel):
    id: int
    title: str
    youtube_url: str
    youtube_id: Optional[str] = None
    thumbnail_url: Optional[str] = None
    description: Optional[str] = None
    blog_id: int


class AzwLyricsImportPlaylist(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    blog_id: int
    video_ids: list[int] = []


class AzwLyricsImportVideoTimestamp(BaseModel):
    id: int
    video_id: int
    name: str
    seconds: int
    seconds_cues: Optional[list[int]] = None


class AzwLyricsImportPayload(BaseModel):
    exported_by_email: str
    blogs: list[AzwLyricsImportBlog] = []
    labels: list[AzwLyricsImportLabel] = []
    lyrics: list[AzwLyricsImportLyrics] = []
    videos: list[AzwLyricsImportVideo] = []
    playlists: list[AzwLyricsImportPlaylist] = []
    video_timestamps: list[AzwLyricsImportVideoTimestamp] = []


class AzwLyricsImportResult(BaseModel):
    blogs: int
    labels: int
    lyrics: int
    videos: int
    playlists: int
    video_timestamps: int
