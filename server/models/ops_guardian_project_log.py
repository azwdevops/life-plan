from sqlalchemy import Boolean, Column, ForeignKey, Integer, String

from core.database import Base


class OpsGuardianProjectLog(Base):
    __tablename__ = "ops_guardian_project_logs"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("ops_guardian_projects.id", ondelete="CASCADE"), nullable=False, index=True)
    log_name = Column(String(200), nullable=False)
    log_location = Column(String(500), nullable=False)
    enabled = Column(Boolean, nullable=False, default=True)
