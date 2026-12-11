"""演示兜底路由：返回 3 份高危预设合同（Phase 5 补齐资产后自动生效）。"""

from fastapi import APIRouter

from app.services import demo_service

router = APIRouter()


@router.get("/presets", summary="获取演示预设合同")
async def get_demo_presets() -> list[dict]:
    return demo_service.load_presets()
