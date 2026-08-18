"""Phase 18.7 — регрессия барои сарҳади боркунии файл (`/api/v1/files/`).

Ду камбудии ТАСДИҚШУДА бо probe-и зинда (localhost:8081):

1. **`presign-upload` throttle НАДОРАД → DoS.** 150 дархости ҳамзамон пули
   пайвасти Postgres-ро тамом кард ("sorry, too many clients already") ва тамоми
   backend ба 500 афтод. Ягон `429` набаромад. Ҳар `presign` як сатри
   `FileObject(pending)` + як калиди S3 месозад, бинобар ин цикли бемаҳдудият
   ҳам DoS ва ҳам анбори партов аст. Роҳи портал (`portal_upload`, `60/min`)
   маҳз ҳамин хатарро бо throttle баста буд; сарҳади умумии `/files/` не.

2. **`complete-upload` мавҷудияти объектро ТАСДИҚ намекунад.** Пас аз
   `presign` бо `size=0` даъвати `complete` бе боркунии ягон байт файлро
   `ready` кард ва `checksum`-и худсохт ("deadbeef")-ро бе муқоиса қабул кард.
   Яъне: файли «арвоҳ» (сатри `ready` бе объекти воқеӣ) + гузаштан аз квотаи
   анбор (даъво `size=0`, боркунии GB).

Ин тестҳо ҲОЛАТИ ДУРУСТРО кодгузорӣ мекунанд. То он даме ки интегратор ислоҳро
дар `apps/files/` татбиқ накунад, онҳо `xfail`-и қатъӣ мемонанд — вақте ислоҳ
омад, `xfail` ба `xpass`-и хато табдил меёбад ва маркерро бардоштан лозим
мешавад. Ислоҳи дақиқ дар docs/PHASE_18_SECURITY_AUDIT_TJ.md.
"""

from __future__ import annotations

import copy

import pytest
from django.conf import settings as dj_settings
from django.test import override_settings

from apps.files.models import FileObject

pytestmark = [pytest.mark.django_db, pytest.mark.security]

PRESIGN = "/api/v1/files/presign-upload/"
COMPLETE = "/api/v1/files/complete-upload/"

_PDF = {"filename": "probe.pdf", "content_type": "application/pdf"}


def test_presign_upload_is_throttled(make_company, auth_client):
    """Пас аз ҳадди муқарраршуда presign бояд 429 диҳад, на бемаҳдудият."""
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)

    # Ҳадди сунъии хеле пасти 'file_write' — агар view scope-ро эълон кунад,
    # override ба он мерасад ва дархости 6-ум 429 мегирад. Ҳозир view scope
    # надорад, бинобар ин override бетаъсир ва ҳама 201 мемонанд → тест меафтад.
    rf = copy.deepcopy(dj_settings.REST_FRAMEWORK)
    rf["DEFAULT_THROTTLE_RATES"]["file_write"] = "5/min"
    with override_settings(REST_FRAMEWORK=rf):
        statuses = []
        for _ in range(8):
            resp = client.post(PRESIGN, {**_PDF, "size": 10}, format="json")
            statuses.append(resp.status_code)
    assert 429 in statuses, f"presign throttle накард; ҳолатҳо={statuses}"


def test_complete_upload_requires_real_object(make_company, auth_client):
    """`complete` бидуни боркунии воқеӣ бояд рад шавад, на `ready` кунад.

    *** ЧАРО BACKEND-И АНБОР ИВАЗ КАРДА МЕШАВАД ***

    Дар тест `FILE_STORAGE_BACKEND=local` аст ва `LocalFileStorage` умуман
    анбор надорад — вай `verifies_uploads = False` эълон мекунад ва
    `complete_upload` санҷишро ОШКОРО мегузаронад. Ин дуруст аст (dev бояд кор
    кунад), вале маънои онро дорад, ки роҳи МУҲОФИЗАТШУДА дар ин backend умуман
    иҷро намешавад.

    Роҳи истеҳсол `s3` аст — маҳз ҳамонро санҷидан лозим. Stub объекти набударо
    тақлид мекунад: `stat()` `None` бармегардонад, айнан мисли `head_object`-и
    воқеӣ ҳангоми `404`.
    """
    from apps.files import services as file_services
    from apps.files.storage import LocalFileStorage

    class _VerifyingStorage(LocalFileStorage):
        """Мисли S3: тасдиқ карда МЕТАВОНАД, вале объект вуҷуд надорад."""

        verifies_uploads = True

    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)

    # `size` ба ин тест ҳеҷ дахл надорад — кафолати он «`complete` файли
    # АРВОҲро қабул намекунад» аст. Пештар ин ҷо `size: 0` буд, зеро он вақт
    # сифр қабул мешуд; W2-B онро ҳамчун роҳи гурез аз ҳадди ҳаҷм ва квота
    # баст (`services.initiate_upload`), бинобар ин ҳамин ҷо ҳаҷми ОДДӢ
    # гузошта шуд. Ягон assert-и худи тест тағйир НАЁФТ.
    presign = client.post(PRESIGN, {**_PDF, "size": 1024}, format="json")
    assert presign.status_code == 201
    file_id = presign.json()["file"]["id"]

    # Ягон байт бор карда НАШУД. `complete` бо checksum-и бардурӯғ.
    monkeypatch_target = file_services.get_storage
    file_services.get_storage = _VerifyingStorage
    try:
        done = client.post(COMPLETE, {"file_id": file_id, "checksum": "deadbeef"}, format="json")
    finally:
        file_services.get_storage = monkeypatch_target

    # ҲОЛАТИ ДУРУСТ: сервер объекти набударо `ready` намекунад.
    assert (
        done.status_code >= 400
    ), f"complete-upload файли арвоҳро қабул кард (status_code={done.status_code})"
    obj = FileObject.all_objects.get(id=file_id)
    assert obj.status != FileObject.Status.READY
