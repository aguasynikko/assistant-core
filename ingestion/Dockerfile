FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DEFAULT_TIMEOUT=120 \
    PIP_RETRIES=10 \
    HF_HOME=/models \
    TENANTS_DIR=/tenants

# Docling's PDF backend needs these shared libraries
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /srv
# See ml-service/Dockerfile for why: local wheels/, cache mount and retry loop for unreliable networks.
COPY wheels /wheels
RUN --mount=type=cache,target=/root/.cache/pip \
    for i in 1 2 3 4 5; do pip install torch torchvision --find-links /wheels --index-url https://download.pytorch.org/whl/cpu && break; sleep 5; done
COPY requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip \
    for i in 1 2 3 4 5; do pip install -r requirements.txt && break; sleep 5; done \
    && python -c "import docling, psycopg, pgvector, httpx, yaml"

COPY ingest ./ingest

ENTRYPOINT ["python", "-m", "ingest.cli"]
CMD ["--tenant", "demo-bank"]
