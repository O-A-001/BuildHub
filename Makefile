# BuildHub developer commands.
#
# *** ИН ФАЙЛ ТАНҲО БАРОИ POSIX АСТ (Linux/macOS/WSL) ***
#
# Ҳар ҳадаф ба `backend/.venv/bin/…` муроҷиат мекунад. Дар Windows муҳити
# виртуалӣ сохтори ДИГАР дорад — `backend/.venv/Scripts/….exe` — бинобар ин ин
# ҳадафҳо он ҷо кор НАМЕКУНАНД. Илова бар ин, дар мошини кории ҳозира худи
# `make` умуман насб нашудааст.
#
# Дар Windows ба ҷои ин: infrastructure/scripts/dev.ps1 (ҳамон ҳадафҳо).
# ДИҚҚАТ: сарлавҳаи пештара ба `scripts/dev.ps1` ишора мекард — чунин файл
# вуҷуд НАДОРАД ва хонанда «ҳатто дар Windows роҳи расмӣ ҳаст» гумон карда,
# ба роҳи нобуд мерафт.
#
# (`scripts/security-audit.sh`-и ҳадафи `audit` баръакс ДУРУСТ аст — он воқеан
# дар `scripts/` ҷойгир аст, на дар `infrastructure/scripts/`.)
BACKEND=backend
VENV_BIN=$(BACKEND)/.venv/bin
PY=$(VENV_BIN)/python
PIP=$(VENV_BIN)/pip

.PHONY: help venv install migrate seed superuser test test-docker lint format typecheck openapi \
        up down logs build compose-config runserver worker beat \
        backup backup-verify audit

help:
	@echo "Targets: install migrate seed superuser test test-docker lint format typecheck openapi up down logs build compose-config backup backup-verify audit"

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
	cd $(BACKEND) && $(VENV_BIN)/pytest --cov=apps --cov-report=term-missing

# *** ЧАРО `--build` ИН ҶО ҲАРГИЗ ИХТИЁРӢ НЕСТ ***
#
# `backend-test` ба образи номдори `buildhub-backend:test` баста аст ва коди
# Python ДАРУНИ он нусхабардорӣ мешавад. Бе `--build` Docker образи кӯҳнаро
# бармегардонад ва гейт коди ФИРИСТОДАНАШУДАРО месанҷад — 2026-08-17 маҳз
# ҳамин ҳолат ошкор шуд (ниг. эзоҳи муфассал дар `docker-compose.test.yml`).
#
# Ҳадаф маҳз барои ҳамин вуҷуд дорад: то касе `--build`-ро фаромӯш карда
# натавонад.
test-docker:
	docker compose -f docker-compose.test.yml run --rm --build backend-test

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
