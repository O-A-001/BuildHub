# BuildHub backend (Django + DRF + Channels + Celery) — multi-stage.
# Build context = ./backend (see docker-compose). .venv/caches are
# .dockerignored, so the context stays tiny.
#
# The runtime deps (psycopg[binary], argon2-cffi, cryptography, ...) all ship
# manylinux binary wheels, so NO compiler/build-essential is required — the
# runtime image contains only Python + the virtualenv + the app.

# ---- builder: create an isolated virtualenv with all deps ----
FROM python:3.11-slim AS builder
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app
COPY requirements/ ./requirements/
RUN python -m venv /opt/venv \
    && /opt/venv/bin/pip install --upgrade pip \
    && /opt/venv/bin/pip install -r requirements/base.txt

# ---- runtime: minimal image, non-root, no build tools ----
FROM python:3.11-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH" \
    DJANGO_SETTINGS_MODULE=config.settings.local \
    TZ=Asia/Dushanbe
WORKDIR /app

COPY --from=builder /opt/venv /opt/venv
COPY . /app

# Non-root user owning the app.
RUN useradd -m -u 10001 appuser \
    && chmod +x /app/docker-entrypoint.sh \
    && chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

ENTRYPOINT ["bash", "/app/docker-entrypoint.sh"]
CMD ["daphne", "-b", "0.0.0.0", "-p", "8000", "config.asgi:application"]

# ---- test: runtime + dev/test tooling (used by docker-compose.test.yml) ----
FROM runtime AS test
USER root
RUN /opt/venv/bin/pip install --no-cache-dir -r /app/requirements/dev.txt
USER appuser
ENTRYPOINT []
CMD ["pytest"]
