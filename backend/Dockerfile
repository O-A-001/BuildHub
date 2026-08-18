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
#
# `staticfiles/` ҳатман ИН ҶО сохта мешавад, на аз ҷониби `collectstatic`.
# Сабаб: дар compose ба ҳамин роҳ volume-и номӣ васл мешавад, ва Docker
# volume-и НАВро аз каталоги образ бо ҳамон соҳиб пур мекунад. Агар каталог
# дар образ НАБОШАД, Docker онро аз номи root месозад — ва `collectstatic`
# аз номи `appuser` бо «Permission denied» меафтод.
RUN useradd -m -u 10001 appuser \
    && chmod +x /app/docker-entrypoint.sh \
    && mkdir -p /app/staticfiles \
    && chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

ENTRYPOINT ["bash", "/app/docker-entrypoint.sh"]
# Сервери пешфарз — gunicorn бо коргари uvicorn (ASGI: HTTP + WebSocket).
#
# `WEB_CONCURRENCY` тағйирёбандаи ХУДИ gunicorn аст: агар он дар муҳит бошад,
# gunicorn шумораи worker-ро аз он мегирад ва ҳеҷ парчами `-w` лозим нест.
# Барои ҳамин ин ҷо `-w` НАДОРАД — рақам аз конфигуратсия меояд, на аз образ
# (docker-compose онро мегузорад; пешфарзи gunicorn 1 аст).
#
# `--preload` ҚАСДАН НЕСТ: он app-ро ПЕШ аз fork бор мекунад ва он гоҳ пули
# пайвастҳои Redis-и channel layer байни process-ҳо тақсим мешуд — маҳз он
# чи WebSocket-ро ба тарзи ғайримунтазам мешиканад.
CMD ["gunicorn", "config.asgi:application", \
     "--worker-class", "uvicorn_worker.UvicornWorker", \
     "--bind", "0.0.0.0:8000", \
     "--max-requests", "2000", \
     "--max-requests-jitter", "200", \
     "--timeout", "60", \
     "--graceful-timeout", "30"]

# ---- test: runtime + dev/test tooling (used by docker-compose.test.yml) ----
FROM runtime AS test
USER root
RUN /opt/venv/bin/pip install --no-cache-dir -r /app/requirements/dev.txt
USER appuser
ENTRYPOINT []
CMD ["pytest"]
