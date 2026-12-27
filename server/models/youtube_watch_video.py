from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, UniqueConstraint, text
from sqlalchemy.sql import func

from core.database import Base


class YoutubeWatchVideo(Base):
    __tablename__ = "youtube_watch_videos"
    __table_args__ = (
        UniqueConstraint("user_id", "youtube_video_id", name="uq_youtube_watch_videos_user_video"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name = Column(String(255), nullable=False)
    url = Column(String(500), nullable=False)
    youtube_video_id = Column(String(32), nullable=False, index=True)
    resume_seconds = Column(Integer, nullable=False, default=0, server_default=text("0"))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
