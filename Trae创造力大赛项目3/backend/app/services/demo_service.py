"""演示兜底服务：读取 knowledge_base/demo_presets.json（Phase 5 补齐演示资产）。"""

from __future__ import annotations

import json
import logging

from app.config import settings

logger = logging.getLogger("contractlens.demo")


def load_presets() -> list[dict]:
    """读取演示预设合同；文件不存在或格式异常时返回空列表，不影响服务运行。"""
    path = settings.demo_presets_path
    if not path.exists():
        logger.info("演示预设文件尚未生成（Phase 5 补齐）：%s", path)
        return []

    try:
        with path.open("r", encoding="utf-8") as handle:
            data = json.load(handle)
    except Exception as exc:
        logger.warning("演示预设文件解析失败：%s", exc)
        return []

    if isinstance(data, list):
        return [item for item in data if isinstance(item, dict)]
    if isinstance(data, dict):
        presets = data.get("presets")
        if isinstance(presets, list):
            return [item for item in presets if isinstance(item, dict)]
    logger.warning("演示预设文件结构异常（应为数组或含 presets 数组的对象）")
    return []
