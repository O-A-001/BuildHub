"""Муҳофизони деплой: чизҳое, ки ТАНҲО дар вақти иҷро маълум мешаванд.

Ҳар санҷиши ин файл як нуқси ВОҚЕИИ Phase 18.9/18.3-ро мебандад. Умумияти
ҳамаашон дар он аст, ки ҳеҷ тести муқаррарии Django онҳоро дида наметавонад:
онҳо на дар код, балки дар МАТНИ файлҳои деплой (compose, Dockerfile) ва дар
рафтори process-ҳо зиндагӣ мекунанд. Ҳамон мантиқи
``tests/test_celery_task_registry.py`` — муқоисаи матнии танзимот бо фармони
воқеии контейнер.

*** ЧАРО ҚИСМЕ АЗ ТЕСТҲО ДАР КОНТЕЙНЕР SKIP МЕШАВАД ***
Дар контейнер танҳо ``backend/`` васл аст ва ``docker-compose.yml`` умуман
вуҷуд надорад. Хондани роҳи собит он ҷо ``FileNotFoundError`` медод — яъне
ХАТО, на «гузаронидашуда», ва он дар ҳисобот ҳамчун вайроншавии код менамуд.
Барои ҳамин файл ҷустуҷӯ мешавад ва набудани он САБАБИ ошкори skip аст:
тест ҳеҷ гоҳ БЕСАДО сабз намешавад.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest
from django.conf import settings

# --- ёрирасонҳо -------------------------------------------------------------


def _repo_file(relative: str) -> Path:
    """Файли решаи repo-ро меёбад ё тестро бо сабаби ошкор skip мекунад."""
    for parent in Path(settings.BASE_DIR).resolve().parents:
        candidate = parent / relative
        if candidate.is_file():
            return candidate
    pytest.skip(
        f"{relative} дастрас нест (иҷро дар контейнер, ки танҳо `backend/`-ро "
        "дорад) — ин санҷиш аз host иҷро шавад"
    )
    raise AssertionError("unreachable")  # pragma: no cover


def _compose_text() -> str:
    return _repo_file("docker-compose.yml").read_text(encoding="utf-8")


# --- Масъалаи 1: сервери барнома як process набошад --------------------------


def test_the_app_server_is_not_a_single_process_daphne():
    """``daphne`` тамоми API-ро дар ЯК process-и Python иҷро мекард.

    *** НУҚСИ ВОҚЕӢ ***
    ``CMD ["daphne", "-b", "0.0.0.0", "-p", "8000", ...]``. Daphne ҳеҷ
    параметри миқёс НАДОРАД: ҳамаи tenant-ҳо, ҳамаи дархостҳо ва ҳамаи
    пайвастҳои WebSocket дар як process ҷамъ мешуданд. Як view-и сустҷавоб
    (ё як GIL-и банд) тамоми SaaS-ро нигоҳ медошт, ва аз N ядрои сервер
    маҳз як дона кор мекард.

    Ин тест бозгаштро манъ мекунад. Он ба худи ``gunicorn`` баста нест —
    танҳо талаб мекунад, ки фармон сервери ЧАНДPROCESS-и ASGI бошад.
    """
    dockerfile = _repo_file("backend/Dockerfile").read_text(encoding="utf-8")
    cmd_match = re.search(r"^CMD \[(.*?)\]", dockerfile, re.S | re.M)
    assert cmd_match is not None, "backend/Dockerfile бояд CMD-и шакли exec дошта бошад"
    cmd = cmd_match.group(1)

    assert '"daphne"' not in cmd, (
        "CMD ба daphne баргашт — он параметри миқёс надорад ва тамоми API-ро "
        "дар як process ҷамъ мекунад"
    )
    assert '"gunicorn"' in cmd, "CMD бояд арбитри чандprocess дошта бошад"
    assert "uvicorn_worker.UvicornWorker" in cmd, (
        "коргар бояд ASGI бошад — вагарна WebSocket (`/ws/notifications/`) "
        "умуман кор намекунад"
    )
    # `--preload` пеш аз fork app-ро бор мекунад ва пули Redis-и channel layer
    # байни process-ҳо тақсим мешуд — WebSocket ғайримунтазам мешикаст.
    assert "--preload" not in cmd, "`--preload` бо channels_redis номувофиқ аст"


def test_the_worker_count_comes_from_configuration():
    """Шумораи process набояд дар образ сахт дӯхта шавад.

    ``WEB_CONCURRENCY`` номи ХУДИ gunicorn аст: он онро худаш мехонад,
    бинобар ин дар ``CMD`` ҳеҷ ``-w`` нест ва рақам аз compose/муҳит меояд.
    """
    dockerfile = _repo_file("backend/Dockerfile").read_text(encoding="utf-8")
    cmd_match = re.search(r"^CMD \[(.*?)\]", dockerfile, re.S | re.M)
    assert cmd_match is not None
    assert '"-w"' not in cmd_match.group(1) and '"--workers"' not in cmd_match.group(1), (
        "шумораи worker набояд дар образ собит бошад — он аз `WEB_CONCURRENCY` ояд"
    )
    assert "WEB_CONCURRENCY" in _compose_text(), (
        "docker-compose.yml бояд `WEB_CONCURRENCY`-ро ошкоро гузорад, вагарна "
        "пешфарзи gunicorn (1 process) кор мекунад ва ислоҳ бемаънӣ мешавад"
    )


# --- Масъалаи 2: frontend бояд SIGTERM гирад --------------------------------


def test_the_frontend_command_forwards_sigterm_to_node():
    """``CMD node ...``-и шакли SHELL сигналро ба node НАМЕГУЗАРОНД.

    *** НУҚСИ ВОҚЕӢ ***
    Docker шакли shell-ро ба ``/bin/sh -c "node ..."`` мепечонад ва PID 1
    маҳз ``sh`` мешавад. ``sh`` SIGTERM-ро ба фарзанд намедиҳад, бинобар ин
    ҳар ``docker stop`` дар ҳар ЧОР контейнери frontend 10 сония меистод ва
    бо SIGKILL тамом мешуд — дархостҳои SSR-и ҷорӣ бурида мешуданд.

    Ҳалли дуруст ``exec`` аст: он ``sh``-ро бо худи node ИВАЗ мекунад.
    Шакли exec-и оддии ``["node", "apps/${APP}/server.js"]`` кор намекунад —
    он тағйирёбандаро васеъ намекунад.
    """
    dockerfile = _repo_file("frontend/Dockerfile").read_text(encoding="utf-8")
    cmd_match = re.search(r"^CMD (.+)$", dockerfile, re.M)
    assert cmd_match is not None, "frontend/Dockerfile бояд CMD дошта бошад"
    cmd = cmd_match.group(1).strip()

    assert cmd.startswith("["), (
        f"CMD-и шакли SHELL баргашт ({cmd!r}): PID 1 `sh` мешавад ва node "
        "SIGTERM намегирад"
    )
    assert "exec node" in cmd, (
        f"CMD бояд `exec` кунад, то node PID 1 шавад (ҳозир: {cmd!r})"
    )


# --- Масъалаи 3: мӯҳлати хотимаи мулоим -------------------------------------


def test_every_service_declares_a_stop_grace_period():
    """Пешфарзи 10-сонияи Docker барои ин stack хеле кӯтоҳ аст."""
    yaml = pytest.importorskip("yaml")
    compose = yaml.safe_load(_compose_text())
    services = compose["services"]

    # `minio-init` кори якдафъаина аст ва худаш тамом мешавад — ба ӯ мӯҳлати
    # хотима маъно надорад.
    missing = [
        name
        for name, spec in services.items()
        if name != "minio-init" and "stop_grace_period" not in spec
    ]
    assert not missing, f"бе `stop_grace_period`: {missing}"


def test_the_celery_grace_period_outlives_the_task_time_limit():
    """*** НУҚСИ ВОҚЕӢ: SIGKILL дар мобайни вазифа ***

    ``CELERY_TASK_TIME_LIMIT`` 300с аст, вале Docker пешфарз 10с медод.
    SIGTERM барои Celery «warm shutdown» аст — он вазифаи ҶОРИРО тамом
    мекунад — вале то он даме ки тамом кунад, SIGKILL мерасид.
    ``acks_late=True`` паёмро ба навбат бармегардонд, яъне кор ГУМ намешуд,
    вале НИМКОРА такрор мешуд: нома дубора мерафт, файл дубора коркард
    мешуд. Мӯҳлат бояд аз ҳадди вақти вазифа ДАРОЗТАР бошад.
    """
    yaml = pytest.importorskip("yaml")
    compose = yaml.safe_load(_compose_text())
    raw = compose["services"]["celery-worker"]["stop_grace_period"]

    match = re.fullmatch(r"(\d+)s", str(raw).strip())
    assert match is not None, f"`stop_grace_period` дар сонияҳо интизор буд, гирифта шуд: {raw!r}"
    seconds = int(match.group(1))

    assert seconds > settings.CELERY_TASK_TIME_LIMIT, (
        f"stop_grace_period={seconds}с аз CELERY_TASK_TIME_LIMIT="
        f"{settings.CELERY_TASK_TIME_LIMIT}с дарозтар набошад, вазифаи дароз "
        "ҳамеша бо SIGKILL мемирад ва нимкора такрор мешавад"
    )


# --- Масъалаи 6: танзимоти Celery -------------------------------------------


@pytest.mark.parametrize(
    ("flag", "why"),
    [
        (
            "--concurrency=",
            "бе он Celery шумораи ЯДРОи мошинро мегирад — дар сервери калон "
            "даҳҳо thread ба як пули Postgres мезананд",
        ),
        (
            "--prefetch-multiplier=1",
            "пешфарз 4 аст; бо `acks_late=True` ин 4 паёми қулфшуда дар як "
            "process мешавад ва ҳангоми афтиш ҳар чоряш такрор мешавад",
        ),
        (
            "--max-tasks-per-child=",
            "бе бозсозии даврии process хотираи task-ҳои export/import ҷамъ "
            "мешавад ва worker-ро OOM мекунад",
        ),
    ],
)
def test_the_celery_worker_command_is_tuned(flag: str, why: str):
    """Пешфарзҳои Celery барои сервери коргоҳӣ ҳисоб шудаанд, на барои SaaS."""
    yaml = pytest.importorskip("yaml")
    compose = yaml.safe_load(_compose_text())
    command = " ".join(compose["services"]["celery-worker"]["command"])
    assert flag in command, f"фармони коргар `{flag}` надорад — {why}"


# --- Масъалаи 4: миграция дар вақти оғоз ------------------------------------


def test_startup_migrations_are_serialised_by_an_advisory_lock():
    """*** НУҚСИ ВОҚЕӢ: чанд replica якбора `migrate` мезананд ***

    ``docker-compose.prod.yml`` ба ``backend`` ``RUN_MIGRATIONS=1`` медиҳад.
    То даме ки ``backend`` як нусха дошт, ин бехатар менамуд. Вале ҳамин ки
    он миқёс шавад, ду process-и Django метавонанд ЯК миграцияро ҳамзамон
    оғоз кунанд: ``django_migrations`` то ОХИРИ миграция сабт намегирад.

    Қулфи маслиҳатии Postgres онҳоро сидфия мекунад ва ҳангоми маргӣ
    контейнер худ ба худ озод мешавад (он ба сессия баста аст).
    """
    entrypoint = _repo_file("backend/docker-entrypoint.sh").read_text(encoding="utf-8")
    assert "pg_try_advisory_lock" in entrypoint, (
        "`migrate`-и оғоз бе қулф аст — replica-и дуюм ҳамзамон миграция мекунад"
    )
    assert "pg_advisory_unlock" in entrypoint, "қулф озод карда намешавад"
    # Дарвозаи ДАСТӢ барои миграцияи ҷадвалқулфкунанда: нақшаро нишон медиҳад,
    # вале ҳеҷ чизро татбиқ намекунад.
    assert 'RUN_MIGRATIONS" = "plan"' in entrypoint, (
        "режими `plan` нест — оператор роҳи дидани нақша БЕ татбиқ надорад"
    )


def test_a_failed_migration_still_kills_the_container():
    """Сервери бо схемаи НИМКОРА кор мекарда аз сервери набуда бадтар аст."""
    entrypoint = _repo_file("backend/docker-entrypoint.sh").read_text(encoding="utf-8")
    assert "set -euo pipefail" in entrypoint
    migrate_line = [
        line
        for line in entrypoint.splitlines()
        if "manage.py" in line and "migrate" in line
    ]
    assert migrate_line, "`migrate` дар entrypoint ёфт нашуд"
    for line in migrate_line:
        assert "|| true" not in line and "|| echo" not in line, (
            f"нокомии миграция фурӯ бурда мешавад: {line.strip()!r}"
        )


# --- Масъалаи 5: `AddIndex` ҷадвалро қулф мекунад ---------------------------

#: Миграцияҳое, ки ба ҷадвали АЛЛАКАЙ МАВҶУД индекс илова мекунанд ва дар
#: базаҳои корӣ татбиқ ШУДААНД.
#:
#: *** ЧАРО ОНҲО ИСЛОҲ НАМЕШАВАНД ***
#: Тағйири миграцияи татбиқшуда ҳолати базаро вайрон мекунад: Django онро аз
#: рӯи НОМ татбиқшуда мешуморад ва мазмуни нави файлро ҲЕҶ ГОҲ иҷро
#: намекунад. Дар базаи НАВ бошад, ҳамон файл иҷро мешавад — яъне ду база бо
#: коди ЯКХЕЛА схемаи ГУНОГУН мегиранд. Ин бадтарин навъи қарз аст: он
#: хомӯш аст ва танҳо дар муҳити сеюм ошкор мешавад.
#: Барои базаи пурбори мавҷуда роҳи дуруст — иҷро дар тирезаи хизматрасонӣ
#: (файлҳои `*_ext_sync_updated_at_index.py` ин огоҳиро дар docstring доранд).
LEGACY_BLOCKING_INDEX_MIGRATIONS = {
    "audit/0002_initial.py",
    "authentication/0002_initial.py",
    "common/0002_initial.py",
    "construction/0003_ext_sync_updated_at_index.py",
    "crm/0003_crmactivityhistory_crmnote_is_current_and_more.py",
    "crm/0007_ext_sync_updated_at_index.py",
    "files/0002_fileobject_purged_at_and_more.py",
    "finance/0007_ext_sync_updated_at_index.py",
    "notifications/0002_w0a_gate_consent.py",
    "notifications/0003_w0b_delivery_attempt_constraints.py",
    "notifications/0004_w1a_deferred_delivery.py",
    "portal/0005_ext_sync_updated_at_index.py",
    "procurement/0007_ext_sync_updated_at_index.py",
    "projects/0003_ext_sync_updated_at_index.py",
    "properties/0006_unitfeaturedefinition_unitfeaturevalue_and_more.py",
    "properties/0012_ext_sync_updated_at_index.py",
    "public_site/0006_domain_dns_verification.py",
    "warehouse/0007_ext_sync_updated_at_index.py",
    "workforce/0008_ext_sync_updated_at_index.py",
}


def _index_migrations() -> list[tuple[str, str]]:
    """Миграцияҳое, ки ба ҷадвали ПЕШТАР МАВҶУД индекс мемонанд.

    *** ЧАРО ҲАМАИ `AddIndex` НЕ ***
    Дар аксари миграцияҳо `AddIndex` дар паҳлӯи `CreateModel`-и ҲАМОН файл
    меистад — яъне индекс ба ҷадвали навсохта ва ХОЛӢ мераванд. Он ҷо қулф
    ҳеҷ маъно надорад: ҷадвал ҳанӯз як сатр ҳам надорад ва ҳеҷ кас ба он
    навишта наметавонад.

    Хатар танҳо дар ҳолати дигар аст: индекс ба ҷадвали КОРӢ, ки аллакай
    миллионҳо сатр ва трафики зинда дорад. Маҳз ҳамин ҳолат ҷудо мешавад —
    вагарна тест 60+ файли безарарро ҳам «айбдор» мекард ва ҳамчун садои
    беҳуда хомӯш карда мешуд.
    """
    apps_dir = Path(settings.BASE_DIR) / "apps"
    found = []
    for path in sorted(apps_dir.glob("*/migrations/[0-9]*.py")):
        text = path.read_text(encoding="utf-8")
        if "AddIndex(" not in text:
            continue
        created = {
            m.lower()
            for m in re.findall(r"CreateModel\(\s*name=[\"'](\w+)[\"']", text)
        }
        indexed = {
            m.lower()
            for m in re.findall(r"AddIndex\(\s*model_name=[\"'](\w+)[\"']", text)
        }
        if indexed - created:
            found.append((f"{path.parents[1].name}/{path.name}", text))
    return found


def test_the_legacy_blocking_index_migrations_are_still_the_known_set():
    """Рӯйхати мерос набояд хомӯшона калон шавад.

    Агар ин тест афтад ва файли нав пайдо шуда бошад — он бояд
    ``AddIndexConcurrently`` истифода барад, на ба рӯйхат илова шавад.
    """
    blocking = {
        name
        for name, text in _index_migrations()
        if "AddIndexConcurrently(" not in text
    }
    assert blocking == LEGACY_BLOCKING_INDEX_MIGRATIONS, (
        "маҷмӯи миграцияҳои ҷадвалқулфкунанда тағйир ёфт.\n"
        f"иловашуда: {sorted(blocking - LEGACY_BLOCKING_INDEX_MIGRATIONS)}\n"
        f"хориҷшуда: {sorted(LEGACY_BLOCKING_INDEX_MIGRATIONS - blocking)}"
    )


def test_new_index_migrations_must_be_concurrent():
    """*** ҚОИДА БАРОИ МИГРАЦИЯҲОИ НАВ ***

    ``migrations.AddIndex`` ба ҷадвали МАВҶУД ``CREATE INDEX``-и ОДДӢ
    мебарорад ва онро бо қулфи ``SHARE`` мебандад: то охири сохтани индекс
    ҳар ``INSERT``/``UPDATE``/``DELETE`` интизор мешавад. Дар ҷадвали калон
    ин deploy-ро ба садама табдил медиҳад.

    Роҳи дуруст барои файли НАВ:

        from django.contrib.postgres.operations import AddIndexConcurrently
        from django.db import migrations, models

        class Migration(migrations.Migration):
            # ҲАТМӢ: `CREATE INDEX CONCURRENTLY` дар транзаксия иҷро намешавад
            atomic = False
            operations = [
                AddIndexConcurrently(
                    model_name="lead",
                    index=models.Index(fields=["company", "updated_at"], name="..."),
                ),
            ]

    Ду шарт ҶУДОНАШАВАНДАанд: бе ``atomic = False`` худи Postgres хато
    медиҳад, зеро Django миграцияро дар транзаксия мепечонад.

    Ин тест ҳамон ҷуфтро маҷбур мекунад — ба ҷои он ки он танҳо дар матни
    docstring-и як миграция ҳамчун маслиҳат монад.
    """
    offenders = []
    for name, text in _index_migrations():
        if name in LEGACY_BLOCKING_INDEX_MIGRATIONS:
            continue
        if "AddIndexConcurrently(" not in text:
            offenders.append(f"{name}: `AddIndex`-и оддӣ — ҷадвалро қулф мекунад")
        elif not re.search(r"^\s*atomic\s*=\s*False", text, re.M):
            offenders.append(f"{name}: `AddIndexConcurrently` бе `atomic = False`")
    assert not offenders, "\n".join(offenders)
