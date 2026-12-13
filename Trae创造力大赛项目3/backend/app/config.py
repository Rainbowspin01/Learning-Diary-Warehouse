"""应用配置：统一从根目录 .env / 环境变量读取，禁止在代码中硬编码密钥。"""

from functools import lru_cache
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/app/config.py -> 项目根目录
PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_KNOWLEDGE_BASE_DIR = PROJECT_ROOT / "knowledge_base"

# asyncpg 支持这些 ssl 取值；Render / Neon 常给出 sslmode=require
_SSLMODE_TO_SSL = {
    "disable": "disable",
    "allow": "allow",
    "prefer": "prefer",
    "require": "require",
    "verify-ca": "verify-ca",
    "verify-full": "verify-full",
}


def normalize_database_url(url: str) -> str:
    """把 Render / Neon 常见的连接串转换成 SQLAlchemy + asyncpg 可用的形式。

    - postgres:// / postgresql:// → postgresql+asyncpg://
    - sslmode=require 等 → asyncpg 认识的 ssl=require
    - 去掉 asyncpg 不接受的 channel_binding 参数
    """
    raw = (url or "").strip()
    if not raw:
        return raw

    scheme, _, rest = raw.partition("://")
    if not _:
        return raw
    base_scheme = scheme.split("+", 1)[0].lower()
    if base_scheme in {"postgres", "postgresql"} and not scheme.endswith("+asyncpg"):
        raw = f"postgresql+asyncpg://{rest}"

    parts = urlsplit(raw)
    query = dict(parse_qsl(parts.query, keep_blank_values=True))
    sslmode = query.pop("sslmode", None)
    query.pop("channel_binding", None)
    if sslmode and "ssl" not in query:
        query["ssl"] = _SSLMODE_TO_SSL.get(sslmode.lower(), sslmode)

    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), parts.fragment))


class Settings(BaseSettings):
    """全局配置项。所有字段均可通过环境变量覆盖。"""

    model_config = SettingsConfigDict(
        env_file=PROJECT_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "合同照妖镜 ContractLens API"
    app_version: str = "0.1.0"
    app_env: str = "development"

    # 监听端口由部署平台的 PORT 环境变量决定（Render 会注入），本地缺省 8000
    port: int = 8000

    # 本地开发占位默认值，真实密码必须来自 .env / 环境变量
    database_url: str = (
        "postgresql+asyncpg://contractlens:please_change_me@localhost:5432/contractlens"
    )
    sql_echo: bool = False

    # CORS 白名单：逗号分隔，生产填 Trae 前端域名；留空则放行全部来源（仅临时使用）
    cors_origins: str = ""

    knowledge_base_dir: Path = Field(default=DEFAULT_KNOWLEDGE_BASE_DIR)

    # 上传与页图存储（非阅后即焚模式下落盘）
    upload_dir: Path = PROJECT_ROOT / "uploads"
    max_upload_size_mb: int = 20
    max_pdf_pages: int = 10
    pdf_render_dpi: int = 200
    # 阅后即焚内存缓存 TTL（秒）与上传会话 TTL
    burn_ttl_seconds: int = 900
    upload_session_ttl_seconds: int = 900

    # DeepSeek
    deepseek_api_key: str = ""
    deepseek_base_url: str = "https://api.deepseek.com"
    deepseek_model: str = "deepseek-chat"
    llm_timeout_seconds: float = 90.0
    llm_temperature: float = 0.2
    rag_top_k: int = 6
    negotiation_max_history: int = 8

    # 本地轻量中文 Embedding（DeepSeek 不提供 Embedding 接口，禁止调用）
    embedding_enabled: bool = True
    embedding_model: str = "BAAI/bge-small-zh-v1.5"
    embedding_dim: int = 512
    embedding_cache_dir: Path = PROJECT_ROOT / ".cache" / "fastembed"

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @field_validator("database_url", mode="before")
    @classmethod
    def _normalize_database_url(cls, value: object) -> str:
        """Neon / Render 连接串统一转换为 asyncpg 可连接形式。"""
        return normalize_database_url(str(value or ""))

    @property
    def database_target(self) -> str:
        """脱敏后的数据库目标，便于启动日志排查（不含账号密码）。"""
        parts = urlsplit(self.database_url)
        host = parts.hostname or "?"
        port = f":{parts.port}" if parts.port else ""
        ssl = dict(parse_qsl(parts.query)).get("ssl", "default")
        return f"{host}{port}{parts.path}?ssl={ssl}"

    @field_validator("knowledge_base_dir", "upload_dir", "embedding_cache_dir", mode="after")
    @classmethod
    def _resolve_relative_path(cls, value: Path) -> Path:
        """相对路径统一相对项目根目录解析，避免从 backend/ 启动时找不到 knowledge_base。"""
        return value if value.is_absolute() else (PROJECT_ROOT / value)

    @property
    def deepseek_configured(self) -> bool:
        return bool(self.deepseek_api_key.strip())

    @property
    def laws_seed_path(self) -> Path:
        return self.knowledge_base_dir / "laws_seed.json"

    @property
    def checklists_path(self) -> Path:
        return self.knowledge_base_dir / "checklists.json"

    @property
    def community_seed_path(self) -> Path:
        return self.knowledge_base_dir / "community_seed.json"

    @property
    def demo_presets_path(self) -> Path:
        return self.knowledge_base_dir / "demo_presets.json"

    @property
    def pages_dir(self) -> Path:
        return self.upload_dir / "pages"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
