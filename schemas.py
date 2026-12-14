"""Pydantic-модели: проверка входных данных и формат ответов API."""
from enum import Enum
from typing import Annotated, Optional

from pydantic import BaseModel, Field, StringConstraints, field_validator


class Language(str, Enum):
    ru = "ru"
    kk = "kk"
    en = "en"


class Tone(str, Enum):
    friendly = "friendly"
    expert = "expert"
    playful = "playful"
    premium = "premium"
    formal = "formal"


class Platform(str, Enum):
    instagram = "instagram"
    telegram = "telegram"
    tiktok = "tiktok"
    marketplace = "marketplace"
    website = "website"


class ContentType(str, Enum):
    title = "title"
    description = "description"
    posts = "posts"
    slogans = "slogans"
    hashtags = "hashtags"


class DescriptionLength(str, Enum):
    short = "short"
    medium = "medium"
    long = "long"


Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=150)]
Features = Annotated[str, StringConstraints(strip_whitespace=True, min_length=10, max_length=2000)]
Audience = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=300)]


# ---------- Товары ----------

class ProductIn(BaseModel):
    name: Name
    category: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] = ""
    features: Features
    audience: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] = ""
    price: Optional[float] = Field(default=None, ge=0, le=1_000_000_000)


class Product(ProductIn):
    id: int
    generations_count: int = 0
    created_at: str
    updated_at: str


# ---------- Генерация ----------

class GenerateRequest(BaseModel):
    product_id: Optional[int] = None
    product_name: Name
    features: Features
    audience: Audience
    extra_notes: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] = ""
    language: Language = Language.ru
    tone: Tone = Tone.friendly
    platform: Platform = Platform.instagram
    content_types: list[ContentType] = Field(min_length=1)
    description_length: DescriptionLength = DescriptionLength.medium
    posts_count: int = Field(default=3, ge=1, le=5)
    slogans_count: int = Field(default=3, ge=1, le=5)
    hashtags_count: int = Field(default=8, ge=3, le=15)

    @field_validator("content_types")
    @classmethod
    def unique_types(cls, value: list[ContentType]) -> list[ContentType]:
        # убираем повторы, сохраняя порядок
        return list(dict.fromkeys(value))


class GeneratedContent(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    posts: Optional[list[str]] = None
    slogans: Optional[list[str]] = None
    hashtags: Optional[list[str]] = None

    @field_validator("hashtags")
    @classmethod
    def clean_hashtags(cls, value: Optional[list[str]]) -> Optional[list[str]]:
        if value is None:
            return None
        cleaned = []
        for tag in value:
            tag = str(tag).strip().lstrip("#").replace(" ", "")
            if tag and tag not in cleaned:
                cleaned.append(tag)
        return cleaned


class QualityCheck(BaseModel):
    code: str
    label: str
    passed: bool
    details: str = ""


class Generation(BaseModel):
    id: int
    product_id: Optional[int]
    product_name: str
    features: str
    audience: str
    extra_notes: str
    language: Language
    tone: Tone
    platform: Platform
    content_types: list[ContentType]
    model: str
    temperature: float
    prompt: str
    status: str
    error_message: Optional[str]
    result: Optional[GeneratedContent]
    original: Optional[GeneratedContent]
    is_edited: bool
    quality: list[QualityCheck]
    quality_score: Optional[int]
    latency_ms: Optional[int]
    prompt_tokens: Optional[int]
    output_tokens: Optional[int]
    total_tokens: Optional[int]
    rating: Optional[int]
    created_at: str
    updated_at: str


class GenerationUpdate(BaseModel):
    result: Optional[GeneratedContent] = None
    rating: Optional[int] = Field(default=None, ge=1, le=5)
    reset_to_original: bool = False


class GenerationList(BaseModel):
    items: list[Generation]
    total: int


# ---------- Настройки ----------

class AppSettings(BaseModel):
    model: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=80)]
    temperature: float = Field(ge=0, le=2)
    default_language: Language
    default_tone: Tone
    default_platform: Platform
    description_length: DescriptionLength
    brand_name: Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)] = ""
    brand_voice: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)] = ""
    stop_words: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] = ""


class SettingsResponse(AppSettings):
    api_key_configured: bool
    api_key_hint: str
