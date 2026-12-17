from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import relationship
from sqlalchemy.sql import expression, func

from core.database import Base


class OpsGuardianDatabaseBackup(Base):
    __tablename__ = "ops_guardian_database_backups"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), unique=True, index=True, nullable=False)
    db_type = Column(String(20), nullable=False, default="postgresql")
    db_name = Column(String(255), nullable=False)
    backup_path = Column(String(500), nullable=False)
    google_drive_folder_id = Column(String(255), nullable=False)
    is_active = Column(Boolean, nullable=False, default=True)
    latest_backup_datetime = Column(DateTime(timezone=True), nullable=True)
    is_running = Column(Boolean, nullable=False, server_default=expression.false(), default=False)
    running_since = Column(DateTime(timezone=True), nullable=True)
    last_run_status = Column(String(20), nullable=True)
    last_run_error = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class OpsGuardianFileBackup(Base):
    __tablename__ = "ops_guardian_file_backups"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), unique=True, index=True, nullable=False)
    source_path = Column(String(500), nullable=False)
    google_drive_folder_id = Column(String(255), nullable=False)
    is_active = Column(Boolean, nullable=False, default=True)
    latest_backup_datetime = Column(DateTime(timezone=True), nullable=True)
    is_running = Column(Boolean, nullable=False, server_default=expression.false(), default=False)
    running_since = Column(DateTime(timezone=True), nullable=True)
    last_run_status = Column(String(20), nullable=True)
    last_run_error = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    file_states = relationship(
        "OpsGuardianFileBackupState", cascade="all, delete-orphan", back_populates="file_backup"
    )


class OpsGuardianFileBackupState(Base):
    __tablename__ = "ops_guardian_file_backup_states"
    __table_args__ = (
        UniqueConstraint("file_backup_id", "relative_path", name="uq_ops_guardian_file_backup_relative_path"),
    )

    id = Column(Integer, primary_key=True, index=True)
    file_backup_id = Column(
        Integer, ForeignKey("ops_guardian_file_backups.id", ondelete="CASCADE"), nullable=False, index=True
    )
    relative_path = Column(String(1000), nullable=False)
    content_hash = Column(String(64), nullable=False)
    drive_file_id = Column(String(255), nullable=False)
    file_size = Column(Integer, nullable=False)
    modified_at = Column(DateTime(timezone=True), nullable=True)

    file_backup = relationship("OpsGuardianFileBackup", back_populates="file_states")
