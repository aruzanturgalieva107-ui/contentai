"""Модульные тесты проверок качества и построения промпта."""
from app.schemas import AppSettings, GeneratedContent, GenerateRequest
from app.services import prompt_builder, quality
from app.services.generation_service import parse_model_output

APP = AppSettings(
    model="gemini-3.5-flash-lite", temperature=0.7, default_language="ru", default_tone="friendly",
    default_platform="instagram", description_length="medium",
)


def make_req(**kw) -> GenerateRequest:
    data = dict(
        product_name="Термокружка 450 мл",
        features="Сталь 304, держит тепло 8 часов, 4 цвета",
        audience="Студенты 20–35 лет",
        content_types=["title", "description", "posts", "hashtags"],
    )
    data.update(kw)
    return GenerateRequest(**data)


def by_code(checks):
    return {c.code: c for c in checks}


def test_grounded_numbers_detects_invented_facts():
    content = GeneratedContent(title="Термокружка 450 мл: тепло 12 часов")
    checks = by_code(quality.run_checks(make_req(content_types=["title"]), content, APP))
    assert not checks["grounded_numbers"].passed
    assert "12" in checks["grounded_numbers"].details


def test_grounded_numbers_accepts_input_numbers():
    content = GeneratedContent(title="Термокружка 450 мл: тепло 8 часов")
    checks = by_code(quality.run_checks(make_req(content_types=["title"]), content, APP))
    assert checks["grounded_numbers"].passed


def test_title_length_limit():
    content = GeneratedContent(title="А" * 80)
    checks = by_code(quality.run_checks(make_req(content_types=["title"]), content, APP))
    assert not checks["title_length"].passed


def test_counts_and_completeness():
    req = make_req(posts_count=3, hashtags_count=5)
    content = GeneratedContent(title="Кружка", description=None, posts=["а", "б"], hashtags=["a", "b", "c", "d", "e"])
    checks = by_code(quality.run_checks(req, content, APP))
    assert not checks["completeness"].passed
    assert not checks["posts_count"].passed
    assert checks["hashtags_count"].passed


def test_language_checks():
    en = by_code(quality.run_checks(make_req(language="en", content_types=["title"]), GeneratedContent(title="Thermal mug"), APP))
    assert en["language"].passed
    kk_bad = by_code(quality.run_checks(make_req(language="kk", content_types=["title"]), GeneratedContent(title="Термокружка для вас"), APP))
    assert not kk_bad["language"].passed
    kk_ok = by_code(quality.run_checks(make_req(language="kk", content_types=["title"]), GeneratedContent(title="Жылуды сақтайтын термокружка"), APP))
    assert kk_ok["language"].passed


def test_marketplace_no_emoji():
    req = make_req(platform="marketplace", content_types=["title"])
    checks = by_code(quality.run_checks(req, GeneratedContent(title="Кружка ☕"), APP))
    assert not checks["no_emoji"].passed


def test_stop_words():
    app = APP.model_copy(update={"stop_words": "лучший, уникальный"})
    checks = by_code(quality.run_checks(make_req(content_types=["title"]), GeneratedContent(title="Лучший выбор"), app))
    assert not checks["stop_words"].passed


def test_score():
    req = make_req(content_types=["title"])
    checks = quality.run_checks(req, GeneratedContent(title="Термокружка 450 мл"), APP)
    assert quality.score(checks) == 100


def test_parse_model_output_handles_code_fence():
    content = parse_model_output('```json\n{"title": "Кружка", "hashtags": ["#a b", "#a b"]}\n```')
    assert content.title == "Кружка"
    assert content.hashtags == ["ab"]


def test_prompt_contains_rules_and_params():
    req = make_req(language="kk", tone="premium", platform="telegram", extra_notes="Скидка 10%")
    text = prompt_builder.build_user_prompt(req)
    assert "казахский" in text and "Telegram" in text and "Скидка 10%" in text
    system = prompt_builder.build_system_instruction(APP)
    assert "Не придумывай" in system
