"""law_chunks 表：法律条文切片与本地 Embedding 向量（pgvector）。"""

from sqlalchemy import Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from pgvector.sqlalchemy import Vector

from app.config import settings
from app.models.base import Base


class LawChunk(Base):
    __tablename__ = "law_chunks"
    __table_args__ = (
        Index(
            "idx_law_chunks_embedding",
            "embedding",
            postgresql_using="ivfflat",
            postgresql_with={"lists": 50},
            postgresql_ops={"embedding": "vector_cosine_ops"},
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    contract_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    law_name: Mapped[str] = mapped_column(String(128), nullable=False)
    article_no: Mapped[str] = mapped_column(String(64), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    # 维度与本地 Embedding 模型保持一致；模型不可用时为 NULL，降级为关键词召回
    embedding: Mapped[list[float] | None] = mapped_column(Vector(settings.embedding_dim))
