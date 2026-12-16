import enum

from sqlalchemy import Boolean, Column, DateTime, Enum, ForeignKey, Integer, String, Table
from sqlalchemy.orm import relationship
from sqlalchemy.sql import expression, func

from core.database import Base


class LeetCodeDifficulty(str, enum.Enum):
    EASY = "easy"
    MEDIUM = "medium"
    HARD = "hard"


leetcode_question_algorithms = Table(
    "leetcode_question_algorithms",
    Base.metadata,
    Column("question_id", Integer, ForeignKey("leetcode_questions.id", ondelete="CASCADE"), primary_key=True),
    Column("algorithm_id", Integer, ForeignKey("leetcode_algorithms.id", ondelete="CASCADE"), primary_key=True),
)


class LeetCodeAlgorithm(Base):
    __tablename__ = "leetcode_algorithms"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(150), nullable=False)


class LeetCodeQuestion(Base):
    __tablename__ = "leetcode_questions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(300), nullable=False)
    url = Column(String(1000), nullable=False)
    difficulty = Column(Enum(LeetCodeDifficulty), nullable=False)
    is_reviewed = Column(Boolean, nullable=False, default=False)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    is_highlighted = Column(Boolean, nullable=False, server_default=expression.false(), default=False)
    highlighted_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    algorithms = relationship("LeetCodeAlgorithm", secondary=leetcode_question_algorithms, backref="questions")
