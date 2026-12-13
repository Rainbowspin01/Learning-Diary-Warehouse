FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app/backend

# RapidOCR(OpenCV) 运行所需的最小系统库
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt ./requirements.txt
RUN pip install -r requirements.txt

COPY backend/app ./app
# 知识库随镜像内置一份，docker-compose 中会用只读挂载覆盖为宿主目录
COPY knowledge_base /app/knowledge_base
ENV KNOWLEDGE_BASE_DIR=/app/knowledge_base

EXPOSE 8000

# Render 会注入 PORT（默认 10000），本地 / docker-compose 缺省 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
