from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.sql import func

from core.database import Base


class LowEnergyItem(Base):
    __tablename__ = "low_energy_items"
    __table_args__ = (
        UniqueConstraint("user_id", "client_id", name="uq_low_energy_items_user_client_id"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    client_id = Column(String(64), nullable=False)
    text = Column(String(512), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
