from sqlalchemy import Boolean, Column, ForeignKey, Integer, String, Table, Text, UniqueConstraint
from sqlalchemy.orm import relationship

from core.database import Base

azw_lyrics_lyrics_labels = Table(
    "azw_lyrics_lyrics_labels",
    Base.metadata,
    Column("lyrics_id", Integer, ForeignKey("azw_lyrics_lyrics.id"), primary_key=True),
    Column("label_id", Integer, ForeignKey("azw_lyrics_labels.id"), primary_key=True),
)


class AzwLyricsBlog(Base):
    __tablename__ = "azw_lyrics_blogs"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    slug = Column(String(255), nullable=False, unique=True)

    labels = relationship("AzwLyricsLabel", back_populates="blog")
    lyrics = relationship("AzwLyricsLyrics", back_populates="blog")
    playlists = relationship("AzwLyricsPlaylist", back_populates="blog")
    videos = relationship("AzwLyricsVideo", back_populates="blog")


class AzwLyricsLabel(Base):
    __tablename__ = "azw_lyrics_labels"
    __table_args__ = (
        UniqueConstraint("name", "blog_id", name="uq_azw_lyrics_label_name_blog"),
        UniqueConstraint("slug", "blog_id", name="uq_azw_lyrics_label_slug_blog"),
    )

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    slug = Column(String(255), nullable=False)
    blog_id = Column(Integer, ForeignKey("azw_lyrics_blogs.id"), nullable=False)

    lyrics = relationship("AzwLyricsLyrics", secondary=azw_lyrics_lyrics_labels, back_populates="labels")
    blog = relationship("AzwLyricsBlog", back_populates="labels")


class AzwLyricsLyrics(Base):
    __tablename__ = "azw_lyrics_lyrics"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    verses = Column(Text, nullable=False)
    has_chorus = Column(Boolean, nullable=False)
    chorus = Column(Text, nullable=False)
    beat_number = Column(String(255), nullable=True)
    is_published = Column(Boolean, nullable=False, default=False)
    suno_lyrics = Column(Text, nullable=True)
    suno_styles = Column(Text, nullable=True)
    blog_id = Column(Integer, ForeignKey("azw_lyrics_blogs.id"), nullable=False)

    labels = relationship("AzwLyricsLabel", secondary=azw_lyrics_lyrics_labels, back_populates="lyrics")
    blog = relationship("AzwLyricsBlog", back_populates="lyrics")
