"""Настройки приложения и проверка подключения к Gemini."""
import sqlite3

from fastapi import APIRouter, Depends, HTTPException

from ..config import settings as env
from ..database import get_db
from ..schemas import AppSettings, SettingsResponse
from ..services import gemini_client, settings_store

router = APIRouter(prefix="/api/settings", tags=["settings"])


def _response(app: AppSettings) -> SettingsResponse:
    return SettingsResponse(
        **app.model_dump(),
        api_key_configured=bool(env.gemini_api_key),
        # Даже маску ключа не отдаём в браузер: приложение публичное, ключ живёт только на сервере.
        api_key_hint="",
    )


@router.get("", response_model=SettingsResponse)
def get_settings(conn: sqlite3.Connection = Depends(get_db)):
    return _response(settings_store.load(conn))


@router.put("", response_model=SettingsResponse)
def update_settings(data: AppSettings, conn: sqlite3.Connection = Depends(get_db)):
    return _response(settings_store.save(conn, data))


@router.post("/test")
async def test_connection(conn: sqlite3.Connection = Depends(get_db)):
    """Проверяет ключ (список моделей) и выбранную модель (короткий пробный запрос).

    Модель может присутствовать в списке, но быть закрыта для новых ключей,
    поэтому одного списка недостаточно — делаем настоящий запрос.
    """
    try:
        models = await gemini_client.list_models()
    except gemini_client.GeminiError as exc:
        raise HTTPException(exc.status_code, exc.message)
    current = settings_store.load(conn).model
    probe_error = None
    latency_ms = None
    try:
        resp = await gemini_client.generate_json(
            "Ответь кратко.",
            "Верни JSON с полем ok = \"да\".",
            {"type": "OBJECT", "properties": {"ok": {"type": "STRING"}}, "required": ["ok"]},
            current,
            0,
        )
        latency_ms = resp.latency_ms
    except gemini_client.GeminiError as exc:
        probe_error = exc.message
    return {
        "ok": True,
        "models": models,
        "current_model": current,
        "current_model_works": probe_error is None,
        "probe_error": probe_error,
        "probe_latency_ms": latency_ms,
    }
