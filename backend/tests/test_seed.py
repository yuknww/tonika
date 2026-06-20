"""Тесты seed-скрипта: строгая идемпотентность и отсутствие дублей в `/me/home`.

Прогоняют `run_seed` на тестовой БД дважды подряд (повторный прогон не должен падать на
FK-зависимостях) и проверяют, что кросс-командный блок «что разобрать» не повторяет песни.
"""

from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import AuthProvider
from app.models.team import Team
from app.models.user import AuthIdentity
from app.scripts.seed import run_seed
from app.services.me_service import MeService

# telegram_id главного демо-пользователя (Тимофей) из seed.
_TIMOFEY_TELEGRAM_ID = "1001"


async def _timofey_user_id(db: AsyncSession) -> str:
    result = await db.execute(
        select(AuthIdentity.user_id).where(
            AuthIdentity.provider == AuthProvider.TELEGRAM,
            AuthIdentity.identifier == _TIMOFEY_TELEGRAM_ID,
        )
    )
    user_id = result.scalar_one_or_none()
    assert user_id is not None
    return str(user_id)


async def test_seed_is_idempotent(db_session: AsyncSession) -> None:
    """Два прогона seed подряд проходят без ошибок и не плодят дублей команд."""
    await run_seed(db_session)
    # Повторный прогон поверх уже засеянных данных не должен падать на FK-зависимостях.
    await run_seed(db_session)

    result = await db_session.execute(select(func.count()).select_from(Team))
    # Ровно две демо-команды: «Основная команда» и «Молодёжная команда».
    assert result.scalar_one() == 2


async def test_me_home_to_learn_has_no_duplicate_songs(db_session: AsyncSession) -> None:
    """«Что разобрать» не повторяет одну и ту же песню (одна карточка на песню в команде)."""
    await run_seed(db_session)
    user_id = await _timofey_user_id(db_session)

    home = await MeService(db_session).home(user_id=uuid.UUID(user_id))

    song_keys = [(card.team_id, card.song_id) for card in home.to_learn]
    assert len(song_keys) == len(set(song_keys)), "песни в to_learn не должны повторяться"

    material_ids = [card.material_id for card in home.to_learn]
    assert len(material_ids) == len(set(material_ids)), (
        "материалы в to_learn не должны дублироваться"
    )
    assert home.to_learn, "у Тимофея должны быть материалы «что разобрать»"
