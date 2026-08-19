"""Боркунии СЕРВЕР-ТАРАФ дар муҳити ``FILE_STORAGE_BACKEND="s3"`` (P0-3).

*** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***

``config/settings/test.py`` ``FILE_STORAGE_BACKEND="local"`` мегузорад ва
``LocalFileStorage.verifies_uploads`` ``False`` аст. Яъне дар ТАМОМИ маҷмӯаи
тестҳо шохаи «оё объект воқеан навишта шуд?»-и ``complete_upload`` ҲЕҶ ГОҲ
иҷро намешавад. Маҳз ҳамин CI-ро кӯр кард: ``seed_portal`` 15 сатри
``FileObject``-и рӯҳӣ месохт (``initiate_upload`` → фавран ``complete_upload``,
бе ягон PUT) ва дар ҳар муҳити ВОҚЕИИ S3 бо
``AppError: file_object_missing`` меафтод. Азбаски ``handle()``
``@transaction.atomic`` аст, тамоми seed бозмегашт.

Бинобар ин ин ҷо backend-и ``s3`` ОШКОРО фаъол мешавад ва ``boto3.client`` бо
bucket-и дохилихотиравӣ иваз мешавад. Худи ``S3FileStorage`` ва
``files.services`` бетағйир кор мекунанд — яъне ҳамон шохае санҷида мешавад,
ки дар истеҳсол кор мекунад: ``put_object`` → ``head_object``.
"""

from __future__ import annotations

from io import StringIO

import pytest
from django.core.management import call_command
from django.test import override_settings

from apps.common import exceptions as err
from apps.companies.models import Company
from apps.files import services as file_services
from apps.files.models import FileObject

pytestmark = [pytest.mark.django_db]

DEMO_SLUG = "demo"


class _FakeS3Client:
    """Bucket-и дохилихотиравӣ бо ҳамон қарордоди botocore, ки код истифода мебарад.

    ТАНҲО чор метод лозим аст ва маҳз ҳамонҳо татбиқ мешаванд —
    ``generate_presigned_url``, ``put_object``, ``head_object``,
    ``delete_object``. Ҳар метод ҳамон шакли ҷавоб (ё ҳамон истисно)-ро
    медиҳад, ки ``S3FileStorage`` интизор аст; ``head_object``-и калиди набуда
    ``ClientError``-и воқеӣ бо коди ``404`` мебарорад, чунки маҳз ҳамон код
    дар ``S3FileStorage.stat`` ба ``None`` табдил меёбад.
    """

    #: Bucket ба сатҳи СИНФ баста аст: ``S3FileStorage._client()`` ба ҳар
    #: даъват мизоҷи НАВ месозад ва bucket-и сатҳи нусха фавран гум мешуд.
    objects: dict[str, bytes] = {}

    def __init__(
        self, *args, **kwargs
    ) -> None:  # сигнатураи boto3: ном ва аргументҳо айнан аз botocore
        pass

    def generate_presigned_url(self, operation: str, Params: dict, ExpiresIn: int) -> str:
        return f"https://s3.test/{Params['Key']}?op={operation}&ttl={ExpiresIn}"

    def put_object(self, *, Bucket: str, Key: str, Body: bytes, ContentType: str = "") -> dict:
        type(self).objects[Key] = Body
        return {"ETag": "fake"}

    def head_object(self, *, Bucket: str, Key: str) -> dict:
        from botocore.exceptions import ClientError

        if Key not in type(self).objects:
            raise ClientError({"Error": {"Code": "404", "Message": "Not Found"}}, "HeadObject")
        return {"ContentLength": len(type(self).objects[Key])}

    def delete_object(self, *, Bucket: str, Key: str) -> dict:
        type(self).objects.pop(Key, None)
        return {}


@pytest.fixture
def acme(make_company):
    """Ширкат + соҳиб — ҳамон қолиби ``tests/test_files_and_audit.py``."""
    company, owner, _membership = make_company("Acme", slug="acme")
    return company, owner


@pytest.fixture
def fake_s3(monkeypatch):
    """``FILE_STORAGE_BACKEND="s3"`` + ``boto3.client`` -> bucket-и хотиравӣ."""
    import boto3

    _FakeS3Client.objects = {}
    monkeypatch.setattr(boto3, "client", lambda *a, **k: _FakeS3Client())
    with override_settings(
        FILE_STORAGE_BACKEND="s3",
        AWS_STORAGE_BUCKET_NAME="buildhub-test",
        AWS_S3_ENDPOINT_URL="http://minio:9000",
        AWS_S3_PUBLIC_ENDPOINT_URL="http://localhost:9000",
        AWS_ACCESS_KEY_ID="test",
        AWS_SECRET_ACCESS_KEY="test",
        AWS_S3_REGION_NAME="us-east-1",
        AWS_S3_USE_SSL=False,
    ):
        yield _FakeS3Client


# =============================================================================
# 1. Худи ёридиҳанда
# =============================================================================
def test_write_bytes_puts_the_object_where_complete_upload_looks_for_it(fake_s3, acme) -> None:
    """``write_bytes`` -> ``complete_upload`` бе ягон PUT-и мизоҷ кор мекунад."""
    company, user = acme
    content = b"%PDF-1.4 demo"
    file_object, _presign = file_services.initiate_upload(
        company=company,
        uploaded_by=user,
        filename="act.pdf",
        content_type="application/pdf",
        size=len(content),
        category="handover_document",
    )
    file_services.write_bytes(file_object.object_key, content, "application/pdf")

    completed = file_services.complete_upload(file_object)

    assert completed.status == FileObject.Status.READY
    assert fake_s3.objects[file_object.object_key] == content
    assert completed.size == len(content)


def test_complete_upload_without_write_bytes_still_fails(fake_s3, acme) -> None:
    """Муҳофиз: ислоҳ дарвозаи Phase 18.7-ро НАКУШОД.

    Агар ин тест сабз шавад, маънояш он аст, ки ``complete_upload`` дигар
    мавҷудияти объектро намесанҷад — яъне файли РӮҲӢ боз имконпазир шуд.
    """
    company, user = acme
    file_object, _presign = file_services.initiate_upload(
        company=company,
        uploaded_by=user,
        filename="ghost.pdf",
        content_type="application/pdf",
        size=32,
        category="general",
    )
    with pytest.raises(err.AppError) as exc:
        file_services.complete_upload(file_object)
    assert exc.value.code == "file_object_missing"


# =============================================================================
# 2. Регрессияи ВОҚЕӢ — ``seed_portal`` дар S3
# =============================================================================
def test_seed_portal_survives_a_verifying_storage_backend(fake_s3) -> None:
    """P0-3: seed дар муҳити S3 то охир мерасад ва ҳар файл байти ВОҚЕӢ дорад.

    Пеш аз ислоҳ ин ҷо ``AppError: file_object_missing`` мебаромад ва
    ``@transaction.atomic``-и ``handle()`` ТАМОМИ seed-ро бозмегардонд — яъне
    ҳеҷ муштарӣ, ҳеҷ шартнома ва ҳеҷ пардохт сохта намешуд.
    """
    call_command("seed_foundation", "--demo", stdout=StringIO(), stderr=StringIO())
    call_command("seed_workforce", "--demo", stdout=StringIO(), stderr=StringIO())
    call_command("seed_portal", "--demo", stdout=StringIO(), stderr=StringIO())

    company = Company.objects.get(slug=DEMO_SLUG)
    ready = FileObject.objects.for_company(company).filter(status=FileObject.Status.READY)
    assert ready.count() >= 14, "seed бояд ҳадди ақал 14 файли READY созад"

    # Ҳар файли READY бояд дар анбор байт дошта бошад — маҳз ҳамин чизест, ки
    # `head_object` дар истеҳсол месанҷад.
    missing = [row.object_key for row in ready if row.object_key not in fake_s3.objects]
    assert missing == [], f"файлҳои READY-и бе байт: {missing}"

    # Ва ҳаҷми сабтшуда ҳаҷми ВОҚЕИИ анбор аст, на даъвои presign.
    for row in ready:
        assert row.size == len(fake_s3.objects[row.object_key])


def test_seed_portal_keeps_the_deliberately_pending_document_empty(fake_s3) -> None:
    """Файли ҚАСДАН нотамом байт нагирад — вагарна blocker-и намоиш нест мешуд.

    Сенарияи муштарии дуюм ба ``documents_missing`` такя мекунад: ҳуҷҷат дар
    ``pending`` мемонад. Агар seed ба ҳамаи файлҳо байт менавишт, ин фарқият
    аз байн мерафт ва handover-и «баста» ногаҳон кушода мешуд.
    """
    call_command("seed_foundation", "--demo", stdout=StringIO(), stderr=StringIO())
    call_command("seed_workforce", "--demo", stdout=StringIO(), stderr=StringIO())
    call_command("seed_portal", "--demo", stdout=StringIO(), stderr=StringIO())

    company = Company.objects.get(slug=DEMO_SLUG)
    pending = FileObject.objects.for_company(company).filter(status=FileObject.Status.PENDING)
    assert pending.exists(), "намоиш бояд ҳадди ақал як файли нотамом дошта бошад"
    for row in pending:
        assert row.object_key not in fake_s3.objects
