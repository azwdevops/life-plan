from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from core.database import Base


class IdeaCategory(Base):
    __tablename__ = "idea_categories"
    __table_args__ = (
        UniqueConstraint("user_id", "client_id", name="uq_idea_categories_user_client_id"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    client_id = Column(String(64), nullable=False)
    name = Column(String(256), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class Idea(Base):
    __tablename__ = "ideas"
    __table_args__ = (
        UniqueConstraint("user_id", "client_id", name="uq_ideas_user_client_id"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    client_id = Column(String(64), nullable=False)
    content = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    category_links = relationship(
        "IdeaCategoryLink",
        back_populates="idea",
        cascade="all, delete-orphan",
    )


class IdeaCategoryLink(Base):
    __tablename__ = "idea_category_links"
    __table_args__ = (
        UniqueConstraint("idea_id", "category_id", name="uq_idea_category_links_idea_category"),
    )

    id = Column(Integer, primary_key=True, index=True)
    idea_id = Column(Integer, ForeignKey("ideas.id", ondelete="CASCADE"), nullable=False, index=True)
    category_id = Column(
        Integer, ForeignKey("idea_categories.id", ondelete="CASCADE"), nullable=False, index=True
    )

    idea = relationship("Idea", back_populates="category_links")
    category = relationship("IdeaCategory")
