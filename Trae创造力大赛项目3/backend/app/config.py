"""应用配置：统一从根目录 .env / 环境变量读取，禁止在代码中硬编码密钥。"""

from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/app/config.py -> 项目根目录
PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_KNOWLEDGE_BASE_DIR = PROJECT_ROOT / "knowledge_base"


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

    # 本地开发占位默认值，真实密码必须来自 .env / 环境变量
    database_url: str = (
        "postgresql+asyncpg://contractlens:please_change_me@localhost:5432/contractlens"
    )
    sql_echo: bool = False

    cors_origins: str = (
        "http://localhost:3000,http://localhost:3001,"
        "http://127.0.0.1:3000,http://127.0.0.1:3001"
    )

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
