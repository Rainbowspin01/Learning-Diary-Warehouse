"""启动时种子导入：law_chunks 与 community_traps 为空时自动写入知识库数据。"""

import json
import logging
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import SessionLocal
from app.models import CommunityTrap, LawChunk
from app.services.embedding_service import embedding_service

logger = logging.getLogger("contractlens.seed")

LAW_REQUIRED_FIELDS = ("contract_type", "law_name", "article_no", "content")
TRAP_REQUIRED_FIELDS = (
    "contract_type",
    "city",
    "risk_tag",
    "masked_clause",
    "plain_warning",
    "counter_clause",
)


def _load_seed_json(path: Path) -> list[dict]:
    if not path.exists():
        raise FileNotFoundError(f"种子文件不存在：{path}")
    with path.open("r", encoding="utf-8") as handle:
        data = json.load(handle)
    if not isinstance(data, list):
        raise ValueError(f"种子文件格式错误（应为数组）：{path}")
    return data


def _parse_created_at(value: str | None) -> datetime:
    if value:
        try:
            return datetime.fromisoformat(value).replace(tzinfo=timezone.utc)
        except ValueError:
            logger.warning("社区种子 created_at 解析失败（%s），改用当前时间", value)
    return datetime.now(timezone.utc)


async def _seed_laws(session: AsyncSession) -> dict[str, int]:
    existing = int(await session.scalar(select(func.count()).select_from(LawChunk)) or 0)
    if existing:
        logger.info("law_chunks 已有 %d 条数据，跳过种子导入", existing)
        return {"laws": existing, "laws_with_embedding": 0}

    rows = _load_seed_json(settings.laws_seed_path)
    valid_rows = [row for row in rows if all(row.get(field) for field in LAW_REQUIRED_FIELDS)]
    if len(valid_rows) != len(rows):
        logger.warning("laws_seed.json 中有 %d 条记录缺少必填字段，已跳过", len(rows) - len(valid_rows))
    if not valid_rows:
        raise ValueError("laws_seed.json 中没有可导入的法条记录")

    # 一次性批量向量化；失败则整体降级为关键词召回（embedding 留空）
    contents = [f"{row['law_name']}{row['article_no']}：{row['content']}" for row in valid_rows]
    vectors = embedding_service.embed_documents(contents)
    if vectors is None:
        logger.warning("本次法条导入不写入向量，检索将走关键词召回模式")

    for index, row in enumerate(valid_rows):
        session.add(
            LawChunk(
                contract_type=row["contract_type"],
                law_name=row["law_name"],
                article_no=row["article_no"],
                content=row["content"],
                embedding=vectors[index] if vectors else None,
            )
        )
    await session.commit()

    with_embedding = len(vectors) if vectors else 0
    logger.info("law_chunks 种子导入完成：%d 条，其中向量化 %d 条", len(valid_rows), with_embedding)
    return {"laws": len(valid_rows), "laws_with_embedding": with_embedding}


async def _seed_community(session: AsyncSession) -> dict[str, int]:
    existing = int(await session.scalar(select(func.count()).select_from(CommunityTrap)) or 0)
    if existing:
        logger.info("community_traps 已有 %d 条数据，跳过种子导入", existing)
        return {"community_traps": existing}

    rows = _load_seed_json(settings.community_seed_path)
    valid_rows = [row for row in rows if all(row.get(field) for field in TRAP_REQUIRED_FIELDS)]
    if len(valid_rows) != len(rows):
        logger.warning(
            "community_seed.json 中有 %d 条记录缺少必填字段，已跳过",
            len(rows) - len(valid_rows),
        )
    if not valid_rows:
        raise ValueError("community_seed.json 中没有可导入的样本")

    for row in valid_rows:
        session.add(
            CommunityTrap(
                contract_type=row["contract_type"],
                city=row["city"],
                risk_tag=row["risk_tag"],
                masked_clause=row["masked_clause"],
                plain_warning=row["plain_warning"],
                counter_clause=row["counter_clause"],
                law_ref=row.get("law_ref"),
                hit_count=int(row.get("hit_count", 0)),
                status=row.get("status", "approved"),
                created_at=_parse_created_at(row.get("created_at")),
            )
        )
    await session.commit()
    logger.info("community_traps 种子导入完成：%d 条", len(valid_rows))
    return {"community_traps": len(valid_rows)}


async def seed_all() -> dict[str, int]:
    """幂等导入：仅在对应表为空时写入，返回本次导入统计。"""
    async with SessionLocal() as session:
        result = await _seed_laws(session)
        result.update(await _seed_community(session))
    return result
