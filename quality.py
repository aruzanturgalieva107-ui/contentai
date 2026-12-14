"""Автоматическая проверка качества ответа модели (post-validation).

Языковые модели могут нарушать ограничения и «галлюцинировать».
Поэтому каждый результат проходит набор детерминированных проверок.
Итоговая оценка — доля пройденных проверок (0–100). Это не оценка
«красоты» текста, а контроль соблюдения требований.
"""
import re

from ..schemas import AppSettings, ContentType, GeneratedContent, GenerateRequest, QualityCheck
from .prompt_builder import DESCRIPTION_WORDS, TITLE_MAX_CHARS

NUMBER_RE = re.compile(r"\d+(?:[.,]\d+)?")
WORD_RE = re.compile(r"[\w’'-]+", re.UNICODE)
KAZAKH_LETTERS = set("әғқңөұүһіӘҒҚҢӨҰҮҺІ")


def _numbers(text: str) -> set[str]:
    result = set()
    for raw in NUMBER_RE.findall(text):
        value = raw.replace(",", ".")
        if "." in value:
            value = value.rstrip("0").rstrip(".")
        result.add(value.lstrip("0") or "0")
    return result


def _input_numbers(req: GenerateRequest) -> set[str]:
    source = " ".join([req.product_name, req.features, req.audience, req.extra_notes])
    nums = _numbers(source)
    nums.add("1")  # «1» часто встречается в нумерации и не несёт фактического утверждения
    return nums


def _all_text(content: GeneratedContent) -> str:
    parts: list[str] = []
    if content.title:
        parts.append(content.title)
    if content.description:
        parts.append(content.description)
    for group in (content.posts, content.slogans, content.hashtags):
        if group:
            parts.extend(group)
    return "\n".join(parts)


def _letters_share(text: str, predicate) -> float:
    letters = [c for c in text if c.isalpha()]
    if not letters:
        return 0.0
    return sum(1 for c in letters if predicate(c)) / len(letters)


def _is_cyrillic(ch: str) -> bool:
    return "Ѐ" <= ch <= "ӿ"


def _is_latin(ch: str) -> bool:
    return ch.isascii()


def run_checks(req: GenerateRequest, content: GeneratedContent, app: AppSettings) -> list[QualityCheck]:
    checks: list[QualityCheck] = []
    types = set(req.content_types)

    # 1. Все запрошенные блоки присутствуют и не пустые
    missing = []
    for t in types:
        value = getattr(content, t.value)
        if not value or (isinstance(value, str) and not value.strip()):
            missing.append(t.value)
    checks.append(QualityCheck(
        code="completeness",
        label="Все запрошенные блоки заполнены",
        passed=not missing,
        details="Отсутствуют: " + ", ".join(missing) if missing else "",
    ))

    if ContentType.title in types and content.title:
        length = len(content.title)
        checks.append(QualityCheck(
            code="title_length",
            label=f"Заголовок не длиннее {TITLE_MAX_CHARS} символов",
            passed=length <= TITLE_MAX_CHARS,
            details=f"{length} символов",
        ))

    if ContentType.description in types and content.description:
        lo, hi = DESCRIPTION_WORDS[req.description_length.value]
        words = len(WORD_RE.findall(content.description))
        # допуск 15% — модели плохо считают слова точно
        ok = lo * 0.85 <= words <= hi * 1.15
        checks.append(QualityCheck(
            code="description_length",
            label=f"Объём описания {lo}–{hi} слов (допуск 15%)",
            passed=ok,
            details=f"{words} слов",
        ))

    if ContentType.posts in types and content.posts is not None:
        n = len(content.posts)
        checks.append(QualityCheck(
            code="posts_count", label=f"Постов ровно {req.posts_count}",
            passed=n == req.posts_count, details=f"получено {n}",
        ))
        if req.platform.value == "tiktok":
            too_long = [i + 1 for i, p in enumerate(content.posts) if len(p) > 150]
            checks.append(QualityCheck(
                code="tiktok_length", label="Посты TikTok до 150 символов",
                passed=not too_long,
                details=("Длиннее нормы: пост " + ", ".join(map(str, too_long))) if too_long else "",
            ))

    if ContentType.slogans in types and content.slogans is not None:
        n = len(content.slogans)
        checks.append(QualityCheck(
            code="slogans_count", label=f"Слоганов ровно {req.slogans_count}",
            passed=n == req.slogans_count, details=f"получено {n}",
        ))

    if ContentType.hashtags in types and content.hashtags is not None:
        n = len(content.hashtags)
        checks.append(QualityCheck(
            code="hashtags_count", label=f"Хэштегов ровно {req.hashtags_count}",
            passed=n == req.hashtags_count, details=f"получено {n}",
        ))

    if req.platform.value in ("marketplace", "website") or req.tone.value == "formal":
        emoji = re.findall(r"[\U0001F300-\U0001FAFF☀-➿]", _all_text(content))
        checks.append(QualityCheck(
            code="no_emoji", label="Нет эмодзи (требование площадки/тона)",
            passed=not emoji, details=f"найдено {len(emoji)}" if emoji else "",
        ))

    # Язык ответа
    body = " ".join(filter(None, [content.title, content.description, *(content.posts or [])]))
    if body:
        if req.language.value == "en":
            share = _letters_share(body, _is_latin)
            checks.append(QualityCheck(
                code="language", label="Текст на английском языке",
                passed=share >= 0.8, details=f"латиница: {share:.0%}",
            ))
        else:
            share = _letters_share(body, _is_cyrillic)
            ok = share >= 0.7
            details = f"кириллица: {share:.0%}"
            if req.language.value == "kk":
                kz = sum(1 for c in body if c in KAZAKH_LETTERS)
                ok = ok and kz > 0
                details += f", казахских букв: {kz}"
            checks.append(QualityCheck(
                code="language",
                label="Текст на казахском языке" if req.language.value == "kk" else "Текст на русском языке",
                passed=ok, details=details,
            ))

    # Контроль «галлюцинаций»: числа в ответе должны встречаться во входных данных
    output_numbers = _numbers(_all_text(content))
    allowed = _input_numbers(req)
    invented = sorted(output_numbers - allowed, key=lambda s: (len(s), s))
    checks.append(QualityCheck(
        code="grounded_numbers",
        label="Нет чисел, отсутствующих во входных данных",
        passed=not invented,
        details=("Проверьте: " + ", ".join(invented)) if invented else "",
    ))

    # Стоп-слова из настроек
    stop = [w.strip().lower() for w in re.split(r"[,;\n]", app.stop_words) if w.strip()]
    if stop:
        lowered = _all_text(content).lower()
        found = [w for w in stop if w in lowered]
        checks.append(QualityCheck(
            code="stop_words", label="Нет запрещённых слов",
            passed=not found, details=("Найдено: " + ", ".join(found)) if found else "",
        ))

    return checks


def score(checks: list[QualityCheck]) -> int:
    if not checks:
        return 0
    return round(100 * sum(c.passed for c in checks) / len(checks))
