import enum

from sqlalchemy import Column, DateTime, Enum, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from core.database import Base


class IssuePriority(str, enum.Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class OpsGuardianIssueCategory(Base):
    __tablename__ = "ops_guardian_issue_categories"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False, unique=True)
    column_number = Column(Integer, nullable=False, unique=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class OpsGuardianIssue(Base):
    __tablename__ = "ops_guardian_issues"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(300), nullable=False)
    description = Column(Text, nullable=True)
    priority = Column(Enum(IssuePriority), nullable=False, default=IssuePriority.MEDIUM)
    position = Column(Integer, nullable=False, server_default="0")
    project_id = Column(Integer, ForeignKey("ops_guardian_projects.id", ondelete="CASCADE"), nullable=False, index=True)
    category_id = Column(
        Integer, ForeignKey("ops_guardian_issue_categories.id", ondelete="SET NULL"), nullable=True, index=True
    )
    assignee_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    project = relationship("OpsGuardianProject")
    category = relationship("OpsGuardianIssueCategory")
    assignee = relationship("User")
    comments = relationship(
        "OpsGuardianIssueComment",
        cascade="all, delete-orphan",
        order_by="OpsGuardianIssueComment.created_at.desc()",
    )

    @property
    def comment_count(self) -> int:
        return len(self.comments)


class OpsGuardianIssueComment(Base):
    __tablename__ = "ops_guardian_issue_comments"

    id = Column(Integer, primary_key=True, index=True)
    issue_id = Column(Integer, ForeignKey("ops_guardian_issues.id", ondelete="CASCADE"), nullable=False, index=True)
    author_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    text = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    author = relationship("User")
