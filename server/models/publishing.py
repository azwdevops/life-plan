from sqlalchemy import (
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from core.database import Base


class PublishingBook(Base):
    __tablename__ = "publishing_books"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title = Column(String(512), nullable=False)
    audio_voice = Column(String(120), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    publications = relationship(
        "PublishingBookPublication", cascade="all, delete-orphan", passive_deletes=True
    )


class PublishingPlatform(Base):
    __tablename__ = "publishing_platforms"
    __table_args__ = (
        Index(
            "uq_publishing_platforms_user_lower_name",
            "user_id",
            text("lower(name)"),
            unique=True,
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name = Column(String(80), nullable=False)
    weekly_limit = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class PublishingVoice(Base):
    __tablename__ = "publishing_voices"
    __table_args__ = (
        Index(
            "uq_publishing_voices_user_lower_name",
            "user_id",
            text("lower(name)"),
            unique=True,
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name = Column(String(120), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class PublishingBookPublication(Base):
    __tablename__ = "publishing_book_publications"
    __table_args__ = (
        UniqueConstraint("book_id", "platform_id", name="uq_publishing_book_publications_book_platform"),
    )

    id = Column(Integer, primary_key=True, index=True)
    book_id = Column(
        Integer, ForeignKey("publishing_books.id", ondelete="CASCADE"), nullable=False, index=True
    )
    platform_id = Column(
        Integer,
        ForeignKey("publishing_platforms.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    published_on = Column(Date, nullable=False, server_default=func.current_date())
    created_at = Column(DateTime(timezone=True), server_default=func.now())
