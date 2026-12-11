"""健康检查响应 Schema。"""

from typing import Literal

from pydantic import BaseModel, Field


class DatabaseStatus(BaseModel):
    connected: bool = Field(description="是否成功连接 PostgreSQL")
    pgvector_enabled: bool = Field(description="vector 扩展是否已启用")
    pgvector_version: str | None = Field(default=None, description="pgvector 扩展版本")
    error: str | None = Field(default=None, description="连接或查询失败时的错误摘要")


class TableCounts(BaseModel):
    users: int = 0
    contracts: int = 0
    contract_risks: int = 0
    law_chunks: int = 0
    community_traps: int = 0


class EmbeddingStatus(BaseModel):
    enabled: bool = Field(description="配置中是否开启向量化")
    mode: Literal["vector", "keyword"] = Field(description="vector=向量召回，keyword=关键词降级召回")
    model: str
    laws_with_embedding: int = Field(description="已写入向量的法条条数")


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    app: str
    version: str
    environment: str
    database: DatabaseStatus
    tables: TableCounts
    embedding: EmbeddingStatus
    deepseek_configured: bool = Field(description="DeepSeek Key 是否已配置（仅布尔值，不回显内容）")
