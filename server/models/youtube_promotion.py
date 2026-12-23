from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from core.database import Base


class YoutubeVideo(Base):
    __tablename__ = "youtube_videos"
    __table_args__ = (
        UniqueConstraint("user_id", "youtube_video_id", name="uq_youtube_videos_user_video"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    channel_id = Column(
        Integer, ForeignKey("youtube_channels.id", ondelete="CASCADE"), nullable=True, index=True
    )
    youtube_video_id = Column(String(32), nullable=False, index=True)
    title = Column(String(500), nullable=False)
    thumbnail_url = Column(Text, nullable=True)
    published_at = Column(DateTime(timezone=True), nullable=True, index=True)
    external_channel_title = Column(String(255), nullable=True)
    view_count = Column(BigInteger, nullable=True)
    views_last_28_days = Column(Integer, nullable=True)
    stats_synced_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    channel = relationship("YoutubeChannel", foreign_keys=[channel_id])


class YoutubeExternalChannel(Base):
    __tablename__ = "youtube_external_channels"
    __table_args__ = (
        UniqueConstraint(
            "user_id", "youtube_channel_id", name="uq_youtube_external_channels_user_channel"
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    youtube_channel_id = Column(String(64), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    thumbnail_url = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class YoutubePromotionType(Base):
    __tablename__ = "youtube_promotion_types"
    __table_args__ = (
        Index(
            "uq_youtube_promotion_types_user_lower_name",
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
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class YoutubePromotion(Base):
    __tablename__ = "youtube_promotions"
    __table_args__ = (
        CheckConstraint(
            "(CASE WHEN target_video_id IS NOT NULL THEN 1 ELSE 0 END)"
            " + (CASE WHEN target_channel_id IS NOT NULL THEN 1 ELSE 0 END)"
            " + (CASE WHEN target_external_channel_id IS NOT NULL THEN 1 ELSE 0 END) = 1",
            name="ck_youtube_promotions_one_target",
        ),
        UniqueConstraint(
            "source_video_id", "type_id", "target_video_id", name="uq_youtube_promotions_video"
        ),
        UniqueConstraint(
            "source_video_id", "type_id", "target_channel_id", name="uq_youtube_promotions_channel"
        ),
        UniqueConstraint(
            "source_video_id",
            "type_id",
            "target_external_channel_id",
            name="uq_youtube_promotions_external_channel",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    source_video_id = Column(
        Integer, ForeignKey("youtube_videos.id", ondelete="CASCADE"), nullable=False, index=True
    )
    type_id = Column(
        Integer,
        ForeignKey("youtube_promotion_types.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    target_video_id = Column(
        Integer, ForeignKey("youtube_videos.id", ondelete="CASCADE"), nullable=True, index=True
    )
    target_channel_id = Column(
        Integer, ForeignKey("youtube_channels.id", ondelete="CASCADE"), nullable=True, index=True
    )
    target_external_channel_id = Column(
        Integer,
        ForeignKey("youtube_external_channels.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    source_video = relationship("YoutubeVideo", foreign_keys=[source_video_id])
    type = relationship("YoutubePromotionType")
    target_video = relationship("YoutubeVideo", foreign_keys=[target_video_id])
    target_channel = relationship("YoutubeChannel", foreign_keys=[target_channel_id])
    target_external_channel = relationship(
        "YoutubeExternalChannel", foreign_keys=[target_external_channel_id]
    )
