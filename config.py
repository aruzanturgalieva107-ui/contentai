"""Конфигурация приложения. Все секреты читаются из файла backend/.env."""
import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_DIR = BACKEND_DIR.parent

load_dotenv(BACKEND_DIR / ".env")


def _resolve(path_value: str) -> Path:
    path = Path(path_value)
    return path if path.is_absolute() else BACKEND_DIR / path


@dataclass
class Settings:
    gemini_api_key: str = field(default_factory=lambda: os.getenv("GEMINI_API_KEY", "").strip())
    gemini_model: str = field(default_factory=lambda: os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip())
    gemini_timeout: float = field(default_factory=lambda: float(os.getenv("GEMINI_TIMEOUT", "90")))
    database_path: Path = field(default_factory=lambda: _resolve(os.getenv("DATABASE_PATH", "data/contentai.db")))
    seed_demo_products: bool = field(
        default_factory=lambda: os.getenv("SEED_DEMO_PRODUCTS", "true").strip().lower() in {"1", "true", "yes"}
    )
    cors_origins: list[str] = field(
        default_factory=lambda: [
            o.strip()
            for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
            if o.strip()
        ]
    )
    frontend_dist: Path = PROJECT_DIR / "frontend" / "dist"


settings = Settings()
