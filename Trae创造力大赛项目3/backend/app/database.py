"""数据库连接与建表初始化（Async SQLAlchemy + pgvector）。"""

import logging

from sqlalchemy import text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.config import settings

# 导入 models 包会注册全部 ORM 表，供 create_all 建表使用
from app.models import Base

logger = logging.getLogger("contractlens.database")

engine = create_async_engine(
    settings.database_url,
    echo=settings.sql_echo,
    pool_pre_ping=True,
)

SessionLocal = async_sessionmaker(engine, expire_on_commit=False)


async def init_database() -> None:
    """启用 vector 扩展并自动建表（幂等，可重复执行）。"""
    async with engine.begin() as conn:
        await conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    logger.info("数据库初始化完成：pgvector 扩展已启用，5 张业务表已就绪")


async def close_database() -> None:
    await engine.dispose()
