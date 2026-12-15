"""公益避坑基因库路由：分页检索、看板统计与二次隐私守门入库。"""

from __future__ import annotations

import logging

from fastapi import APIRouter, Query
from sqlalchemy import func, or_, select

from app.database import SessionLocal
from app.errors import api_error
from app.models import CommunityTrap, Contract, ContractRisk
from app.schemas.community import (
    CommunityListResponse,
    CommunityStats,
    CommunityTrapCreate,
    CommunityTrapItem,
)
from app.services import privacy_shield

logger = logging.getLogger("contractlens.community")

router = APIRouter()

CONTRACT_TYPES = {"rent", "labor", "gig", "consume"}

# 「预估避免潜在损失」的折算单价：每条真实审查命中的风险条款按 1000 元保守估算。
# 该口径只依赖 contract_risks 的真实条数，与社区样本的浏览计数无关。
AVG_LOSS_PER_RISK_YUAN = 1000


def _to_item(trap: CommunityTrap) -> CommunityTrapItem:
    return CommunityTrapItem(
        id=str(trap.id),
        contract_type=trap.contract_type,
        city=trap.city,
        risk_tag=trap.risk_tag,
        masked_clause=trap.masked_clause,
        plain_warning=trap.plain_warning,
        counter_clause=trap.counter_clause,
        law_ref=trap.law_ref,
        hit_count=trap.hit_count,
        status=trap.status,
        created_at=trap.created_at.strftime("%Y-%m-%d"),
    )


@router.get("/traps", response_model=CommunityListResponse, summary="公益避坑库检索")
async def list_traps(
    contract_type: str | None = Query(default=None),
    city: str | None = Query(default=None),
    risk_tag: str | None = Query(default=None),
    q: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
):
    if contract_type and contract_type not in CONTRACT_TYPES:
        return api_error(422, "INVALID_CONTRACT_TYPE", "合同类型仅支持 rent / labor / gig / consume。")

    conditions = [CommunityTrap.status == "approved"]
    if contract_type:
        conditions.append(CommunityTrap.contract_type == contract_type)
    if city:
        conditions.append(CommunityTrap.city == city)
    if risk_tag:
        conditions.append(CommunityTrap.risk_tag.like(f"%{risk_tag}%"))
    if q:
        conditions.append(
            or_(
                CommunityTrap.masked_clause.like(f"%{q}%"),
                CommunityTrap.plain_warning.like(f"%{q}%"),
                CommunityTrap.risk_tag.like(f"%{q}%"),
            )
        )

    try:
        async with SessionLocal() as db:
            total = int(
                await db.scalar(
                    select(func.count()).select_from(CommunityTrap).where(*conditions)
                )
                or 0
            )
            rows = (
                await db.scalars(
                    select(CommunityTrap)
                    .where(*conditions)
                    .order_by(CommunityTrap.hit_count.desc(), CommunityTrap.created_at.desc())
                    .offset((page - 1) * page_size)
                    .limit(page_size)
                )
            ).all()

            audited = int(await db.scalar(select(func.count()).select_from(Contract)) or 0)
            traps_found = int(await db.scalar(select(func.count()).select_from(ContractRisk)) or 0)
            cities = int(
                await db.scalar(
                    select(func.count(func.distinct(CommunityTrap.city))).where(
                        CommunityTrap.status == "approved"
                    )
                )
                or 0
            )
    except Exception as exc:
        logger.error("公益避坑库查询失败：%s", exc)
        return api_error(503, "DB_UNAVAILABLE", "数据库暂时不可用，请稍后重试或使用演示模式。")

    stats = CommunityStats(
        total_contracts_audited=audited,
        total_traps_found=traps_found,
        cities_covered=cities,
        # 估算口径：只取本平台真实审查出的风险条款条数（contract_risks），
        # 按每条风险保守折算 1000 元潜在损失（元 → 万元）；
        # 不再使用社区样本的浏览计数，避免与实际审查量脱节。
        estimated_loss_saved_wan=round(traps_found * AVG_LOSS_PER_RISK_YUAN / 10000, 1),
    )
    return CommunityListResponse(
        stats=stats,
        items=[_to_item(trap) for trap in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.post("/traps", status_code=201, response_model=CommunityTrapItem, summary="贡献脱敏霸王条款")
async def create_trap(payload: CommunityTrapCreate):
    combined = " ".join([payload.masked_clause, payload.plain_warning, payload.counter_clause])
    residual = privacy_shield.find_residual_sensitive(combined)
    if residual:
        return api_error(
            422,
            "PRIVACY_RESIDUAL",
            f"提交内容仍残留{'、'.join(residual)}明文，请先替换为 [已脱敏-手机号] 等占位符后再提交。",
        )

    try:
        async with SessionLocal() as db:
            trap = CommunityTrap(
                contract_type=payload.contract_type,
                city=payload.city.strip(),
                risk_tag=payload.risk_tag.strip(),
                masked_clause=payload.masked_clause.strip(),
                plain_warning=payload.plain_warning.strip(),
                counter_clause=payload.counter_clause.strip(),
                law_ref=(payload.law_ref or "").strip() or None,
                hit_count=1,
                status="approved",
            )
            db.add(trap)
            await db.commit()
            await db.refresh(trap)
    except Exception as exc:
        logger.error("公益库贡献入库失败：%s", exc)
        return api_error(503, "DB_UNAVAILABLE", "数据库暂时不可用，贡献暂未保存，请稍后重试。")

    logger.info("新增公益库样本：%s / %s", trap.city, trap.risk_tag)
    return _to_item(trap)
