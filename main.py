"""Точка входа FastAPI. Запуск: uvicorn app.main:app --reload (из папки backend)."""
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from .config import settings
from .database import init_db
from .routers import analytics, generations, products
from .routers import settings as settings_router

FIELD_NAMES = {
    "product_name": "Название товара",
    "name": "Название",
    "features": "Характеристики",
    "audience": "Целевая аудитория",
    "content_types": "Типы контента",
    "price": "Цена",
    "temperature": "Температура",
    "model": "Модель",
}


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(title="ContentAI API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def validation_handler(_, exc: RequestValidationError):
    """Ошибки проверки входных данных в понятном виде на русском языке."""
    messages = []
    for err in exc.errors():
        field = str(err["loc"][-1]) if err.get("loc") else ""
        label = FIELD_NAMES.get(field, field)
        ctx = err.get("ctx", {})
        kind = err.get("type", "")
        if kind == "string_too_short":
            text = f"минимум {ctx.get('min_length')} символов"
        elif kind == "string_too_long":
            text = f"максимум {ctx.get('max_length')} символов"
        elif kind == "too_short":
            text = "выберите хотя бы один вариант"
        elif kind == "missing":
            text = "обязательное поле"
        elif kind == "enum":
            text = "недопустимое значение"
        else:
            text = err.get("msg", "неверное значение")
        messages.append(f"{label}: {text}" if label else text)
    return JSONResponse(status_code=422, content={"detail": "; ".join(messages)})


app.include_router(products.router)
app.include_router(generations.router)
app.include_router(analytics.router)
app.include_router(settings_router.router)


@app.get("/api/health", tags=["system"])
def health():
    return {"status": "ok", "api_key_configured": bool(settings.gemini_api_key)}


# Если фронтенд собран (npm run build), отдаём его этим же сервером.
if settings.frontend_dist.exists():
    dist = settings.frontend_dist.resolve()

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str):
        if full_path.startswith("api/"):
            return JSONResponse(status_code=404, content={"detail": "Not Found"})
        candidate = (dist / full_path).resolve()
        if full_path and candidate.is_file() and dist in candidate.parents:
            return FileResponse(candidate)
        return FileResponse(dist / "index.html")
