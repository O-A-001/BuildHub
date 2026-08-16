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


@pytest.mark.xfail(
    strict=True,
    reason=(
        "ТАСДИҚШУДА: presign-upload throttle надорад (probe-и зинда пули пайвасти "
        "Postgres-ро тамом кард). Интегратор бояд ба FileViewSet throttle_scope='file_write' "
        "илова кунад ва rate-и 'file_write'-ро дар base.py эълон кунад — ниг. аудит."
    ),
)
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


@pytest.mark.xfail(
    strict=True,
    reason=(
        "ТАСДИҚШУДА: complete-upload объектро дар анбор ТАСДИҚ намекунад — файли "
        "size=0 бе боркунӣ 'ready' мешавад ва checksum-и худсохт қабул мегардад. "
        "Интегратор бояд дар services.complete_upload `head_object` кунад ва андозаи "
        "воқеиро бо квота муқоиса кунад — ниг. аудит."
    ),
)
def test_complete_upload_requires_real_object(make_company, auth_client):
    """`complete` бидуни боркунии воқеӣ бояд рад шавад, на `ready` кунад."""
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)

    presign = client.post(PRESIGN, {**_PDF, "size": 0}, format="json")
    assert presign.status_code == 201
    file_id = presign.json()["file"]["id"]

    # Ягон байт бор карда НАШУД. `complete` бо checksum-и бардурӯғ.
    done = client.post(COMPLETE, {"file_id": file_id, "checksum": "deadbeef"}, format="json")

    # ҲОЛАТИ ДУРУСТ: сервер объекти набударо `ready` намекунад.
    assert done.status_code >= 400, (
        "complete-upload файли арвоҳро қабул кард (status_code=%s)" % done.status_code
    )
    obj = FileObject.all_objects.get(id=file_id)
    assert obj.status != FileObject.Status.READY
