from sqlalchemy import JSON, Column, DateTime, ForeignKey, Integer, String, Table, Text, text
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from core.database import Base

azw_lyrics_playlist_videos = Table(
    "azw_lyrics_playlist_videos",
    Base.metadata,
    Column("playlist_id", Integer, ForeignKey("azw_lyrics_playlists.id"), primary_key=True),
    Column("video_id", Integer, ForeignKey("azw_lyrics_videos.id"), primary_key=True),
)


class AzwLyricsPlaylist(Base):
    __tablename__ = "azw_lyrics_playlists"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    blog_id = Column(Integer, ForeignKey("azw_lyrics_blogs.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    blog = relationship("AzwLyricsBlog", back_populates="playlists")
    videos = relationship(
        "AzwLyricsVideo", secondary=azw_lyrics_playlist_videos, back_populates="playlists", lazy="dynamic"
    )


class AzwLyricsVideo(Base):
    __tablename__ = "azw_lyrics_videos"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    youtube_url = Column(String(500), nullable=False)
    youtube_id = Column(String(100), nullable=True)
    thumbnail_url = Column(String(500), nullable=True)
    description = Column(Text, nullable=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    resume_seconds = Column(Integer, nullable=False, default=0, server_default=text("0"))
    source_watch_video_id = Column(
        Integer,
        ForeignKey("youtube_watch_videos.id", ondelete="SET NULL"),
        nullable=True,
        unique=True,
        index=True,
    )
    blog_id = Column(Integer, ForeignKey("azw_lyrics_blogs.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    blog = relationship("AzwLyricsBlog", back_populates="videos")
    playlists = relationship(
        "AzwLyricsPlaylist", secondary=azw_lyrics_playlist_videos, back_populates="videos", lazy="dynamic"
    )
    timestamps = relationship("AzwLyricsVideoTimestamp", back_populates="video", lazy="dynamic")


class AzwLyricsVideoTimestamp(Base):
    __tablename__ = "azw_lyrics_video_timestamps"

    id = Column(Integer, primary_key=True, index=True)
    video_id = Column(
        Integer, ForeignKey("azw_lyrics_videos.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name = Column(String(255), nullable=False)
    seconds = Column(Integer, nullable=False)
    seconds_cues = Column(JSON, nullable=True)
    end_seconds = Column(Integer, nullable=True)
    source_watch_timestamp_id = Column(
        Integer,
        ForeignKey("youtube_watch_video_timestamps.id", ondelete="SET NULL"),
        nullable=True,
        unique=True,
        index=True,
    )
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    video = relationship("AzwLyricsVideo", back_populates="timestamps")
