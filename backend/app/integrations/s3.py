"""Клиент S3-совместимого хранилища (MinIO в dev, S3 в prod)."""

from __future__ import annotations

import re
import uuid
from functools import lru_cache
from typing import cast

import boto3
from botocore.client import BaseClient, Config

from app.core.config import get_settings

MAX_UPLOAD_BYTES = 50 * 1024 * 1024
MAX_IMPORT_BYTES = 15 * 1024 * 1024
PRESIGNED_UPLOAD_TTL_SECONDS = 900
PRESIGNED_DOWNLOAD_TTL_SECONDS = 3600


@lru_cache
def _s3_client(*, public: bool = False) -> BaseClient:
    """Клиент boto3 S3. public=True — endpoint для presigned URL (браузер)."""
    settings = get_settings()
    endpoint = settings.s3_endpoint_url
    if public:
        endpoint = settings.s3_public_endpoint_url or settings.s3_endpoint_url
    return boto3.client(
        "s3",
        endpoint_url=endpoint,
        aws_access_key_id=settings.s3_access_key,
        aws_secret_access_key=settings.s3_secret_key,
        region_name=settings.s3_region,
        config=Config(
            signature_version="s3v4",
            s3={"addressing_style": settings.s3_addressing_style},
        ),
    )


def _presigned_client() -> BaseClient:
    return _s3_client(public=True)


def sanitize_filename(name: str) -> str:
    """Оставляет безопасное имя файла для ключа S3."""
    base = name.strip().replace("\\", "/").split("/")[-1]
    safe = re.sub(r"[^\w.\-() ]+", "_", base, flags=re.UNICODE)
    return (safe[:200] or "file").strip()


def build_s3_key(*, team_id: uuid.UUID, original_name: str) -> str:
    """Формирует уникальный ключ объекта в бакете."""
    return f"teams/{team_id}/{uuid.uuid4()}/{sanitize_filename(original_name)}"


def build_import_s3_key(*, team_id: uuid.UUID, original_name: str) -> str:
    """Временный ключ для импорта песни (удаляется после preview)."""
    return f"teams/{team_id}/imports/{uuid.uuid4()}/{sanitize_filename(original_name)}"


def validate_import_s3_key(*, team_id: uuid.UUID, s3_key: str) -> None:
    """Проверяет, что ключ принадлежит временному импорту команды."""
    prefix = f"teams/{team_id}/imports/"
    if not s3_key.startswith(prefix):
        msg = "Недопустимый ключ файла импорта"
        raise ValueError(msg)


def get_object_bytes(*, s3_key: str) -> bytes:
    """Скачивает объект из S3 в память."""
    settings = get_settings()
    response = _s3_client().get_object(Bucket=settings.s3_bucket, Key=s3_key)
    body = response["Body"].read()
    return bytes(body)


def delete_object(*, s3_key: str) -> None:
    """Удаляет объект из S3 (игнорирует отсутствие)."""
    settings = get_settings()
    _s3_client().delete_object(Bucket=settings.s3_bucket, Key=s3_key)


def generate_presigned_upload_url(
    *,
    s3_key: str,
    content_type: str,
) -> str:
    """Возвращает presigned URL для PUT загрузки объекта."""
    settings = get_settings()
    return cast(
        str,
        _presigned_client().generate_presigned_url(
            ClientMethod="put_object",
            Params={
                "Bucket": settings.s3_bucket,
                "Key": s3_key,
                "ContentType": content_type,
            },
            ExpiresIn=PRESIGNED_UPLOAD_TTL_SECONDS,
        ),
    )


def generate_presigned_download_url(*, s3_key: str) -> str:
    """Возвращает presigned URL для GET скачивания объекта."""
    settings = get_settings()
    return cast(
        str,
        _presigned_client().generate_presigned_url(
            ClientMethod="get_object",
            Params={
                "Bucket": settings.s3_bucket,
                "Key": s3_key,
            },
            ExpiresIn=PRESIGNED_DOWNLOAD_TTL_SECONDS,
        ),
    )
