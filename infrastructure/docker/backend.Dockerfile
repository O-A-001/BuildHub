# BuildHub backend image (Django + DRF + Channels + Celery)
FROM python:3.11-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# System deps (psycopg needs libpq at runtime; build tools for wheels).
RUN apt-get update && apt-get install -y --no-install-recommends \
        build-essential libpq-dev curl \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements /app/requirements
RUN pip install -r requirements/base.txt

COPY backend /app

# Non-root user.
RUN useradd -m appuser && chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

# Default command is overridden per-service in docker-compose.
CMD ["daphne", "-b", "0.0.0.0", "-p", "8000", "config.asgi:application"]
