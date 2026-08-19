"""File services: initiate upload (presign), complete, download URL, delete."""

from __future__ import annotations

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.subscriptions import services_entitlements as entitlements
from apps.subscriptions.limit_registry import Limit

from .models import FileObject
from .storage import build_object_key, get_storage


def write_bytes(key: str, content: bytes, content_type: str) -> None:
    """Байтҳоро аз ХУДИ сервер ба анбор менависад (боркунии сервер-тараф).

    *** ЧАРО ИН ФУНКСИЯ ДАР ``FileStorage`` НЕСТ ***

    ``FileStorage`` қарордоди боркунии МИЗОҶ аст: он presign медиҳад ва байтро
    браузер рост ба анбор мефиристад. Ду ҷараёни ҳақиқӣ бошад ҳеҷ мизоҷ
    надоранд — файл дар ХУДИ сервер тавлид мешавад (содироти CSV/XLSX, архиви
    compliance, маълумоти намоишии seed). Барои онҳо ``presign_upload`` бе
    маъност: URL-и имзошуда сохта мешавад ва ҳеҷ кас ба он ҷо PUT намекунад.

    *** ЧАРО МАҲЗ ИН ҶО, НА ДАР ҲАР APP ***

    То ҳол ду нусхаи айнан якхела вуҷуд дошт: ``crm/services_exports._write_bytes``
    ва ``compliance/services_export._write_bytes`` — ва дуюмаш дар шарҳи худ
    ошкоро мегуфт, ки ҷои дурусташ маҳз ``apps/files`` аст. Нусхаи сеюм
    (``seed_portal``) умуман навишта нашуд ва маҳз ҳамин камбудӣ дар муҳити
    ВОҚЕИИ S3 тамоми seed-ро мешикаст: ``complete_upload`` акнун бо
    ``head_object`` мавҷудияти объектро месанҷад ва барои файли ҳеҷ гоҳ
    нанавишташуда ``file_object_missing`` (409) мебарорад. Дар CI ин пинҳон
    буд, зеро ``config/settings/test.py`` ``FILE_STORAGE_BACKEND="local"``
    мекунад ва ``LocalFileStorage.verifies_uploads=False`` аст.

    Ҳамон қоидаи ``get_storage()`` риоя мешавад: ``s3`` → ``put_object`` бо
    endpoint-и ДОХИЛӢ (имзои presigned ин ҷо лозим нест — мо худамон дар
    дохили шабакаем), ҳар чизи дигар → ``MEDIA_ROOT``.
    """
    if getattr(settings, "FILE_STORAGE_BACKEND", "local") == "s3":
        import boto3

        client = boto3.client(
            "s3",
            endpoint_url=settings.AWS_S3_ENDPOINT_URL,
            aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
            region_name=settings.AWS_S3_REGION_NAME,
            use_ssl=settings.AWS_S3_USE_SSL,
        )
        client.put_object(
            Bucket=settings.AWS_STORAGE_BUCKET_NAME,
            Key=key,
            Body=content,
            ContentType=content_type,
        )
        return
    from pathlib import Path

    path = Path(settings.MEDIA_ROOT) / key
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)


def initiate_upload(
    *,
    company,
    uploaded_by,
    filename: str,
    content_type: str,
    size: int,
    category: str = "general",
    is_private: bool = True,
    request=None,
) -> tuple[FileObject, dict]:
    # *** ЧАРО ``size <= 0`` ОШКОРО РАД МЕШАВАД (W2-B) ***
    #
    # Шакли пештара ``if size and size > MAX`` буд — яъне ``size=0`` ҳам ҳадди
    # ҳаҷм ва ҳам квотаи сатри поёнро (``amount=0``) ХОМӮШОНА мепарид. Ин
    # ягона роҳи гурез буд ва probe онро исбот кард: даъвои ростгӯёнаи 8 MiB
    # ``409 plan_limit_reached`` мегирифт, вале ҲАМОН боркунӣ бо ``size=0``
    # → 201 → PUT-и 40 MiB → ``complete`` → 200, ва ширкат 34% болотар аз
    # квота баромад.
    #
    # ``apps/portal/services_upload.py`` ҳамин сӯрохро аллакай барои портал
    # баста буд ва дар шарҳи худ роҳи умумиро ошкоро ҳамчун осебпазир ном
    # мебурд. Акнун ҳарду роҳ як қоида доранд.
    size_value = int(size or 0)
    if size_value <= 0:
        raise err.ValidationError(
            "Ҳаҷми файлро нишон диҳед.",
            details=[{"field": "size", "code": "required", "message": "Ҳаҷм аз сифр зиёд бошад."}],
        )
    if size_value > settings.FILE_MAX_UPLOAD_BYTES:
        raise err.AppError(
            "Файл аз ҳад калон аст.",
            code="file_too_large",
            http_status=413,
            details={"max_bytes": settings.FILE_MAX_UPLOAD_BYTES},
        )
    if content_type not in settings.FILE_ALLOWED_CONTENT_TYPES:
        raise err.AppError(
            "Навъи файл иҷозат дода нашуд.",
            code="file_type_not_allowed",
            http_status=415,
            details={"allowed": settings.FILE_ALLOWED_CONTENT_TYPES},
        )
    # 【ЧАРО ҲАД ПЕШ АЗ PRESIGN САНҶИДА МЕШАВАД】Пас аз presign мизоҷ URL-и
    # мустақими анбор дорад ва байтро БЕ иштироки backend менависад — дар он
    # лаҳза ҳеҷ дарвозаи мо намемонад. Ягона ҷои воқеии манъ ҳамин ҷост.
    #
    # ``require_capacity``, на ``consume_slot``: ҳақиқати ``storage_bytes``
    # ҷамъи ҳаҷми файлҳои READY/UPLOADED аст (``limit_registry``), сатри
    # ``pending`` ҳанӯз ягон байт нест. Қулф гирифтан ин ҷо ҳеҷ чизро кафолат
    # намедод — байт метавонад пас аз соатҳо (ё ҳеҷ гоҳ) навишта шавад,
    # бинобар ин ҳамон санҷиши мулоим бо ``amount=size`` дуруст аст.
    #
    # ⚠️ Ин санҷиш ба ДАЪВОи мизоҷ такя мекунад ва аз ин рӯ ЯГОНА набояд бошад:
    # ``complete_upload`` онро бо ҳаҷми ВОҚЕИИ анбор такрор мекунад.
    entitlements.require_capacity(company, Limit.STORAGE_BYTES, amount=size_value)

    key = build_object_key(company.pk, category)
    file_object = FileObject.objects.create(
        company=company,
        uploaded_by=uploaded_by,
        category=category,
        original_filename=filename[:255],
        object_key=key,
        bucket=settings.AWS_STORAGE_BUCKET_NAME,
        content_type=content_type,
        size=size or 0,
        is_private=is_private,
        status=FileObject.Status.PENDING,
    )
    presign = get_storage().presign_upload(key, content_type)
    audit.record(
        "file.upload_initiated",
        company=company,
        actor=uploaded_by,
        entity_type="file",
        entity_id=file_object.pk,
        entity_label=file_object.original_filename,
        request=request,
    )
    return file_object, presign


def _abandon_upload(file_object: FileObject, storage) -> None:
    """Боркунии радшударо мебандад: байт меравад, сатр ``failed`` мешавад.

    *** ЧАРО БАЙТ ФАВРАН БАРОВАРДА МЕШАВАД ***

    Сатр дар ``pending`` мемонд ва ``cleanup_pending_uploads`` онро танҳо пас
    аз ``FILE_PENDING_TTL_HOURS`` (24 соат) мебурд. То он вақт байти зиёдатӣ
    дар анбор мемонд ва — муҳимтараш — ба ``storage_bytes`` НАМЕАФТАД (resolver
    танҳо ``ready``/``uploaded``-ро мешуморад), яъне ҳамон гурези квота бо
    роҳи дигар кушода мемонд. Ин ҷо байт ҳамон лаҳза меравад.

    Хатои анбор ФУРӮ БУРДА мешавад: сабаби аслии рад (413 ё квота) муҳимтар
    аст ва набояд бо хатои тозакунӣ иваз шавад — ``cleanup_pending_uploads``
    боқимондаро мебарад.
    """
    try:
        storage.delete(file_object.object_key)
    except Exception:  # pragma: no cover — тозакунии best-effort
        pass
    file_object.status = FileObject.Status.FAILED
    file_object.save(update_fields=["status", "updated_at"])


def complete_upload(file_object: FileObject, *, checksum: str = "", request=None) -> FileObject:
    if file_object.status == FileObject.Status.READY:
        return file_object  # idempotent

    # *** ЧАРО АНБОР ПУРСИДА МЕШАВАД (Phase 18.7) ***
    #
    # `complete-upload` танҳо ДАЪВОи мизоҷ аст. Мизоҷ байтро РОСТ ба анбор
    # менависад ва дар он лаҳза backend дар байн нест — яъне то ин пурсиш ҳеҷ
    # чиз тасдиқ намекард, ки объект воқеан вуҷуд дорад.
    #
    # Probe-и зинда инро исбот кард: `presign(size=0)` сипас `complete` бе ягон
    # байт сатрро `ready` кард ва `checksum: "deadbeef"`-и худсохтро қабул
    # намуд. Ду оқибат: файли АРВОҲ (сатри `ready`, ки боркуниаш ҳеҷ гоҳ
    # намеояд ва корбар хатои шикастаро мебинад) ва гузаштан аз КВОТА — даъвои
    # `size=0` ҳангоми presign санҷида мешавад, вале байти воқеӣ не.
    #
    # `head_object` ягона ҷоест, ки ҳақиқат дида мешавад.
    storage = get_storage()
    if storage.verifies_uploads:
        actual_size = storage.stat(file_object.object_key)
        if actual_size is None:
            raise err.AppError(
                "Файл ба анбор бор карда нашудааст.",
                code="file_object_missing",
                http_status=409,
            )
        # *** ЧАРО ҲАД ИН ҶО ТАКРОР МЕШАВАД (W2-B) ***
        #
        # `FILE_MAX_UPLOAD_BYTES` то ҳол ТАНҲО ба даъвои `size` татбиқ мешуд.
        # `presign_upload` бошад `generate_presigned_url("put_object")` аст ва
        # он шарти `content-length-range`-ро ДАСТГИРӢ НАМЕКУНАД (танҳо
        # `generate_presigned_post` дорад) — яъне худи анбор ҳеҷ ҳадро намедид.
        # Probe: `presign(size=1)` → PUT-и 28 MiB → `complete` = 200 бо
        # `size=29360128`, 12% болотар аз ҳад.
        #
        # ⚠️ Ба nginx (`client_max_body_size 30m`) ТАКЯ КАРДАН МУМКИН НЕСТ:
        # имзо танҳо ба РОҲ баста аст, на ба `Host`. Probe ҳамон URL-ро рост ба
        # нуқтаи анбор равона кард ва 40 MiB-ро гузаронд (160% аз ҳад). Дар S3-и
        # воқеӣ `AWS_S3_PUBLIC_ENDPOINT_URL` умуман аз nginx намегузарад.
        #
        # 【ЧАРО ба `generate_presigned_post` НАГУЗАШТЕМ】Он қарордоди МИЗОҶро
        # мешиканад: `presign_upload` ҳоло `{method:"PUT", url, headers}`
        # медиҳад ва ҳамаи мизоҷҳо (dashboard, портал, e2e, тестҳои contract)
        # блобро бо `PUT` мефиристанд. Presigned POST бошад `multipart/form-data`
        # бо майдонҳои имзо мехоҳад — ин тағйири ҳамаи роҳҳои боркунӣ мебуд, на
        # ислоҳи нуқсон. Санҷиши СЕРВЕРӢ ҳамон кафолатро медиҳад: байти зиёдатӣ
        # ҳеҷ гоҳ `ready` намешавад ва фавран аз анбор бароварда мешавад.
        if actual_size > settings.FILE_MAX_UPLOAD_BYTES:
            _abandon_upload(file_object, storage)
            raise err.AppError(
                "Файл аз ҳад калон аст.",
                code="file_too_large",
                http_status=413,
                details={"max_bytes": settings.FILE_MAX_UPLOAD_BYTES, "actual_bytes": actual_size},
            )

        # Ҳаҷми ВОҚЕӢ сабт мешавад, на даъвои presign — вагарна `storage_bytes`
        # -и `limit_registry` рақами дурӯғро ҷамъ мекард ва квота бе ҳеҷ
        # ҳиллаи мураккаб дур зада мешуд.
        #
        # Квота низ бо ҳаҷми ВОҚЕӢ такрор мешавад: санҷиши `initiate_upload`
        # ба даъво такя мекунад ва бо `size=1` дур зада мешуд. Ин ягона ҷоест,
        # ки ҳаҷми ҳақиқӣ пеш аз ба ҳисоби `storage_bytes` даромадани сатр
        # маълум аст.
        if actual_size != file_object.size:
            file_object.size = actual_size
        try:
            entitlements.require_capacity(
                file_object.company, Limit.STORAGE_BYTES, amount=actual_size
            )
        except Exception:
            _abandon_upload(file_object, storage)
            raise

    file_object.status = FileObject.Status.READY
    file_object.completed_at = timezone.now()
    if checksum:
        file_object.checksum = checksum
    file_object.save(update_fields=["status", "completed_at", "checksum", "size", "updated_at"])
    audit.record(
        "file.upload_completed",
        company=file_object.company,
        actor=file_object.uploaded_by,
        entity_type="file",
        entity_id=file_object.pk,
        request=request,
    )
    return file_object


def download_url(file_object: FileObject, *, actor=None, request=None) -> str:
    """Caller MUST have already checked tenant scope + file.view permission."""
    if file_object.status not in (FileObject.Status.READY, FileObject.Status.UPLOADED):
        raise err.AppError("Файл дастрас нест.", code="file_not_found", http_status=404)
    url = get_storage().presign_download(file_object.object_key)
    audit.record(
        "file.downloaded",
        company=file_object.company,
        actor=actor,
        entity_type="file",
        entity_id=file_object.pk,
        entity_label=file_object.original_filename,
        severity="notice",
        request=request,
    )
    return url


def delete_file(file_object: FileObject, *, by=None, request=None, force: bool = False) -> None:
    """Файлро НАРМ ҳазф мекунад ва байти онро ба тозакунии анбор медиҳад.

    *** ЧАРО ``force`` ОШКОР АСТ ***

    Ҳазфи файл БЕБОЗГАШТ аст: сатр мемонад, вале байт меравад ва bucket
    versioning хомӯш аст. Дар айни ҳол ``FileObject`` ҳеҷ гоҳ ҶИСМОНӢ ҳазф
    намешавад, яъне ``PROTECT`` ҳеҷ гоҳ шӯр намезанад ва ``SET_NULL`` ҳеҷ гоҳ
    кор намекунад — ҳимояи худи база ин ҷо ХОМӮШ аст.

    Бинобар ин ду роҳи ГУНОГУН лозим аст:

    * роҳи API (корбар тугмаро пахш кард) — ``force=False``: агар ягон объекти
      домен ба файл ишора кунад, ``FileInUse`` (409). Вагарна корбар расми
      муқоваи бинои худро мебурд ва ``BuildingPublicProfile.cover_image`` ба
      байти НЕСТ ишора мекард — маҳз ҳамон 15 слоти овезон, ки аудит ёфт;
    * роҳи СИСТЕМА (``crm.tasks_exports``, ``compliance.tasks``, ``crm.tasks``,
      ``construction.services_daily``) — ``force=True``: он ҷо пайванди зинда
      ҚАРОРДОДИ ТАРҲРЕЗИШУДА аст. Сатри ``CRMExportJob``/``DataExportJob``
      ҳамчун таърих мемонад ва пас аз ``expired`` шудан ба файли рафта ишора
      мекунад; ``DailyReportAttachment`` бошад soft-delete мешавад ва FK-и он
      зинда мемонад. Бе ``force`` ислоҳ маҳз ҳамин ҷараёнҳоро мешикаст.
    """
    from .references import (
        clear_live_nullable_references,
        live_nullable_references,
        referenced_file_ids,
    )
    from .tasks import delete_orphaned_object

    if not force:
        if referenced_file_ids([file_object.pk]):
            # Танҳо ярлиқи пайвандҳои ``SET_NULL``-и зинда дода мешавад: маҳз
            # онҳоро корбар ХУДАШ аз UI бардошта метавонад. ``PROTECT``
            # (замима, ревизия) роҳи худро дорад — сатри доменро нест кун, на
            # файлро.
            visible = live_nullable_references([file_object.pk]).get(file_object.pk, ())
            raise err.FileInUse(
                details={"file_id": str(file_object.pk), "references": list(visible)}
            )
    else:
        # Роҳи система: пайванди ``PROTECT`` қарордод аст ва даст расонида
        # намешавад, вале майдони ``SET_NULL``-и сатри ЗИНДА бояд холӣ шавад —
        # вагарна UI ба FK-и мурда ишора мекунад.
        clear_live_nullable_references(file_object.pk)

    file_object.status = FileObject.Status.DELETED
    file_object.save(update_fields=["status", "updated_at"])
    file_object.soft_delete(by=by)

    # *** ЧАРО ``on_commit``, НА ``delay()``-и БЕВОСИТА ***
    #
    # Чор даъваткунанда аз панҷ ДАРУНИ ``transaction.atomic()``-анд ва се-тои
    # онҳо истисноро дар ``except Exception`` фурӯ мебаранд. Бо ``delay()``-и
    # бевосита worker метавонист байтро ПЕШ аз commit барорад — ва агар
    # транзаксия баъд rollback мешуд, сатр ЗИНДА ва «солим» (``status=ready``,
    # ``deleted_at=None``) мемонд, вале байт МУРДА. Ҳеҷ task-и муросокунӣ инро
    # намебинад: ``cleanup_pending_uploads`` танҳо ``status=pending``-ро
    # мебинад, ``purge_deleted_files`` танҳо ``deleted_at IS NOT NULL``-ро.
    #
    # Берун аз ``atomic()`` Django callback-ро ФАВРАН иҷро мекунад, бинобар ин
    # роҳи ``views.perform_destroy`` (``ATOMIC_REQUESTS=False``) бетағйир
    # мемонад. Ҳамон қоидаро ``tasks.cleanup_pending_uploads`` аллакай риоя
    # мекунад (``delay`` ПАС аз баромадан аз ``atomic()``).
    object_key = file_object.object_key
    transaction.on_commit(lambda: delete_orphaned_object.delay(object_key))
    audit.record(
        "file.deleted",
        company=file_object.company,
        actor=by,
        entity_type="file",
        entity_id=file_object.pk,
        severity="warning",
        request=request,
    )
