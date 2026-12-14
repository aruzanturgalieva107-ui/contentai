"""Построение запроса к языковой модели (prompt engineering).

Запрос состоит из трёх частей:
1. Системная инструкция — роль модели и общие правила (grounding, язык, запреты).
2. Пользовательский запрос — данные о товаре и параметры генерации.
3. JSON-схема ответа — модель обязана вернуть объект строго этой структуры
   (structured output), поэтому ответ можно надёжно разобрать программно.
"""
from ..schemas import AppSettings, ContentType, GenerateRequest

LANGUAGE_NAMES = {
    "ru": "русский",
    "kk": "казахский (қазақ тілі, кириллица с буквами ә, ғ, қ, ң, ө, ұ, ү, һ, і)",
    "en": "английский",
}

TONE_GUIDE = {
    "friendly": "дружелюбный и тёплый: простые слова, обращение на «ты» допустимо, лёгкая разговорная интонация",
    "expert": "экспертный: уверенно, по делу, с акцентом на характеристики и пользу, без лишних эмоций",
    "playful": "дерзкий и шутливый: игра слов, неожиданные сравнения, короткие фразы, но без грубости",
    "premium": "премиальный: сдержанно, элегантно, акцент на качестве и статусе, без восклицательных знаков",
    "formal": "официальный: нейтральная деловая лексика, обращение на «вы», без сленга и эмодзи",
}

PLATFORM_GUIDE = {
    "instagram": "Instagram: первая строка должна цеплять, абзацы короткие, допустимо 1–3 уместных эмодзи, в конце призыв к действию.",
    "telegram": "Telegram-канал: пост можно сделать чуть длиннее, структура с короткими абзацами или списком, эмодзи умеренно, без хэштегов внутри текста.",
    "tiktok": "TikTok: очень короткий текст-подпись к видео, первая фраза — крючок, максимум 150 символов на пост.",
    "marketplace": "Маркетплейс (Kaspi, Ozon, Wildberries): без эмодзи и сленга, фактический стиль, ключевые слова для поиска в начале, перечисление преимуществ.",
    "website": "Сайт интернет-магазина: SEO-ориентированный текст, ключевые слова естественно в тексте, без эмодзи.",
}

DESCRIPTION_WORDS = {
    "short": (40, 60),
    "medium": (60, 90),
    "long": (100, 150),
}

TITLE_MAX_CHARS = 70


def build_system_instruction(app: AppSettings) -> str:
    rules = [
        "Ты — опытный маркетолог-копирайтер интернет-магазина.",
        "Твоя задача — писать продающие тексты о товаре строго на основе переданных данных.",
        "Правила:",
        "1. Используй только факты из блока «Данные о товаре». Не придумывай характеристики, цифры, сроки, награды, отзывы, скидки и сравнения с конкурентами.",
        "2. Если для какого-то утверждения нет данных — не используй это утверждение.",
        "3. Пиши грамотно, без канцелярита и штампов вроде «уникальный», «лучший на рынке», «инновационный».",
        "4. Соблюдай заданный язык, тон, площадку и ограничения по длине.",
        "5. Возвращай только JSON по заданной схеме, без пояснений и markdown.",
    ]
    if app.brand_name:
        rules.append(f"Магазин/бренд: {app.brand_name}.")
    if app.brand_voice:
        rules.append(f"Голос бренда (учитывай в стиле): {app.brand_voice}")
    if app.stop_words:
        rules.append(f"Запрещённые слова и выражения (не используй их): {app.stop_words}")
    return "\n".join(rules)


def build_user_prompt(req: GenerateRequest) -> str:
    types = set(req.content_types)
    lines = [
        "Данные о товаре:",
        f"- Название: {req.product_name}",
        f"- Характеристики и преимущества: {req.features}",
        f"- Целевая аудитория: {req.audience}",
    ]
    if req.extra_notes:
        lines.append(f"- Дополнительно (акции, особенности): {req.extra_notes}")

    lines += [
        "",
        "Параметры:",
        f"- Язык всех текстов: {LANGUAGE_NAMES[req.language.value]}",
        f"- Тон: {TONE_GUIDE[req.tone.value]}",
        f"- Площадка: {PLATFORM_GUIDE[req.platform.value]}",
        "",
        "Что нужно написать:",
    ]
    if ContentType.title in types:
        lines.append(f"- title: SEO-заголовок товара, не длиннее {TITLE_MAX_CHARS} символов, с названием товара и главной выгодой.")
    if ContentType.description in types:
        lo, hi = DESCRIPTION_WORDS[req.description_length.value]
        lines.append(f"- description: описание товара объёмом {lo}–{hi} слов, с выгодами для указанной аудитории.")
    if ContentType.posts in types:
        lines.append(f"- posts: ровно {req.posts_count} разных рекламных поста под площадку, каждый с разным углом подачи.")
    if ContentType.slogans in types:
        lines.append(f"- slogans: ровно {req.slogans_count} коротких слогана (до 8 слов каждый).")
    if ContentType.hashtags in types:
        lines.append(f"- hashtags: ровно {req.hashtags_count} хэштегов без символа #, без пробелов, релевантных товару и аудитории.")
    return "\n".join(lines)


def build_response_schema(req: GenerateRequest) -> dict:
    """JSON-схема в формате Gemini (подмножество OpenAPI 3.0)."""
    string_list = {"type": "ARRAY", "items": {"type": "STRING"}}
    available = {
        ContentType.title: {"type": "STRING"},
        ContentType.description: {"type": "STRING"},
        ContentType.posts: string_list,
        ContentType.slogans: string_list,
        ContentType.hashtags: string_list,
    }
    keys = [t for t in ContentType if t in req.content_types]
    return {
        "type": "OBJECT",
        "properties": {t.value: available[t] for t in keys},
        "required": [t.value for t in keys],
        "propertyOrdering": [t.value for t in keys],
    }


def full_prompt_text(system: str, user: str) -> str:
    """Текст, который сохраняется в истории для прозрачности."""
    return f"[SYSTEM]\n{system}\n\n[USER]\n{user}"
