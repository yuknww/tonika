"""Подготовка цветных ракурсов одного фото для чтения мелких рукописных аккордов."""

from __future__ import annotations

from dataclasses import dataclass

import fitz

from app.services.song_import.ai.photo_dimensions import photo_dimensions

_MAX_PIXELS = 40_000_000
_MAX_VIEW_SIDE = 2048
_DETAIL_THRESHOLD = 1400


@dataclass(frozen=True)
class PhotoView:
    """Подписанный фрагмент того же листа, а не дополнительная страница песни."""

    label: str
    image_bytes: bytes


def prepare_photo_views(image_bytes: bytes, *, content_type: str) -> list[PhotoView]:
    """Учитывает EXIF и создаёт обзор и до трёх перекрывающихся цветных фрагментов.

    Разрешение не повышается выше исходного, фильтры и пороговое обесцвечивание не
    применяются: они могут стереть слабые штрихи, диезы и исправления поверх текста.
    """
    file_type = content_type.split(";")[0].strip().removeprefix("image/")
    if file_type not in {"jpeg", "png", "webp"}:
        raise ValueError("Формат фото не поддерживается. Используйте JPEG, PNG или WebP")
    try:
        width, height = photo_dimensions(image_bytes)
        if width * height > _MAX_PIXELS:
            raise ValueError("Фото слишком большое (максимум 40 мегапикселей)")
        with fitz.open(stream=image_bytes, filetype=file_type) as source:
            with fitz.open(stream=source.convert_to_pdf(), filetype="pdf") as document:
                return _page_views(document[0])
    except (RuntimeError, ValueError, fitz.mupdf.FzErrorBase) as exc:
        if isinstance(exc, ValueError) and str(exc).startswith("Фото слишком большое"):
            raise
        raise ValueError("Не удалось прочитать фото. Загрузите JPEG, PNG или WebP") from exc


def _page_views(page: fitz.Page) -> list[PhotoView]:
    image = page.get_images()[0]
    width, height = image[2], image[3]
    if width * height > _MAX_PIXELS:
        raise ValueError("Фото слишком большое (максимум 40 мегапикселей)")
    # Размеры изображения не зависят от DPI. Page уже учитывает EXIF-поворот.
    native_scale = max(width, height) / max(page.rect.width, page.rect.height)
    views = [PhotoView("Обзор всего листа", _render(page, page.rect, native_scale))]
    if max(width, height) < _DETAIL_THRESHOLD:
        return views
    is_vertical = page.rect.height >= page.rect.width
    direction = "сверху вниз" if is_vertical else "слева направо"
    for index, (start, end) in enumerate(((0.0, 0.4), (0.3, 0.7), (0.6, 1.0)), start=1):
        rect = fitz.Rect(page.rect)
        if is_vertical:
            rect.y0, rect.y1 = page.rect.height * start, page.rect.height * end
        else:
            rect.x0, rect.x1 = page.rect.width * start, page.rect.width * end
        label = f"Фрагмент {index}/3 того же листа, {direction}, {start:.0%}–{end:.0%}"
        views.append(PhotoView(label, _render(page, rect, native_scale)))
    return views


def _render(page: fitz.Page, rect: fitz.Rect, native_scale: float) -> bytes:
    scale = min(native_scale, _MAX_VIEW_SIDE / max(rect.width, rect.height))
    pixmap = page.get_pixmap(matrix=fitz.Matrix(scale, scale), clip=rect, alpha=False)
    return bytes(pixmap.tobytes("jpeg", jpg_quality=95))
