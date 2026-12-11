"""法律 RAG 检索服务：pgvector 向量召回优先，关键词/SQL 召回兜底。

同时负责加载 checklists.json 中对应合同类型的「必含保护条款清单」。
"""

from __future__ import annotations

import asyncio
import json
import logging
from dataclasses import dataclass

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import LawChunk
from app.services.embedding_service import embedding_service

logger = logging.getLogger("contractlens.rag")

# 风险语义关键词词典：Embedding 不可用时用于关键词召回
KEYWORD_LEXICON = (
    "押金",
    "违约金",
    "提前退租",
    "转租",
    "涨租",
    "租金",
    "维修",
    "保洁",
    "水电",
    "物业",
    "定金",
    "试用期",
    "社保",
    "公积金",
    "加班",
    "工资",
    "竞业限制",
    "培训",
    "服务期",
    "培训贷",
    "经济补偿",
    "解除劳动",
    "工伤",
    "劳务派遣",
    "个体户",
    "罚款",
    "结算",
    "提现",
    "保险",
    "预付",
    "退费",
    "有效期",
    "自动续费",
    "概不退",
    "格式条款",
    "免责",
    "人身损害",
    "赔偿",
    "解释权",
    "退货",
    "三倍",
    "双倍",
    "扣押",
    "身份证",
    "担保",
    "财物",
    "最低工资",
    "考勤",
    "规章制度",
    "书面通知",
    "赔偿损失",
    "书面形式",
)


@dataclass
class LawHit:
    law_name: str
    article_no: str
    content: str
    contract_type: str
    score: float = 0.0

    @property
    def short_law_name(self) -> str:
        return self.law_name.replace("中华人民共和国", "")

    @property
    def ref(self) -> str:
        return f"《{self.short_law_name}》{self.article_no}"

    def as_prompt_line(self) -> str:
        return f"- {self.ref}：{self.content}"


@dataclass
class Checklist:
    label: str
    items: list[dict]


_checklist_cache: dict[str, object] = {"mtime": None, "data": {}}


def load_checklist(contract_type: str) -> Checklist:
    """加载必含保护条款清单；文件缺失或解析失败时返回空清单，不阻塞主流程。"""
    path = settings.checklists_path
    if not path.exists():
        logger.warning("必含条款清单不存在：%s", path)
        return Checklist(label="", items=[])

    try:
        mtime = path.stat().st_mtime
        if _checklist_cache["mtime"] != mtime:
            with path.open("r", encoding="utf-8") as handle:
                _checklist_cache["data"] = json.load(handle)
            _checklist_cache["mtime"] = mtime
    except Exception as exc:
        logger.warning("必含条款清单读取失败：%s", exc)
        return Checklist(label="", items=[])

    data = _checklist_cache["data"] or {}
    if contract_type == "auto":
        merged: list[dict] = []
        for key in ("rent", "labor", "gig", "consume"):
            merged.extend(list((data.get(key) or {}).get("items", []))[:2])
        return Checklist(label="通用合同（自动识别）", items=merged)

    entry = data.get(contract_type) or {}
    return Checklist(label=str(entry.get("label", "")), items=list(entry.get("items", [])))


def _extract_keywords(query_text: str, limit: int = 10) -> list[str]:
    hits: list[str] = []
    for keyword in KEYWORD_LEXICON:
        if keyword in query_text:
            hits.append(keyword)
        if len(hits) >= limit:
            break
    return hits


def _allowed_types(contract_type: str) -> list[str]:
    if contract_type in {"rent", "labor", "gig", "consume"}:
        return [contract_type, "general"]
    return ["general", "rent", "labor", "gig"]


async def _vector_search(
    session: AsyncSession,
    contract_type: str,
    query_text: str,
    top_k: int,
) -> list[LawHit]:
    vectors = await asyncio.to_thread(embedding_service.embed_documents, [query_text[:1500]])
    if not vectors:
        return []
    query_vector = vectors[0]

    statement = (
        select(LawChunk)
        .where(
            LawChunk.embedding.is_not(None),
            LawChunk.contract_type.in_(_allowed_types(contract_type)),
        )
        .order_by(LawChunk.embedding.cosine_distance(query_vector))
        .limit(top_k)
    )
    rows = (await session.scalars(statement)).all()
    logger.info("RAG 向量召回 %d 条法条（contract_type=%s）", len(rows), contract_type)
    return [
        LawHit(
            law_name=row.law_name,
            article_no=row.article_no,
            content=row.content,
            contract_type=row.contract_type,
            score=1.0,
        )
        for row in rows
    ]


async def _keyword_search(
    session: AsyncSession,
    contract_type: str,
    query_text: str,
    top_k: int,
) -> list[LawHit]:
    keywords = _extract_keywords(query_text)
    allowed_types = _allowed_types(contract_type)

    statement = select(LawChunk).where(LawChunk.contract_type.in_(allowed_types))
    if keywords:
        statement = statement.where(
            or_(*[LawChunk.content.like(f"%{keyword}%") for keyword in keywords])
        )
    rows = (await session.scalars(statement.limit(top_k * 3))).all()

    if not rows:
        rows = (
            await session.scalars(
                select(LawChunk).where(LawChunk.contract_type.in_(allowed_types)).limit(top_k)
            )
        ).all()

    scored = []
    for row in rows:
        matched = sum(1 for keyword in keywords if keyword in row.content)
        priority = 1 if row.contract_type == contract_type else 0
        scored.append((priority, matched, row))
    scored.sort(key=lambda item: (item[0], item[1]), reverse=True)

    result = [
        LawHit(
            law_name=row.law_name,
            article_no=row.article_no,
            content=row.content,
            contract_type=row.contract_type,
            score=float(matched),
        )
        for _, matched, row in scored[:top_k]
    ]
    logger.info(
        "RAG 关键词召回 %d 条法条（关键词=%s）",
        len(result),
        ",".join(keywords) or "无",
    )
    return result


async def retrieve_laws(
    session: AsyncSession | None,
    contract_type: str,
    query_text: str,
    top_k: int | None = None,
) -> list[LawHit]:
    """优先向量检索，失败或不可用时退回关键词召回；数据库不可用返回空列表。"""
    if session is None:
        logger.warning("数据库不可用，跳过法律条文召回")
        return []

    limit = top_k or settings.rag_top_k
    try:
        hits = await _vector_search(session, contract_type, query_text, limit)
        if hits:
            return hits
    except Exception as exc:
        logger.warning("向量检索失败，降级为关键词召回：%s", exc)

    try:
        return await _keyword_search(session, contract_type, query_text, limit)
    except Exception as exc:
        logger.warning("关键词召回失败：%s", exc)
        return []
