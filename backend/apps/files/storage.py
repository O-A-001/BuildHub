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
    @abstractmethod
    def presign_upload(self, key: str, content_type: str) -> dict: ...

    @abstractmethod
    def presign_download(self, key: str) -> str: ...

    @abstractmethod
    def delete(self, key: str) -> None: ...


class LocalFileStorage(FileStorage):
    """Dev/test backend — no external service. Returns deterministic URLs."""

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

    def delete(self, key: str) -> None:
        self._client().delete_object(Bucket=settings.AWS_STORAGE_BUCKET_NAME, Key=key)


def get_storage() -> FileStorage:
    if settings.FILE_STORAGE_BACKEND == "s3":
        return S3FileStorage()
    return LocalFileStorage()
