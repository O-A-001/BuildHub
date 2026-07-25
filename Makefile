# BuildHub developer commands. On Windows use scripts/dev.ps1 (same targets).
BACKEND=backend
PY=$(BACKEND)/.venv/bin/python
PIP=$(BACKEND)/.venv/bin/pip

.PHONY: help venv install migrate seed superuser test lint format typecheck openapi \
        up down logs build compose-config runserver worker beat

help:
	@echo "Targets: install migrate seed superuser test lint format typecheck openapi up down logs build compose-config"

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
