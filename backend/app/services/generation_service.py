"""Сценарий генерации: запрос → ИИ → разбор → проверка качества → сохранение."""
import json
import sqlite3

from pydantic import ValidationError

from ..database import now_iso
from ..schemas import AppSettings, GeneratedContent, GenerateRequest, Generation, QualityCheck
from . import gemini_client, prompt_builder, quality


def parse_model_output(text: str) -> GeneratedContent:
    """Разбирает JSON из ответа модели. Убирает ```-обёртку, если модель её добавила."""
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`")
        cleaned = cleaned.removeprefix("json").strip()
    data = json.loads(cleaned)
    if not isinstance(data, dict):
        raise ValueError("ответ не является JSON-объектом")
    return GeneratedContent.model_validate(data)


def row_to_generation(row: sqlite3.Row) -> Generation:
    original = GeneratedContent.model_validate_json(row["result_json"]) if row["result_json"] else None
    edited = GeneratedContent.model_validate_json(row["edited_json"]) if row["edited_json"] else None
    checks = [QualityCheck(**c) for c in json.loads(row["quality_json"])] if row["quality_json"] else []
    return Generation(
        id=row["id"],
        product_id=row["product_id"],
        product_name=row["product_name"],
        features=row["features"],
        audience=row["audience"],
        extra_notes=row["extra_notes"],
        language=row["language"],
        tone=row["tone"],
        platform=row["platform"],
        content_types=json.loads(row["content_types"]),
        model=row["model"],
        temperature=row["temperature"],
        prompt=row["prompt"],
        status=row["status"],
        error_message=row["error_message"],
        result=edited or original,
        original=original,
        is_edited=edited is not None,
        quality=checks,
        quality_score=row["quality_score"],
        latency_ms=row["latency_ms"],
        prompt_tokens=row["prompt_tokens"],
        output_tokens=row["output_tokens"],
        total_tokens=row["total_tokens"],
        rating=row["rating"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def get_generation(conn: sqlite3.Connection, generation_id: int) -> Generation | None:
    row = conn.execute("SELECT * FROM generations WHERE id = ?", (generation_id,)).fetchone()
    return row_to_generation(row) if row else None


async def run_generation(
    conn: sqlite3.Connection, req: GenerateRequest, app: AppSettings
) -> tuple[Generation, gemini_client.GeminiError | None]:
    """Выполняет генерацию. Неудачные попытки тоже сохраняются — это нужно для аналитики ошибок."""
    gemini_client.require_key()  # без ключа запрос не выполняем и в историю не пишем
    system = prompt_builder.build_system_instruction(app)
    user = prompt_builder.build_user_prompt(req)
    schema = prompt_builder.build_response_schema(req)

    status, error_message = "success", None
    result_json = quality_json = None
    q_score = latency = p_tokens = o_tokens = t_tokens = None
    error: gemini_client.GeminiError | None = None

    try:
        response = await gemini_client.generate_json(system, user, schema, app.model, app.temperature)
        latency = response.latency_ms
        p_tokens, o_tokens, t_tokens = response.prompt_tokens, response.output_tokens, response.total_tokens
        try:
            content = parse_model_output(response.text)
        except (ValueError, ValidationError) as exc:
            raise gemini_client.GeminiError(f"Модель вернула ответ в неверном формате: {exc}", 502)
        checks = quality.run_checks(req, content, app)
        result_json = content.model_dump_json(exclude_none=True)
        quality_json = json.dumps([c.model_dump() for c in checks], ensure_ascii=False)
        q_score = quality.score(checks)
    except gemini_client.GeminiError as exc:
        status, error_message, error = "error", exc.message, exc

    product_id = req.product_id
    if product_id is not None and not conn.execute("SELECT 1 FROM products WHERE id = ?", (product_id,)).fetchone():
        product_id = None

    ts = now_iso()
    cur = conn.execute(
        """INSERT INTO generations (
            product_id, product_name, features, audience, extra_notes, language, tone, platform,
            content_types, model, temperature, prompt, status, error_message, result_json,
            quality_json, quality_score, latency_ms, prompt_tokens, output_tokens, total_tokens,
            created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            product_id, req.product_name, req.features, req.audience, req.extra_notes,
            req.language.value, req.tone.value, req.platform.value,
            json.dumps([t.value for t in req.content_types]), app.model, app.temperature,
            prompt_builder.full_prompt_text(system, user), status, error_message, result_json,
            quality_json, q_score, latency, p_tokens, o_tokens, t_tokens, ts, ts,
        ),
    )
    conn.commit()
    generation = get_generation(conn, cur.lastrowid)
    assert generation is not None
    return generation, error
