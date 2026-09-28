FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DEFAULT_TIMEOUT=120 \
    PIP_RETRIES=10 \
    HF_HOME=/models

WORKDIR /srv

# pip cache is a BuildKit cache mount (not in the image): downloads survive failed attempts and
# rebuilds. The retry loop covers truncated index responses on unreliable networks.
# CPU-only torch (~200 MB) instead of the default CUDA build (~2 GB). A wheel pre-downloaded into
# wheels/ (see README) is used if present; otherwise it is downloaded.
COPY wheels /wheels
RUN --mount=type=cache,target=/root/.cache/pip \
    for i in 1 2 3 4 5; do pip install torch --find-links /wheels --index-url https://download.pytorch.org/whl/cpu && break; sleep 5; done
COPY requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip \
    for i in 1 2 3 4 5; do pip install -r requirements.txt && break; sleep 5; done \
    && python -c "import sentence_transformers, fastapi, uvicorn"

COPY app ./app

EXPOSE 8001
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8001/health')"
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8001"]
