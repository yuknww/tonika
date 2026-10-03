"""Размеры JPEG/PNG/WebP из заголовка без распаковки пикселей изображения."""

from __future__ import annotations

_JPEG_SOF = frozenset(
    {0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF}
)


def photo_dimensions(image_bytes: bytes) -> tuple[int, int]:
    """Читает размеры из поддерживаемого формата до любых операций декодера.

    Публичный PyMuPDF image_profile в некоторых версиях падает на bytes, а загрузка
    PNG декодером может уже распаковать растр. Для лимита нужны только заголовки.
    """
    if image_bytes.startswith(b"\xff\xd8"):
        dimensions = _jpeg_dimensions(image_bytes)
    elif image_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        if len(image_bytes) < 33 or image_bytes[8:16] != b"\0\0\0\rIHDR":
            raise ValueError("Некорректный заголовок PNG")
        dimensions = (_integer(image_bytes[16:20]), _integer(image_bytes[20:24]))
    elif image_bytes[:4] == b"RIFF" and image_bytes[8:12] == b"WEBP":
        dimensions = _webp_dimensions(image_bytes)
    else:
        raise ValueError("Неизвестный формат фото")
    if min(dimensions) < 1:
        raise ValueError("Некорректные размеры фото")
    return dimensions


def _integer(value: bytes, *, little_endian: bool = False) -> int:
    return int.from_bytes(value, "little" if little_endian else "big")


def _jpeg_dimensions(image_bytes: bytes) -> tuple[int, int]:
    position = 2
    dimensions: tuple[int, int] | None = None
    while position < len(image_bytes):
        if image_bytes[position] != 0xFF:
            break
        while position < len(image_bytes) and image_bytes[position] == 0xFF:
            position += 1
        if position >= len(image_bytes):
            break
        marker = image_bytes[position]
        position += 1
        if marker in {0xDA, 0xD9}:  # Пиксели начинаются с SOS; их не читаем.
            if dimensions is not None:
                return dimensions
            break
        if marker in {0x01, 0xD8, *range(0xD0, 0xD8)}:
            continue
        length = _integer(image_bytes[position : position + 2])
        if length < 2 or position + length > len(image_bytes):
            break
        if marker in _JPEG_SOF:
            if length < 8 or dimensions is not None:
                break
            dimensions = (
                _integer(image_bytes[position + 5 : position + 7]),
                _integer(image_bytes[position + 3 : position + 5]),
            )
        position += length
    raise ValueError("Некорректный заголовок JPEG")


def _webp_dimensions(image_bytes: bytes) -> tuple[int, int]:
    end = _integer(image_bytes[4:8], little_endian=True) + 8
    if end > len(image_bytes) or end < 12:
        raise ValueError("Некорректный заголовок WebP")
    position = 12
    dimensions: list[tuple[int, int]] = []
    while position + 8 <= end:
        kind = image_bytes[position : position + 4]
        size = _integer(image_bytes[position + 4 : position + 8], little_endian=True)
        start = position + 8
        if start + size > end:
            raise ValueError("Некорректный блок WebP")
        header = image_bytes[start : start + min(size, 10)]
        frame_dimensions = _webp_frame_dimensions(kind, header)
        if frame_dimensions is not None:
            dimensions.append(frame_dimensions)
        position = start + size + size % 2
    if not dimensions:
        raise ValueError("В WebP отсутствуют размеры изображения")
    # Проверяем и холст VP8X, и размеры растра VP8/VP8L, если присутствуют оба.
    return max(dimensions, key=lambda value: value[0] * value[1])


def _webp_frame_dimensions(kind: bytes, header: bytes) -> tuple[int, int] | None:
    if kind == b"VP8X" and len(header) == 10:
        return (
            _integer(header[4:7], little_endian=True) + 1,
            _integer(header[7:10], little_endian=True) + 1,
        )
    if kind == b"VP8 " and len(header) >= 10 and header[3:6] == b"\x9d\x01\x2a":
        return (
            _integer(header[6:8], little_endian=True) & 0x3FFF,
            _integer(header[8:10], little_endian=True) & 0x3FFF,
        )
    if kind == b"VP8L" and len(header) >= 5 and header[0] == 0x2F:
        packed = _integer(header[1:5], little_endian=True)
        return ((packed & 0x3FFF) + 1, ((packed >> 14) & 0x3FFF) + 1)
    return None
