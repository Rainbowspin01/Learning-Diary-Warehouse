"""contracts / contract_risks 表：合同审查主表与风险条款明细。"""

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, CreatedAtMixin, UUIDPrimaryKeyMixin


class Contract(UUIDPrimaryKeyMixin, CreatedAtMixin, Base):
    __tablename__ = "contracts"

    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
    )
    title: Mapped[str] = mapped_column(String(256), nullable=False)
    contract_type: Mapped[str] = mapped_column(String(16), nullable=False, default="rent")
    safety_score: Mapped[int | None] = mapped_column(Integer)
    summary: Mapped[str | None] = mapped_column(Text)

    # 隐私与生命周期
    burn_after_read: Mapped[bool] = mapped_column(default=False, nullable=False)
    privacy_shield_enabled: Mapped[bool] = mapped_column(default=True, nullable=False)

    # 原图页元数据、OCR 行号坐标映射、隐私打码坐标、缺失条款
    pages_meta: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    ocr_lines: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    mask_bboxes: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    missing_clauses: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    risks: Mapped[list["ContractRisk"]] = relationship(
        back_populates="contract",
        cascade="all, delete-orphan",
    )


class ContractRisk(UUIDPrimaryKeyMixin, CreatedAtMixin, Base):
    __tablename__ = "contract_risks"

    contract_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("contracts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    level: Mapped[str] = mapped_column(String(8), nullable=False)
    category_tag: Mapped[str] = mapped_column(String(64), nullable=False)
    line_indices: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    bboxes: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    quote_text: Mapped[str] = mapped_column(Text, nullable=False)
    plain_explain: Mapped[str] = mapped_column(Text, nullable=False)
    loss_estimate: Mapped[str | None] = mapped_column(Text)
    law_ref: Mapped[str | None] = mapped_column(String(256))
    law_content: Mapped[str | None] = mapped_column(Text)
    rewrite_clause: Mapped[str | None] = mapped_column(Text)
    negotiation_scripts: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    contract: Mapped[Contract] = relationship(back_populates="risks")
