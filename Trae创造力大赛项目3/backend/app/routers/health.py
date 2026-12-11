"""健康检查路由：数据库连通性、pgvector 扩展、种子数据量、DeepSeek 配置状态。"""

import logging

from fastapi import APIRouter
from sqlalchemy import text

from app.config import settings
from app.database import SessionLocal
from app.schemas.health import DatabaseStatus, EmbeddingStatus, HealthResponse, TableCounts

logger = logging.getLogger("contractlens.health")

router = APIRouter()

TABLE_NAMES = ("users", "contracts", "contract_risks", "law_chunks", "community_traps")


@router.get("/health", response_model=HealthResponse, summary="健康检查")
async def health_check() -> HealthResponse:
    database = DatabaseStatus(connected=False, pgvector_enabled=False)
    tables = TableCounts()
    laws_with_embedding = 0

    try:
        async with SessionLocal() as session:
            await session.execute(text("SELECT 1"))
            database.connected = True

            vector_version = await session.scalar(
                text("SELECT extversion FROM pg_extension WHERE extname = 'vector'")
            )
            if vector_version:
                database.pgvector_enabled = True
                database.pgvector_version = str(vector_version)

            for table in TABLE_NAMES:
                value = await session.scalar(text(f"SELECT count(*) FROM {table}"))
                setattr(tables, table, int(value or 0))

            laws_with_embedding = int(
                await session.scalar(
                    text("SELECT count(*) FROM law_chunks WHERE embedding IS NOT NULL")
                )
                or 0
            )
    except Exception as exc:  # 数据库未就绪时仍需返回 200，供前端展示降级提示
        logger.warning("健康检查：数据库不可用 -> %s", exc)
        database.error = str(exc)[:300]

    healthy = database.connected and database.pgvector_enabled
    embedding_mode = "vector" if settings.embedding_enabled and laws_with_embedding else "keyword"

    return HealthResponse(
        status="ok" if healthy else "degraded",
        app=settings.app_name,
        version=settings.app_version,
        environment=settings.app_env,
        database=database,
        tables=tables,
        embedding=EmbeddingStatus(
            enabled=settings.embedding_enabled,
            mode=embedding_mode,
            model=settings.embedding_model,
            laws_with_embedding=laws_with_embedding,
        ),
        deepseek_configured=settings.deepseek_configured,
    )
