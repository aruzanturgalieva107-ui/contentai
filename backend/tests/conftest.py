"""Общие фикстуры. Каждый тест получает свою чистую базу SQLite во временной папке.

Внимание: в автотестах ответ Gemini подменяется (mock), чтобы проверять логику
приложения без интернета и без расхода квоты. Само приложение всегда
обращается к настоящему Gemini API. Живую проверку модели выполняет
скрипт scripts/live_eval.py.
"""
import json
import os
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
os.environ["SEED_DEMO_PRODUCTS"] = "false"

from fastapi.testclient import TestClient  # noqa: E402

from app.config import settings  # noqa: E402
from app.services import gemini_client  # noqa: E402


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "database_path", tmp_path / "test.db")
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(settings, "seed_demo_products", False)
    from app.main import app

    with TestClient(app) as c:
        yield c


GOOD_CONTENT = {
    "title": "Термокружка «Горный ветер» 450 мл — тепло 8 часов",
    "description": " ".join(["Слово"] * 70),
    "posts": ["Пост первый", "Пост второй", "Пост третий"],
    "slogans": ["Тепло с собой", "Кофе не остынет", "Горячо весь день"],
    "hashtags": ["#термокружка", "кофе", "офис", "студенты", "подарок", "утро", "горныйветер", "чай"],
}


@pytest.fixture
def fake_gemini(monkeypatch):
    """Подменяет вызов Gemini. Возвращает объект, в котором можно задать ответ или ошибку."""

    class Fake:
        content: dict | str = GOOD_CONTENT
        error: gemini_client.GeminiError | None = None
        calls: list[dict] = []

    fake = Fake()
    fake.calls = []

    async def _generate(system, user, schema, model, temperature):
        fake.calls.append({"system": system, "user": user, "schema": schema, "model": model, "temperature": temperature})
        if fake.error:
            raise fake.error
        text = fake.content if isinstance(fake.content, str) else json.dumps(fake.content, ensure_ascii=False)
        return gemini_client.GeminiResponse(text, 120, 300, 420, 850, "STOP")

    monkeypatch.setattr(gemini_client, "generate_json", _generate)
    return fake


def generation_payload(**overrides) -> dict:
    payload = {
        "product_name": "Термокружка «Горный ветер» 450 мл",
        "features": "Сталь 304, держит тепло 8 часов, герметичная крышка, 4 цвета, гарантия 1 год",
        "audience": "Студенты и офисные сотрудники, 20–35 лет",
        "language": "ru",
        "tone": "friendly",
        "platform": "instagram",
        "content_types": ["title", "description", "posts", "slogans", "hashtags"],
    }
    payload.update(overrides)
    return payload
