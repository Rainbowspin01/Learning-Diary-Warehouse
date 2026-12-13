"""本地中文 Embedding 服务。

DeepSeek 官方不提供 Embedding 接口，因此统一使用本地轻量模型（fastembed）。
模型不可用或首次下载失败时自动降级为「关键词召回」模式，绝不阻塞服务启动。
"""

import logging

from app.config import settings

logger = logging.getLogger("contractlens.embedding")


class EmbeddingService:
    def __init__(self) -> None:
        self._model = None
        self._unavailable = not settings.embedding_enabled
        if self._unavailable:
            logger.warning("EMBEDDING_ENABLED=false，法律条文将使用关键词召回模式")

    @property
    def available(self) -> bool:
        return self._ensure_model() is not None

    def _ensure_model(self):
        if self._model is not None or self._unavailable:
            return self._model
        try:
            from fastembed import TextEmbedding

            settings.embedding_cache_dir.mkdir(parents=True, exist_ok=True)
            self._model = TextEmbedding(
                model_name=settings.embedding_model,
                cache_dir=str(settings.embedding_cache_dir),
            )
            logger.info("本地 Embedding 模型加载成功：%s", settings.embedding_model)
        except Exception as exc:
            self._unavailable = True
            logger.warning(
                "本地 Embedding 模型不可用（%s），已自动降级为关键词召回模式；"
                "法律条文仍可正常入库与检索",
                exc,
            )
        return self._model

    def embed_documents(self, texts: list[str]) -> list[list[float]] | None:
        """返回与输入等长的向量列表；任何异常均返回 None 表示应降级。"""
        model = self._ensure_model()
        if model is None:
            return None
        try:
            vectors = [[float(value) for value in vec] for vec in model.embed(texts, batch_size=16)]
        except Exception as exc:
            self._unavailable = True
            logger.warning("Embedding 计算失败（%s），本次导入降级为关键词模式", exc)
            return None

        if vectors and len(vectors[0]) != settings.embedding_dim:
            self._unavailable = True
            logger.warning(
                "Embedding 维度 %d 与 EMBEDDING_DIM=%d 不一致，降级为关键词模式",
                len(vectors[0]),
                settings.embedding_dim,
            )
            return None
        return vectors

    def embed_query(self, text: str) -> list[float] | None:
        """单条查询向量化；不可用时返回 None，由调用方降级为关键词召回。"""
        vectors = self.embed_documents([text])
        return vectors[0] if vectors else None


embedding_service = EmbeddingService()
