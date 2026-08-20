"""Storage abstraction: S3/MinIO (presigned URLs) or local dev backend.

Authorization is enforced by callers BEFORE a signed URL is ever produced
(08-security/file-security.md). Signed URLs are short-lived (FILE_SIGNED_URL_TTL).
"""

from __future__ import annotations

import uuid
from abc import ABC, abstractmethod

from django.conf import settings


def build_object_key(company_id, category: str) -> str:
    safe_category = (category or "general").strip("/").replace("..", "") or "general"
    return f"companies/{company_id}/{safe_category}/{uuid.uuid4()}"


class FileStorage(ABC):
    #: Оё ин backend метавонад мавҷудияти объектро ВОҚЕАН тасдиқ кунад.
    #:
    #: 【ЧАРО ПАРЧАМ, НА ФАРЗИЯ】``complete_upload`` бояд пеш аз `ready` кардани
    #: сатр бипурсад, ки байт воқеан навишта шудааст. Backend-и маҳаллӣ ин
    #: саволро ҶАВОБ ДОДА НАМЕТАВОНАД — вай умуман анбор надорад. Бе ин парчам
    #: ду роҳи бад мемонд: ё ҳамеша «ҳа» гуфтан (яъне санҷиш сохта мешуд), ё
    #: ҳамеша «не» (яъне dev умуман кор намекард). Парчам ҳақиқатро ошкор
    #: мекунад ва қарорро ба даъваткунанда медиҳад.
    verifies_uploads: bool = True

    @abstractmethod
    def presign_upload(self, key: str, content_type: str) -> dict: ...

    @abstractmethod
    def presign_download(self, key: str) -> str: ...

    @property
    def download_ttl(self) -> int | None:
        """Мӯҳлати эътибори истиноди боркашӣ бо сония, ё ``None``.

        ``None`` маънои «ин истинод мӯҳлат надорад»-ро дорад — на «намедонам».
        Анбори маҳаллӣ URL-и имзонашуда медиҳад, пас ҳақиқатан мӯҳлат надорад;
        S3 бошад мӯҳлати воқеиро медонад ва бояд онро гӯяд.

        То ин ҷо `GET /files/{id}/download-url/` ҳамеша `expires_in: null`-и
        САХТНАВИШТАШУДА бармегардонд, ҳатто вақте URL воқеан имзошуда ва
        мӯҳлатдор буд. Сарҳади ҳамсоя (`…/revisions/{id}/download-url/`) рақами
        дурустро медод — яъне ду сарҳад дар бораи ҳамон анбор ду чизи гуногун
        мегуфтанд, ва мизоҷ намедонист, ки истинод кай мемирад.
        """
        return None

    @abstractmethod
    def delete(self, key: str) -> None: ...

    @abstractmethod
    def stat(self, key: str) -> int | None:
        """Ҳаҷми ВОҚЕИИ объект, ё ``None`` агар он вуҷуд надошта бошад."""
        ...


class LocalFileStorage(FileStorage):
    """Dev/test backend — no external service. Returns deterministic URLs."""

    #: Ин backend анбор надорад: ``presign_upload`` URL-и `MEDIA_URL` медиҳад ва
    #: ҳеҷ кас ба он ҷо наменависад. ``production.py`` онро дар истеҳсол манъ
    #: мекунад, бинобар ин парчами ``False`` танҳо ба dev/тест дахл дорад.
    verifies_uploads = False

    def presign_upload(self, key: str, content_type: str) -> dict:
        return {
            "method": "PUT",
            "url": f"{settings.MEDIA_URL}{key}",
            "headers": {"Content-Type": content_type},
            "expires_in": settings.FILE_SIGNED_URL_TTL,
        }

    def presign_download(self, key: str) -> str:
        return f"{settings.MEDIA_URL}{key}"

    def delete(self, key: str) -> None:  # pragma: no cover - noop in dev/tests
        return None

    def stat(self, key: str) -> int | None:
        """Ҳамеша ``None`` — ин ҷо объекти воқеӣ вуҷуд надорад.

        Даъваткунанда бояд ``verifies_uploads``-ро бисанҷад ва ин ҷавобро
        ҳамчун «файл нест» шарҳ НАДИҲАД.
        """
        return None


class S3FileStorage(FileStorage):
    def _client(self, *, public: bool = False):
        import boto3

        # Presigned URLs handed to a browser must be signed for the public
        # endpoint (the SigV4 signature binds the Host); server-side calls use
        # the internal endpoint.
        endpoint = (
            getattr(settings, "AWS_S3_PUBLIC_ENDPOINT_URL", None) or settings.AWS_S3_ENDPOINT_URL
            if public
            else settings.AWS_S3_ENDPOINT_URL
        )
        return boto3.client(
            "s3",
            endpoint_url=endpoint,
            aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
            region_name=settings.AWS_S3_REGION_NAME,
            use_ssl=settings.AWS_S3_USE_SSL,
        )

    def presign_upload(self, key: str, content_type: str) -> dict:
        url = self._client(public=True).generate_presigned_url(
            "put_object",
            Params={
                "Bucket": settings.AWS_STORAGE_BUCKET_NAME,
                "Key": key,
                "ContentType": content_type,
            },
            ExpiresIn=settings.FILE_SIGNED_URL_TTL,
        )
        return {
            "method": "PUT",
            "url": url,
            "headers": {"Content-Type": content_type},
            "expires_in": settings.FILE_SIGNED_URL_TTL,
        }

    def presign_download(self, key: str) -> str:
        return self._client(public=True).generate_presigned_url(
            "get_object",
            Params={"Bucket": settings.AWS_STORAGE_BUCKET_NAME, "Key": key},
            ExpiresIn=settings.FILE_SIGNED_URL_TTL,
        )

    @property
    def download_ttl(self) -> int | None:
        return int(settings.FILE_SIGNED_URL_TTL)

    def delete(self, key: str) -> None:
        self._client().delete_object(Bucket=settings.AWS_STORAGE_BUCKET_NAME, Key=key)

    def stat(self, key: str) -> int | None:
        """``head_object`` — ягона роҳи фаҳмидани он ки байт ВОҚЕАН омад.

        Мизоҷ рост ба анбор менависад ва backend дар он лаҳза дар байн нест;
        ``complete-upload`` танҳо ДАЪВОи мизоҷ аст. Бе ин пурсиш сатр
        ``ready`` мешуд, дар ҳоле ки ягон байт вуҷуд надорад.

        `404`/`NoSuchKey` ҳолати МУНТАЗИРА аст (мизоҷ бор накард), на хато —
        бинобар ин `None` бармегардад. Ҳар хатои дигар боло мебарояд: «анбор
        ҷавоб надод» ва «файл нест» ду чизи гуногунанд ва омехта кардани онҳо
        маҳз ҳамон роҳи гурезро мекушод.
        """
        from botocore.exceptions import ClientError

        try:
            head = self._client().head_object(Bucket=settings.AWS_STORAGE_BUCKET_NAME, Key=key)
        except ClientError as exc:
            code = str(exc.response.get("Error", {}).get("Code", ""))
            if code in {"404", "NoSuchKey", "NotFound"}:
                return None
            raise
        return int(head.get("ContentLength", 0))


def get_storage() -> FileStorage:
    if settings.FILE_STORAGE_BACKEND == "s3":
        return S3FileStorage()
    return LocalFileStorage()
