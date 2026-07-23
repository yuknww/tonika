"""Доменные константы: дефолтные значения, не зависящие от окружения."""

# Главный демо-пользователь для локальной разработки: используется как seed'ом,
# так и dev-входом (`POST /auth/dev-login`) по умолчанию. Только окружение dev.
DEV_LOGIN_DEFAULT_TELEGRAM_ID = "1001"
DEV_LOGIN_DEFAULT_DISPLAY_NAME = "Тимофей"

# Создаётся при создании команды; внутри команды список можно дополнять и редактировать.
DEFAULT_TEAM_ROLES: list[str] = [
    "Вокал",
    "Бэк-вокал",
    "Акустическая гитара",
    "Электрогитара",
    "Бас",
    "Клавиши",
    "Барабаны",
    "Перкуссия",
    "Звук",
    "Медиа",
    "Ведущий",
]

# Лимиты тарифов (MVP: enforcement выключен, используется только для отображения usage).
PLAN_LIMITS: dict[str, dict[str, int | None]] = {
    "free": {
        "max_teams": 1,
        "max_members": 7,
        "max_songs": 15,
        "max_storage_bytes": 0,
        "max_moderators": 0,
    },
    "team": {
        "max_teams": 1,
        "max_members": 15,
        "max_songs": None,
        "max_storage_bytes": 5_368_709_120,
        "max_moderators": 1,
    },
    "pro": {
        "max_teams": 15,
        "max_members": None,
        "max_songs": None,
        "max_storage_bytes": 21_474_836_480,
        "max_moderators": None,
    },
}

# Платные фичи по тарифам (см. docs/product/monetization.md).
PLAN_FEATURES: dict[str, dict[str, bool]] = {
    "free": {
        "song_transfer": False,
        "email_notifications": False,
        "recurring_events": False,
        "custom_roles": False,
        "ai_song_import": False,
    },
    "team": {
        "song_transfer": True,
        # Email-уведомления не предлагаются в продукте (только Telegram).
        "email_notifications": False,
        "recurring_events": True,
        "custom_roles": True,
        "ai_song_import": True,
    },
    "pro": {
        "song_transfer": True,
        "email_notifications": False,
        "recurring_events": True,
        "custom_roles": True,
        "ai_song_import": True,
    },
}
