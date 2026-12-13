"""应用入口：CORS、静态页图、生命周期钩子（建表 + 种子导入）与路由挂载。"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.database import close_database, init_database
from app.routers import community, contracts, demo, health, negotiation
from app.services.seed_service import seed_all

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("contractlens")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("正在初始化数据库并检查知识库种子数据...")
    settings.pages_dir.mkdir(parents=True, exist_ok=True)
    try:
        await init_database()
        seeded = await seed_all()
        app.state.db_ready = True
        logger.info("启动自检完成：%s", seeded)
    except Exception as exc:
        # 数据库暂不可用时仍需让服务起来，健康检查会如实上报 degraded，避免前端白屏
        app.state.db_ready = False
        logger.error("数据库初始化或种子导入失败，服务以降级模式启动：%s", exc)

    yield

    await close_database()


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="AI 普惠普法与公益避坑平台后端（Phase 2：AI 核心链路）",
    lifespan=lifespan,
)

cors_origins = settings.cors_origins_list
app.add_middleware(
    CORSMiddleware,
    # 未配置白名单时放行全部来源（仅建议临时排查用）；配置后严格按白名单放行 Trae 前端域名
    allow_origins=cors_origins or ["*"],
    allow_credentials=bool(cors_origins),
    allow_methods=["*"],
    allow_headers=["*"],
)
logger.info("CORS 白名单：%s", ", ".join(cors_origins) if cors_origins else "未配置（放行全部来源）")

# 非焚毁模式的页图静态目录（焚毁模式页图只走内存接口）
settings.upload_dir.mkdir(parents=True, exist_ok=True)
app.mount("/static", StaticFiles(directory=str(settings.upload_dir)), name="static")

app.include_router(health.router, prefix="/api", tags=["health"])
app.include_router(contracts.router, prefix="/api/contracts", tags=["contracts"])
app.include_router(negotiation.router, prefix="/api/negotiation", tags=["negotiation"])
app.include_router(community.router, prefix="/api/community", tags=["community"])
app.include_router(demo.router, prefix="/api/demo", tags=["demo"])


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """兜底异常处理：返回结构化中文错误，绝不让前端拿到裸 500。"""
    logger.exception("未处理异常 %s %s：%s", request.method, request.url.path, exc)
    return JSONResponse(
        status_code=500,
        content={
            "code": "INTERNAL_ERROR",
            "message": "服务开小差了，请稍后重试；答辩演示可切换演示模式继续体验。",
        },
    )
