"""Экспорт результатов генерации в файлы TXT, Markdown, JSON и CSV."""
import csv
import io
import json

from ..schemas import Generation

LABELS = {
    "title": "SEO-заголовок",
    "description": "Описание товара",
    "posts": "Рекламные посты",
    "slogans": "Слоганы",
    "hashtags": "Хэштеги",
}


def _blocks(g: Generation) -> list[tuple[str, str | list[str]]]:
    if not g.result:
        return []
    data = g.result.model_dump(exclude_none=True)
    return [(key, data[key]) for key in LABELS if key in data]


def to_txt(g: Generation) -> str:
    lines = [f"ContentAI — генерация №{g.id}", f"Товар: {g.product_name}", f"Дата: {g.created_at}", ""]
    for key, value in _blocks(g):
        lines.append(LABELS[key].upper())
        if key == "hashtags":
            lines.append(" ".join(f"#{t}" for t in value))
        elif isinstance(value, list):
            lines += [f"{i}. {v}" for i, v in enumerate(value, 1)]
        else:
            lines.append(value)
        lines.append("")
    return "\n".join(lines)


def to_markdown(g: Generation) -> str:
    lines = [f"# {g.product_name}", "", f"_Генерация №{g.id}, {g.created_at}, площадка: {g.platform.value}_", ""]
    for key, value in _blocks(g):
        lines.append(f"## {LABELS[key]}")
        lines.append("")
        if key == "hashtags":
            lines.append(" ".join(f"#{t}" for t in value))
        elif isinstance(value, list):
            lines += [f"{i}. {v}" for i, v in enumerate(value, 1)]
        else:
            lines.append(value)
        lines.append("")
    return "\n".join(lines)


def to_json(g: Generation) -> str:
    payload = {
        "id": g.id,
        "product": g.product_name,
        "language": g.language.value,
        "tone": g.tone.value,
        "platform": g.platform.value,
        "created_at": g.created_at,
        "content": g.result.model_dump(exclude_none=True) if g.result else None,
        "quality_score": g.quality_score,
    }
    return json.dumps(payload, ensure_ascii=False, indent=2)


def history_csv(items: list[Generation]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf, delimiter=";")
    writer.writerow([
        "id", "дата", "товар", "язык", "тон", "площадка", "статус", "модель",
        "качество_%", "задержка_мс", "токены", "оценка", "отредактировано", "заголовок", "ошибка",
    ])
    for g in items:
        writer.writerow([
            g.id, g.created_at, g.product_name, g.language.value, g.tone.value, g.platform.value,
            g.status, g.model, g.quality_score if g.quality_score is not None else "",
            g.latency_ms or "", g.total_tokens or "", g.rating or "", "да" if g.is_edited else "нет",
            (g.result.title if g.result and g.result.title else ""), g.error_message or "",
        ])
    return "﻿" + buf.getvalue()  # BOM, чтобы Excel правильно открыл кириллицу
