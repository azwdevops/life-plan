from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from core.database import Base


class OpsGuardianProject(Base):
    __tablename__ = "ops_guardian_projects"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(200), nullable=False)
    url = Column(String(500), nullable=False)
    is_live = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    logs = relationship(
        "OpsGuardianProjectLog",
        cascade="all, delete-orphan",
        order_by="OpsGuardianProjectLog.id",
    )

    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_ops_guardian_projects_user_name"),
    )
