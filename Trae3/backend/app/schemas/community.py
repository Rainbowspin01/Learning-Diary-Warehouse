"""公益避坑基因库的请求 / 响应 Schema。"""

from typing import Literal

from pydantic import BaseModel, Field


class CommunityTrapItem(BaseModel):
    id: str
    contract_type: str
    city: str
    risk_tag: str
    masked_clause: str
    plain_warning: str
    counter_clause: str
    law_ref: str | None = None
    hit_count: int = 0
    status: str = "approved"
    created_at: str


class CommunityStats(BaseModel):
    total_contracts_audited: int = 0
    total_traps_found: int = 0
    cities_covered: int = 0
    estimated_loss_saved_wan: float = 0


class CommunityListResponse(BaseModel):
    stats: CommunityStats
    items: list[CommunityTrapItem]
    total: int
    page: int
    page_size: int


class CommunityTrapCreate(BaseModel):
    contract_type: Literal["rent", "labor", "gig", "consume"]
    city: str = Field(min_length=1, max_length=32)
    risk_tag: str = Field(min_length=1, max_length=64)
    masked_clause: str = Field(min_length=5, max_length=1000)
    plain_warning: str = Field(min_length=5, max_length=1000)
    counter_clause: str = Field(min_length=5, max_length=1000)
    law_ref: str | None = Field(default=None, max_length=256)
