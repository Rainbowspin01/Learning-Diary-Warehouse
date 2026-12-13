"""community_traps 表：公益避坑基因库（已二次脱敏的霸王条款样本）。"""

from sqlalchemy import Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, CreatedAtMixin, UUIDPrimaryKeyMixin


class CommunityTrap(UUIDPrimaryKeyMixin, CreatedAtMixin, Base):
    __tablename__ = "community_traps"

    contract_type: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    city: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    risk_tag: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    masked_clause: Mapped[str] = mapped_column(Text, nullable=False)
    plain_warning: Mapped[str] = mapped_column(Text, nullable=False)
    counter_clause: Mapped[str] = mapped_column(Text, nullable=False)
    law_ref: Mapped[str | None] = mapped_column(String(256))
    hit_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="approved")
