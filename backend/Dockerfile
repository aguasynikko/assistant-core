# Build context is the repo root (docker-compose sets it) so tenant configs are baked into the image.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DEFAULT_TIMEOUT=120 \
    PIP_RETRIES=10 \
    TENANTS_DIR=/srv/tenants \
    LITELLM_LOCAL_MODEL_COST_MAP=True

WORKDIR /srv/backend

# Install dependencies first (cached layer), then the app code.
COPY backend/pyproject.toml .
RUN --mount=type=cache,target=/root/.cache/pip \
    mkdir -p app && touch app/__init__.py \
    && for i in 1 2 3 4 5; do pip install . && break; sleep 5; done \
    && python -c "import litellm, langfuse, fastapi, psycopg_pool, lingua"

COPY backend/app ./app
COPY tenants /srv/tenants

EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=5s --start-period=90s --retries=6 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')"
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
