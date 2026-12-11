"""AI 谈判预演沙盒的请求 / 响应 Schema。"""

from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.config import settings

OpponentRole = Literal["landlord", "hr", "platform", "merchant"]


class NegotiationMessage(BaseModel):
    role: Literal["user", "opponent"]
    content: str = Field(min_length=1, max_length=2000)


class NegotiationRequest(BaseModel):
    contract_type: Literal["rent", "labor", "gig", "consume"] = "rent"
    role: OpponentRole
    risk_tag: str = Field(min_length=1, max_length=64)
    quote_text: str = Field(default="", max_length=2000)
    rewrite_clause: str = Field(default="", max_length=2000)
    history: list[NegotiationMessage] = Field(default_factory=list)

    @field_validator("history")
    @classmethod
    def _limit_history(cls, value: list[NegotiationMessage]) -> list[NegotiationMessage]:
        """限制历史轮次，超出时仅保留最近 N 条，避免 Prompt 过长与费用失控。"""
        limit = settings.negotiation_max_history
        return value[-limit:] if len(value) > limit else value


class NegotiationResponse(BaseModel):
    opponent_reply: str
    coach_tip: str
    suggested_reply: str
    """true = 大模型未参与，为模板降级回复（前端需明确标注，不得冒充真实 AI）"""
    fallback: bool = False
