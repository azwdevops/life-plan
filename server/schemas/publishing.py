from datetime import date

from pydantic import BaseModel, Field, field_validator


def _clean(value: str, limit: int, label: str) -> str:
    value = value.strip()
    if not value:
        raise ValueError(f"{label} is required")
    if len(value) > limit:
        raise ValueError(f"{label} is too long")
    return value


class PublishingPlatformWrite(BaseModel):
    name: str
    weekly_limit: int | None = Field(default=None, ge=1, le=1000)

    @field_validator("name")
    @classmethod
    def _clean_name(cls, v: str) -> str:
        return _clean(v, 80, "Name")


class PublishingPlatformOut(BaseModel):
    id: int
    name: str
    weekly_limit: int | None


class PublishingVoiceWrite(BaseModel):
    name: str

    @field_validator("name")
    @classmethod
    def _clean_name(cls, v: str) -> str:
        return _clean(v, 120, "Voice name")


class PublishingVoiceOut(BaseModel):
    id: int
    name: str


class PublishingBookCreate(BaseModel):
    title: str
    audio_voice: str | None = None

    @field_validator("title")
    @classmethod
    def _clean_title(cls, v: str) -> str:
        return _clean(v, 512, "Title")

    @field_validator("audio_voice")
    @classmethod
    def _clean_audio_voice(cls, v: str | None) -> str | None:
        if v is None or not v.strip():
            return None
        return _clean(v, 120, "Voice name")


class PublicationWrite(BaseModel):
    platform_id: int
    published_on: date


class PublishingBookUpdate(PublishingBookCreate):
    publications: list[PublicationWrite]


class PublicationOut(BaseModel):
    platform_id: int
    published_on: date


class PublishingBookOut(BaseModel):
    id: int
    title: str
    audio_voice: str | None
    publications: list[PublicationOut]
