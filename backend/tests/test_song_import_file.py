"""Тесты импорта из PDF, Word и фото (фаза 2)."""

from __future__ import annotations

import json
import uuid
from io import BytesIO

import fitz
import httpx
import pytest
from docx import Document
from httpx import AsyncClient

from app.core.telegram import TelegramUser
from app.integrations import s3 as s3_client
from app.services.song_import.ai.client import AiImportClient, _parse_ai_json
from app.services.song_import.ai.models import IMPORT_AI_MODEL, resolve_import_model
from app.services.song_import.extractors.detect import detect_file_kind
from app.services.song_import.extractors.docx import extract_docx_text
from app.services.song_import.extractors.pdf import extract_pdf_text
from app.services.song_import.providers.file import needs_ai_fallback, parse_extracted_text
from tests.fixtures.song_import_samples import HOLYCHORDS_SHEET
from tests.test_song_import_flow import auth_headers, login


def _make_fake_verify(telegram_id: str) -> TelegramUser:
    return TelegramUser(
        telegram_id=telegram_id,
        display_name=f"User {telegram_id}",
        username=None,
        avatar_url=None,
    )


@pytest.fixture(autouse=True)
def patch_verify_init_data(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        "app.services.auth_service.verify_init_data",
        lambda init_data, *, bot_token, max_age_seconds=86400: _make_fake_verify(init_data),
    )


def _make_docx_bytes(text: str) -> bytes:
    document = Document()
    document.add_paragraph(text)
    buffer = BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def _make_pdf_bytes(text: str) -> bytes:
    document = fitz.open()
    try:
        page = document.new_page()
        page.insert_text((72, 72), text)
        return document.tobytes()
    finally:
        document.close()


def test_resolve_import_model(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.core.config import get_settings

    monkeypatch.delenv("AI_IMPORT_MODEL", raising=False)
    get_settings.cache_clear()
    assert resolve_import_model() == IMPORT_AI_MODEL == "openai/gpt-5.6-luna-pro"

    monkeypatch.setenv("AI_IMPORT_MODEL", "google/gemini-2.5-flash-lite")
    get_settings.cache_clear()
    assert resolve_import_model() == "google/gemini-2.5-flash-lite"
    get_settings.cache_clear()


def test_detect_file_kind_by_mime_and_extension() -> None:
    assert detect_file_kind(original_name="song.pdf", content_type="application/pdf") == "pdf"
    assert (
        detect_file_kind(
            original_name="sheet.docx",
            content_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        )
        == "docx"
    )
    assert detect_file_kind(original_name="photo.jpg", content_type="image/jpeg") == "photo"
    assert (
        detect_file_kind(original_name="scan.PNG", content_type="application/octet-stream")
        == "photo"
    )

    with pytest.raises(ValueError, match="не поддерживается"):
        detect_file_kind(original_name="legacy.doc", content_type="application/msword")


def test_extract_docx_text() -> None:
    data = _make_docx_bytes(HOLYCHORDS_SHEET)
    text = extract_docx_text(data)
    assert "Вступление" in text
    assert "F/C" in text


def test_extract_pdf_text() -> None:
    data = _make_pdf_bytes(HOLYCHORDS_SHEET)
    text = extract_pdf_text(data)
    assert "C" in text
    assert "F/C" in text


def test_parse_extracted_text_has_chords() -> None:
    preview = parse_extracted_text(HOLYCHORDS_SHEET, provider="docx", title_hint="Test")
    assert preview.provider == "docx"
    assert "[C]" in preview.chordpro_content
    assert not needs_ai_fallback(preview)


def test_parse_ai_json_plain_and_embedded() -> None:
    payload = {
        "title": "Test Song",
        "artist": "Artist",
        "original_key": "C",
        "chordpro_content": "{title: Test}\n[C]Line",
        "warnings": [],
    }
    parsed = _parse_ai_json(json.dumps(payload))
    assert parsed.title == "Test Song"
    assert "[C]" in parsed.chordpro_content

    wrapped = f"Here is JSON:\n{json.dumps(payload)}\nDone."
    parsed_wrapped = _parse_ai_json(wrapped)
    assert parsed_wrapped.title == "Test Song"


@pytest.mark.asyncio
async def test_ai_client_parse_text_mock(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.core.config import get_settings

    monkeypatch.setenv("AI_IMPORT_ENABLED", "true")
    monkeypatch.setenv("AI_IMPORT_API_KEY", "test-key")
    get_settings.cache_clear()

    response_payload = {
        "choices": [
            {
                "message": {
                    "content": json.dumps(
                        {
                            "title": "AI Song",
                            "chordpro_content": "[C]Hello",
                            "warnings": [],
                        }
                    )
                }
            }
        ]
    }

    class FakeResponse:
        status_code = 200

        def json(self) -> dict[str, object]:
            return response_payload

    async def fake_post(*_args: object, **_kwargs: object) -> FakeResponse:
        return FakeResponse()

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)

    client = AiImportClient()
    result = await client.parse_text(
        raw_text=HOLYCHORDS_SHEET,
        title_hint="Hint",
    )
    assert result.title == "AI Song"
    assert "[C]" in result.chordpro_content
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_import_upload_url_and_docx_preview(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    token = await login(client, "import-file-user")
    headers = auth_headers(token)
    team_resp = await client.post(
        "/api/v1/teams",
        json={"name": "File Import Team"},
        headers=headers,
    )
    assert team_resp.status_code == 201
    team_id = team_resp.json()["id"]

    docx_bytes = _make_docx_bytes(HOLYCHORDS_SHEET)
    deleted_keys: list[str] = []

    def fake_get_object_bytes(*, s3_key: str) -> bytes:
        return docx_bytes

    def fake_delete_object(*, s3_key: str) -> None:
        deleted_keys.append(s3_key)

    monkeypatch.setattr(s3_client, "get_object_bytes", fake_get_object_bytes)
    monkeypatch.setattr(s3_client, "delete_object", fake_delete_object)

    docx_mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    upload_resp = await client.post(
        f"/api/v1/teams/{team_id}/songs/import/upload-url",
        json={
            "original_name": "sad.docx",
            "content_type": docx_mime,
            "size_bytes": len(docx_bytes),
        },
        headers=headers,
    )
    assert upload_resp.status_code == 200, upload_resp.text
    body = upload_resp.json()
    s3_key = body["s3_key"]
    assert body["content_type"] == docx_mime
    assert s3_key.startswith(f"teams/{team_id}/imports/")

    preview_resp = await client.post(
        f"/api/v1/teams/{team_id}/songs/import/preview",
        json={"source": "file", "s3_key": s3_key},
        headers=headers,
    )
    assert preview_resp.status_code == 200, preview_resp.text
    preview = preview_resp.json()
    assert preview["provider"] == "docx"
    assert "[C]" in preview["chordpro_content"]
    assert deleted_keys == [s3_key]


@pytest.mark.asyncio
async def test_import_upload_url_resolves_octet_stream_mime(client: AsyncClient) -> None:
    """Presigned URL подписывается с MIME по расширению; клиент получает его в ответе."""
    token = await login(client, "import-mime-user")
    headers = auth_headers(token)
    team_resp = await client.post(
        "/api/v1/teams",
        json={"name": "Mime Team"},
        headers=headers,
    )
    assert team_resp.status_code == 201
    team_id = team_resp.json()["id"]

    upload_resp = await client.post(
        f"/api/v1/teams/{team_id}/songs/import/upload-url",
        json={
            "original_name": "sheet.png",
            "content_type": "application/octet-stream",
            "size_bytes": 1024,
        },
        headers=headers,
    )
    assert upload_resp.status_code == 200, upload_resp.text
    assert upload_resp.json()["content_type"] == "image/png"


@pytest.mark.asyncio
async def test_import_photo_requires_team_plan(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    token = await login(client, "import-photo-user")
    headers = auth_headers(token)
    team_resp = await client.post("/api/v1/teams", json={"name": "Photo Team"}, headers=headers)
    assert team_resp.status_code == 201
    team_id = team_resp.json()["id"]

    async def deny_ai(*_args: object, **_kwargs: object) -> bool:
        return False

    monkeypatch.setattr("app.services.billing_service.feature_enabled", deny_ai)
    monkeypatch.setattr(
        s3_client,
        "get_object_bytes",
        lambda *, s3_key: b"\xff\xd8\xff\xe0" + b"\x00" * 100,
    )
    monkeypatch.setattr(s3_client, "delete_object", lambda *, s3_key: None)

    s3_key = s3_client.build_import_s3_key(
        team_id=uuid.UUID(team_id),
        original_name="photo.jpg",
    )
    preview_resp = await client.post(
        f"/api/v1/teams/{team_id}/songs/import/preview",
        json={"source": "file", "s3_key": s3_key},
        headers=headers,
    )
    assert preview_resp.status_code == 403
    body = preview_resp.json()
    message = body.get("error", body).get("message", body.get("detail", ""))
    assert "Team" in message
