FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DEFAULT_TIMEOUT=120 \
    PIP_RETRIES=10

WORKDIR /srv

# Dependencies first (cached layer), then the code. Retry loop for unreliable networks.
COPY pyproject.toml .
RUN --mount=type=cache,target=/root/.cache/pip \
    mkdir -p account_service && touch account_service/__init__.py \
    && for i in 1 2 3 4 5; do pip install . && break; sleep 5; done \
    && python -c "import fastapi, jwt, psycopg_pool"

COPY account_service ./account_service

EXPOSE 8002
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=5 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8002/health')"
CMD ["uvicorn", "account_service.main:app", "--host", "0.0.0.0", "--port", "8002"]
