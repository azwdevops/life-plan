from datetime import date

from pydantic import BaseModel, field_validator


def _clean(value: str, limit: int, label: str) -> str:
    value = value.strip()
    if not value:
        raise ValueError(f"{label} is required")
    if len(value) > limit:
        raise ValueError(f"{label} is too long")
    return value


class PublishingPlatformWrite(BaseModel):
    name: str

    @field_validator("name")
    @classmethod
    def _clean_name(cls, v: str) -> str:
        return _clean(v, 80, "Name")


class PublishingPlatformOut(BaseModel):
    id: int
    name: str


class PublishingBookCreate(BaseModel):
    title: str

    @field_validator("title")
    @classmethod
    def _clean_title(cls, v: str) -> str:
        return _clean(v, 512, "Title")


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
    publications: list[PublicationOut]
