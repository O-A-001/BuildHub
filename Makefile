# BuildHub developer commands. On Windows use scripts/dev.ps1 (same targets).
BACKEND=backend
PY=$(BACKEND)/.venv/bin/python
PIP=$(BACKEND)/.venv/bin/pip

.PHONY: help venv install migrate seed superuser test lint format typecheck openapi \
        up down logs build compose-config runserver worker beat \
        backup backup-verify audit

help:
	@echo "Targets: install migrate seed superuser test lint format typecheck openapi up down logs build compose-config backup backup-verify audit"

venv:
	cd $(BACKEND) && python -m venv .venv

install: venv
	cd $(BACKEND) && .venv/bin/pip install -r requirements/dev.txt

migrate:
	cd $(BACKEND) && .venv/bin/python manage.py migrate

seed:
	cd $(BACKEND) && .venv/bin/python manage.py seed_foundation --demo

superuser:
	cd $(BACKEND) && .venv/bin/python manage.py createsuperuser

runserver:
	cd $(BACKEND) && .venv/bin/python manage.py runserver

worker:
	cd $(BACKEND) && .venv/bin/celery -A config worker -l info

beat:
	cd $(BACKEND) && .venv/bin/celery -A config beat -l info

test:
	cd $(BACKEND) && .venv/bin/pytest --cov=apps --cov-report=term-missing

lint:
	cd $(BACKEND) && .venv/bin/ruff check .

format:
	cd $(BACKEND) && .venv/bin/ruff format .

typecheck:
	cd $(BACKEND) && .venv/bin/mypy apps

openapi:
	cd $(BACKEND) && .venv/bin/python manage.py spectacular --file openapi.yaml --validate

up:
	docker compose up -d --build

down:
	docker compose down

logs:
	docker compose logs -f

build:
	docker compose build

compose-config:
	docker compose config >/dev/null && echo "compose config OK"

# --- Нусхабардорӣ (Phase 18.6) ----------------------------------------------
# `backup-verify` давраи ПУРРАРО иҷро мекунад: нусха мегирад, ба базаи ҶУДО
# бармегардонад, шумораи ҳамаи ҷадвалҳоро муқоиса мекунад ва базаи санҷиширо
# пок мекунад. Базаи корӣ ламс намешавад.
#
# Онро мунтазам давонед, на танҳо як бор: нусхаи санҷиданашуда нусха нест, ва
# ягона роҳи фаҳмидани он ки дамп нокор шудааст — кӯшиши барқарорсозист.
backup:
	infrastructure/backup/backup.sh --label manual

backup-verify:
	infrastructure/backup/verify-restore.sh

# --- Аудити амният (Phase 18.7) ---------------------------------------------
# `audit` вобастагиҳои Python ва Node-ро бо сканерҳои расмӣ месанҷад
# (pip-audit дар контейнер + `npm audit --omit=dev`). CI/GitHub Actions СОХТА
# НАМЕШАВАД — онро дастӣ пеш аз ҳар релиз давонед. Скрипт rebuild намекунад.
audit:
	scripts/security-audit.sh
