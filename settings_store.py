"""Хранение пользовательских настроек в таблице settings (ключ–значение)."""
import sqlite3

from ..config import settings as env
from ..schemas import AppSettings


def defaults() -> dict:
    return {
        "model": env.gemini_model,
        "temperature": 0.7,
        "default_language": "ru",
        "default_tone": "friendly",
        "default_platform": "instagram",
        "description_length": "medium",
        "brand_name": "",
        "brand_voice": "",
        "stop_words": "",
    }


def load(conn: sqlite3.Connection) -> AppSettings:
    data = defaults()
    for row in conn.execute("SELECT key, value FROM settings"):
        if row["key"] in data:
            data[row["key"]] = row["value"]
    return AppSettings(**data)


def save(conn: sqlite3.Connection, values: AppSettings) -> AppSettings:
    conn.executemany(
        "INSERT INTO settings (key, value) VALUES (?, ?) "
        "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        [(k, str(v)) for k, v in values.model_dump(mode="json").items()],
    )
    conn.commit()
    return load(conn)


def api_key_hint() -> str:
    key = env.gemini_api_key
    if not key:
        return ""
    return "•" * 8 + key[-4:]
