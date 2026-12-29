"""YouTube channel management: connected Google accounts, their channels, and
per-sync stat snapshots (subscriber/view/watch-time history for the growth chart).

One `YoutubeAccount` per connected Gmail account (its own OAuth token pair);
one `YoutubeChannel` per YouTube channel that account owns; one
`YoutubeChannelStat` row per manual "Sync" click, so the growth chart is just
that channel's stats ordered by `synced_at`.

Alembic: run your own revision to create these tables.
"""

from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Table,
    Text,
    Time,
    UniqueConstraint,
    false,
    true,
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from core.database import Base


class YoutubeAccount(Base):
    """A connected Google account (its OAuth tokens), grouping 1+ YouTube channels."""

    __tablename__ = "youtube_accounts"
    __table_args__ = (
        UniqueConstraint("user_id", "google_email", name="uq_youtube_accounts_user_email"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    google_email = Column(String(255), nullable=False)
    # Google treats a personal Gmail login and each Brand Account channel it
    # manages as separate identities (separate google_email values, sometimes
    # a synthetic "...@pages.plusgoogle.com" address) - there's no reliable
    # signal from the OAuth response to auto-detect they belong to the same
    # person. This is a user-set label so accounts that are really "the same
    # channel owner" can be displayed grouped together anyway.
    group_label = Column(String(120), nullable=True, index=True)
    access_token = Column(Text, nullable=False)
    refresh_token = Column(Text, nullable=False)
    token_expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    channels = relationship(
        "YoutubeChannel",
        back_populates="account",
        cascade="all, delete-orphan",
        order_by="YoutubeChannel.title",
    )


class YoutubeChannel(Base):
    __tablename__ = "youtube_channels"
    __table_args__ = (
        UniqueConstraint("youtube_channel_id", name="uq_youtube_channels_channel_id"),
    )

    id = Column(Integer, primary_key=True, index=True)
    account_id = Column(
        Integer, ForeignKey("youtube_accounts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    youtube_channel_id = Column(String(64), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    display_name = Column(String(255), nullable=True)
    thumbnail_url = Column(Text, nullable=True)
    # No public API reports monetization status - manually toggled, off by default.
    is_monetized = Column(Boolean, nullable=False, default=False)
    # User-set revenue-per-mille estimate; paired with month_to_date_views for a
    # rough earnings estimate. Real ad revenue isn't available via the public API.
    estimated_rpm = Column(Float, nullable=True)
    # One-flag "pause this whole channel" - deliberately separate from each
    # YoutubeChannelPostingTime row's is_upload_day, so resuming restores
    # exactly whatever per-weekday pattern existed before pausing instead of
    # turning every day back on.
    is_paused = Column(Boolean, nullable=False, default=False)
    include_in_earnings = Column(Boolean, nullable=False, default=True, server_default=true())
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    account = relationship("YoutubeAccount", back_populates="channels")
    stats = relationship(
        "YoutubeChannelStat",
        back_populates="channel",
        cascade="all, delete-orphan",
        order_by="YoutubeChannelStat.synced_at",
    )
    posting_times = relationship(
        "YoutubeChannelPostingTime",
        back_populates="channel",
        cascade="all, delete-orphan",
    )
    upload_logs = relationship(
        "YoutubeChannelUploadLog",
        back_populates="channel",
        cascade="all, delete-orphan",
    )


class YoutubeChannelStat(Base):
    """One snapshot per manual sync - the only history we have, per the user's spec."""

    __tablename__ = "youtube_channel_stats"

    id = Column(Integer, primary_key=True, index=True)
    channel_id = Column(
        Integer, ForeignKey("youtube_channels.id", ondelete="CASCADE"), nullable=False, index=True
    )
    subscriber_count = Column(Integer, nullable=False, default=0)
    view_count = Column(Integer, nullable=False, default=0)
    video_count = Column(Integer, nullable=False, default=0)
    watch_time_hours = Column(Float, nullable=True)
    month_to_date_views = Column(Integer, nullable=True)
    synced_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)

    channel = relationship("YoutubeChannel", back_populates="stats")


class YoutubeChannelPostingTime(Base):
    """User-set best-time-to-post window (time-of-day only, no date), one row
    per channel per weekday - a recurring schedule, unrelated to any specific
    week. start/end power the "upload now?" recommendation - comparing the
    current time of day against this window. See YoutubeChannelUploadLog for
    the per-date videos-uploaded count, which is NOT part of this schedule."""

    __tablename__ = "youtube_channel_posting_times"
    __table_args__ = (
        UniqueConstraint("channel_id", "day_of_week", name="uq_youtube_posting_times_channel_day"),
    )

    id = Column(Integer, primary_key=True, index=True)
    channel_id = Column(
        Integer, ForeignKey("youtube_channels.id", ondelete="CASCADE"), nullable=False, index=True
    )
    day_of_week = Column(String(9), nullable=False)
    start_time = Column(Time, nullable=True)
    end_time = Column(Time, nullable=True)
    # Whether this channel is expected to upload on this weekday at all. No
    # row at all also means "yes" (every channel uploads every day by
    # default) - this column only matters once a day's been explicitly
    # turned off, which is also the only time a row with no time window gets
    # created just to hold this flag.
    is_upload_day = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    channel = relationship("YoutubeChannel", back_populates="posting_times")


class YoutubeChannelUploadLog(Base):
    """Videos-uploaded count for one channel on one specific calendar date -
    the count a user logs for "this week's Monday" is a different row than
    "last week's Monday", unlike the day-of-week posting schedule above."""

    __tablename__ = "youtube_channel_upload_logs"
    __table_args__ = (
        UniqueConstraint("channel_id", "upload_date", name="uq_youtube_upload_logs_channel_date"),
    )

    id = Column(Integer, primary_key=True, index=True)
    channel_id = Column(
        Integer, ForeignKey("youtube_channels.id", ondelete="CASCADE"), nullable=False, index=True
    )
    upload_date = Column(Date, nullable=False, index=True)
    videos_uploaded_count = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    channel = relationship("YoutubeChannel", back_populates="upload_logs")


youtube_channel_tip_channels = Table(
    "youtube_channel_tip_channels",
    Base.metadata,
    Column(
        "tip_id",
        Integer,
        ForeignKey("youtube_channel_tips.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "channel_id",
        Integer,
        ForeignKey("youtube_channels.id", ondelete="CASCADE"),
        primary_key=True,
        index=True,
    ),
)


class YoutubeChannelTip(Base):
    __tablename__ = "youtube_channel_tips"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    text = Column(Text, nullable=False)
    applies_to_all = Column(Boolean, nullable=False, default=False, server_default=false())
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    channels = relationship("YoutubeChannel", secondary=youtube_channel_tip_channels)
