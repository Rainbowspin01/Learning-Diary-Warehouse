FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app/backend

# RapidOCR(OpenCV) 运行所需的最小系统库
# DEBIAN_MIRROR 为空时走官方源；国内 ECS 可传 mirrors.aliyun.com 加速
ARG DEBIAN_MIRROR=
RUN if [ -n "${DEBIAN_MIRROR}" ]; then \
        sed -i "s|deb.debian.org|${DEBIAN_MIRROR}|g" /etc/apt/sources.list.d/debian.sources 2>/dev/null || true; \
        sed -i "s|deb.debian.org|${DEBIAN_MIRROR}|g" /etc/apt/sources.list 2>/dev/null || true; \
    fi \
    && apt-get update \
    && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt ./requirements.txt
# 允许通过构建参数切换 PyPI 源（默认官方源；国内 ECS 可传阿里云镜像）
ARG PIP_INDEX_URL=https://pypi.org/simple
RUN pip install --index-url "${PIP_INDEX_URL}" -r requirements.txt

COPY backend/app ./app
# 知识库随镜像内置一份，docker-compose 中会用只读挂载覆盖为宿主目录
COPY knowledge_base /app/knowledge_base
ENV KNOWLEDGE_BASE_DIR=/app/knowledge_base

EXPOSE 8000

# Render 会注入 PORT（默认 10000），本地 / docker-compose 缺省 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
