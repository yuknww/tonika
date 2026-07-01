"""Наполнение демо-песнями: песни, версии (ChordPro), источники, материалы, прогресс.

Построитель переиспользуется seed-скриптом (`app.scripts.seed`) и рантайм-демо
(`/auth/demo-login`). Чистые функции без побочных зависимостей от приложения.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import MaterialProgressStatus, SongMaterialKind, SongSourceType
from app.models.material import MaterialProgress, SongMaterial
from app.models.song import Song, SongSource, SongVersion

# ChordPro-исходники (формат — см. docs/architecture/chords.md): инлайн-аккорды в [],
# секции строкой с '#', директивы в {}. Транспонирование считает клиент.
_BOZHE_BLAG = """{title: Бог так благ}
{key: G}

# Куплет
[G]Бог так благ, Он верен все[D]гда
[Em]Милость Его не конча[C]ется
[G]Снова и снова я ви[D]жу
[C]Как Ты благ ко [G]мне

# Припев
[G]Бог так благ
[D]Бог так благ
[Em]Бог так [C]благ
[D]Он благ ко [G]мне
"""

_VELIKIY_BOG = """{title: Велик наш Бог}
{key: D}

# Куплет
[D]Велик наш Бог, [A]пойте с ним
[Bm]Велик наш Бог, и [G]Он есть Царь
[D]Земля, узри, и [A]вся земля
[G]Велик наш [D]Бог
"""

_SVYAT = """{title: Свят}
{key: C}

# Куплет
[C]Свят, свят, свят [F]Господь
[C]Бог Вседержи[G]тель
[Am]Вся земля по[F]лна
[C]Славы Тво[G]ей, о [C]Бог
"""

_TY_DOSTOIN = """{title: Ты достоин}
{key: A}

# Куплет
[A]Ты достоин, Гос[E]подь
[F#m]Принять славу и [D]честь
[A]Пред Тобою скло[E]нюсь
[D]Ты достоин [A]хвалы
"""


@dataclass
class SongSeed:
    """Описание одной демо-песни для наполнения."""

    title: str
    artist: str | None
    default_key: str
    bpm: int
    content: str
    source_url: str
    tags: list[str] = field(default_factory=list)


_SONGS: list[SongSeed] = [
    SongSeed(
        title="Бог так благ",
        artist="Worship Together",
        default_key="G",
        bpm=72,
        content=_BOZHE_BLAG,
        source_url="https://youtu.be/example-bog-tak-blag",
        tags=["поклонение", "медленная"],
    ),
    SongSeed(
        title="Велик наш Бог",
        artist="Chris Tomlin",
        default_key="D",
        bpm=80,
        content=_VELIKIY_BOG,
        source_url="https://youtu.be/example-velik-nash-bog",
        tags=["прославление"],
    ),
    SongSeed(
        title="Свят",
        artist=None,
        default_key="C",
        bpm=68,
        content=_SVYAT,
        source_url="https://youtu.be/example-svyat",
        tags=["поклонение"],
    ),
    SongSeed(
        title="Ты достоин",
        artist=None,
        default_key="A",
        bpm=76,
        content=_TY_DOSTOIN,
        source_url="https://youtu.be/example-ty-dostoin",
        tags=["прославление", "финал"],
    ),
]


async def seed_songs(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    created_by: uuid.UUID,
    role_ids: dict[str, uuid.UUID],
    progress_user_id: uuid.UUID,
) -> list[uuid.UUID]:
    """Создаёт демо-песни с версиями, источниками, материалами и прогрессом.

    Возвращает идентификаторы песен в порядке `_SONGS`.
    """
    song_ids: list[uuid.UUID] = []
    for index, seed in enumerate(_SONGS):
        song = Song(
            team_id=team_id,
            title=seed.title,
            artist=seed.artist,
            language="ru",
            original_key=seed.default_key,
            default_key=seed.default_key,
            bpm=seed.bpm,
            meter="4/4",
            tags=seed.tags,
            created_by=created_by,
        )
        db.add(song)
        await db.flush()
        song_ids.append(song.id)

        db.add(
            SongVersion(
                song_id=song.id,
                key=seed.default_key,
                content=seed.content,
                notes="Основная версия команды.",
                is_primary=True,
            )
        )
        db.add(
            SongSource(
                song_id=song.id,
                type=SongSourceType.YOUTUBE,
                url=seed.source_url,
                title=seed.title,
                artist=seed.artist,
                original_key=seed.default_key,
                team_key=seed.default_key,
            )
        )
        await _seed_materials(
            db,
            song_id=song.id,
            created_by=created_by,
            role_ids=role_ids,
            progress_user_id=progress_user_id,
            with_progress=index < 2,
        )
    return song_ids


async def _seed_materials(
    db: AsyncSession,
    *,
    song_id: uuid.UUID,
    created_by: uuid.UUID,
    role_ids: dict[str, uuid.UUID],
    progress_user_id: uuid.UUID,
    with_progress: bool,
) -> None:
    """Создаёт материалы песни и (опц.) прогресс главного пользователя по ним."""
    drums_note = SongMaterial(
        song_id=song_id,
        team_role_id=role_ids.get("Барабаны"),
        kind=SongMaterialKind.NOTE,
        title="Подсказка барабанщику",
        note="Вступление — только хэт; в припеве открытый ход, следить за переходами.",
        created_by=created_by,
    )
    review_video = SongMaterial(
        song_id=song_id,
        team_role_id=None,
        kind=SongMaterialKind.YOUTUBE,
        url="https://youtu.be/example-review",
        title="Разбор песни (видео)",
        created_by=created_by,
    )
    db.add_all([drums_note, review_video])
    await db.flush()

    if with_progress:
        db.add(
            MaterialProgress(
                material_id=drums_note.id,
                user_id=progress_user_id,
                status=MaterialProgressStatus.DONE,
            )
        )
        db.add(
            MaterialProgress(
                material_id=review_video.id,
                user_id=progress_user_id,
                status=MaterialProgressStatus.OPENED,
            )
        )
