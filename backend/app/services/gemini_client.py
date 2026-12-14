"""Клиент Google Gemini API (REST, метод generateContent).

Ключ берётся только из backend/.env и никогда не передаётся во фронтенд.
"""
import asyncio
import time
from dataclasses import dataclass

import httpx

from ..config import settings

API_BASE = "https://generativelanguage.googleapis.com/v1beta"
RETRY_STATUSES = {429, 500, 502, 503, 504}
MAX_ATTEMPTS = 3


class GeminiError(Exception):
    """Ошибка обращения к ИИ с понятным пользователю сообщением."""

    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


@dataclass
class GeminiResponse:
    text: str
    prompt_tokens: int | None
    output_tokens: int | None
    total_tokens: int | None
    latency_ms: int
    finish_reason: str | None


def require_key() -> str:
    if not settings.gemini_api_key:
        raise GeminiError(
            "API-ключ Gemini не настроен. Укажите GEMINI_API_KEY в файле backend/.env и перезапустите сервер.",
            503,
        )
    return settings.gemini_api_key


def _error_from_response(resp: httpx.Response) -> GeminiError:
    try:
        payload = resp.json().get("error", {})
        api_message = payload.get("message", "")
        reason = " ".join(str(d.get("reason", "")) for d in payload.get("details", []) if isinstance(d, dict))
    except ValueError:
        api_message, reason = resp.text[:300], ""

    if resp.status_code in (400, 403) and ("API_KEY_INVALID" in reason or "API key" in api_message):
        return GeminiError("Gemini отклонил API-ключ. Проверьте значение GEMINI_API_KEY в backend/.env.", 401)
    if resp.status_code == 404:
        return GeminiError(
            "Выбранная модель недоступна для этого ключа (возможно, Google её отключил). "
            f"Выберите другую модель в разделе «Настройки». Ответ Gemini: {api_message}",
            400,
        )
    if resp.status_code == 429:
        return GeminiError("Превышен лимит запросов Gemini (квота). Подождите минуту и повторите.", 429)
    if resp.status_code >= 500:
        return GeminiError("Сервис Gemini временно недоступен. Повторите попытку позже.", 503)
    return GeminiError(f"Ошибка Gemini ({resp.status_code}): {api_message}", 502)


async def generate_json(
    system_instruction: str,
    user_prompt: str,
    response_schema: dict,
    model: str,
    temperature: float,
) -> GeminiResponse:
    """Отправляет запрос и возвращает текст ответа (JSON-строку) и метрики."""
    key = require_key()
    url = f"{API_BASE}/models/{model}:generateContent"
    body = {
        "systemInstruction": {"parts": [{"text": system_instruction}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": temperature,
            "maxOutputTokens": 8192,
            "responseMimeType": "application/json",
            "responseSchema": response_schema,
        },
    }
    headers = {"x-goog-api-key": key, "Content-Type": "application/json"}

    started = time.perf_counter()
    resp: httpx.Response | None = None
    async with httpx.AsyncClient(timeout=settings.gemini_timeout) as client:
        for attempt in range(1, MAX_ATTEMPTS + 1):
            try:
                resp = await client.post(url, json=body, headers=headers)
            except httpx.TimeoutException:
                if attempt == MAX_ATTEMPTS:
                    raise GeminiError("Gemini не ответил вовремя. Повторите попытку.", 504)
            except httpx.HTTPError as exc:
                if attempt == MAX_ATTEMPTS:
                    raise GeminiError(f"Не удалось подключиться к Gemini: {exc.__class__.__name__}. Проверьте интернет.", 503)
            else:
                if resp.status_code not in RETRY_STATUSES or attempt == MAX_ATTEMPTS:
                    break
            await asyncio.sleep(1.5 * attempt)  # экспоненциальная пауза перед повтором

    latency_ms = int((time.perf_counter() - started) * 1000)
    assert resp is not None
    if resp.status_code != 200:
        raise _error_from_response(resp)

    data = resp.json()
    feedback = data.get("promptFeedback", {})
    if feedback.get("blockReason"):
        raise GeminiError(f"Запрос заблокирован фильтром безопасности Gemini ({feedback['blockReason']}).", 422)

    candidates = data.get("candidates") or []
    if not candidates:
        raise GeminiError("Gemini вернул пустой ответ.", 502)
    candidate = candidates[0]
    finish = candidate.get("finishReason")
    if finish == "SAFETY":
        raise GeminiError("Ответ остановлен фильтром безопасности Gemini. Измените формулировки.", 422)
    if finish == "MAX_TOKENS":
        raise GeminiError("Ответ модели оказался слишком длинным и был обрезан. Уменьшите объём запроса.", 502)

    text = "".join(p.get("text", "") for p in candidate.get("content", {}).get("parts", []) if not p.get("thought"))
    if not text.strip():
        raise GeminiError("Gemini вернул ответ без текста.", 502)

    usage = data.get("usageMetadata", {})
    return GeminiResponse(
        text=text,
        prompt_tokens=usage.get("promptTokenCount"),
        output_tokens=usage.get("candidatesTokenCount"),
        total_tokens=usage.get("totalTokenCount"),
        latency_ms=latency_ms,
        finish_reason=finish,
    )


async def list_models() -> list[str]:
    """Список моделей Gemini, доступных для ключа (проверка подключения)."""
    key = require_key()
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            resp = await client.get(f"{API_BASE}/models", params={"pageSize": 200}, headers={"x-goog-api-key": key})
    except httpx.HTTPError as exc:
        raise GeminiError(f"Не удалось подключиться к Gemini: {exc.__class__.__name__}.", 503)
    if resp.status_code != 200:
        raise _error_from_response(resp)
    models = []
    for m in resp.json().get("models", []):
        name = m.get("name", "").removeprefix("models/")
        if "generateContent" in m.get("supportedGenerationMethods", []) and name.startswith("gemini"):
            models.append(name)
    return sorted(models)
