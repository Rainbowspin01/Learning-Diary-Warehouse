"""AI 谈判预演沙盒路由。"""

import logging

from fastapi import APIRouter

from app.errors import api_error
from app.schemas.negotiation import NegotiationRequest, NegotiationResponse
from app.services import llm_analyzer

logger = logging.getLogger("contractlens.negotiation")

router = APIRouter()


@router.post("/simulate", response_model=NegotiationResponse, summary="AI 谈判预演")
async def simulate_negotiation(payload: NegotiationRequest):
    try:
        data = await llm_analyzer.simulate_negotiation(
            contract_type=payload.contract_type,
            role=payload.role,
            risk_tag=payload.risk_tag,
            quote_text=payload.quote_text,
            rewrite_clause=payload.rewrite_clause,
            history=[item.model_dump() for item in payload.history],
        )
    except Exception as exc:
        logger.exception("谈判预演未预期异常：%s", exc)
        return api_error(500, "NEGOTIATION_FAILED", "谈判预演暂时不可用，请稍后重试或使用演示模式。")

    # 未配置 Key / 调用失败时服务层已降级为模板话术，并带 fallback=true，前端据此标注「演示回复」
    return NegotiationResponse(**data)
