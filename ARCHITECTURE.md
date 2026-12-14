# Архитектура ContentAI

## Общая схема

Приложение построено по классической трёхзвенной схеме: клиент (браузер) — сервер приложения — внешние сервисы и хранилище.

```mermaid
flowchart LR
    U[Пользователь] --> FE

    subgraph FE[Frontend · React + TypeScript]
        P1[Главная] --- P2[Студия генерации] --- P3[Каталог]
        P4[История] --- P5[Аналитика] --- P6[Настройки]
    end

    FE -- "REST API, JSON (/api/...)" --> BE

    subgraph BE[Backend · FastAPI]
        R[Роутеры<br/>products · generations<br/>analytics · settings]
        V[Pydantic<br/>проверка входных данных]
        S[generation_service<br/>сценарий генерации]
        PB[prompt_builder<br/>промпт + JSON-схема]
        GC[gemini_client<br/>HTTP, повторы, ошибки]
        Q[quality<br/>автопроверки]
        R --> V --> S
        S --> PB
        S --> GC
        S --> Q
    end

    GC -- "HTTPS + API-ключ из .env" --> G[(Google Gemini API)]
    BE -- "SQL (sqlite3)" --> DB[(SQLite<br/>contentai.db)]
```

Если Mermaid не отображается, та же схема в текстовом виде:

```
┌──────────────────────────────┐        ┌───────────────────────────────────────────┐
│ Браузер: React + TypeScript  │  JSON  │ FastAPI (Python)                          │
│ Tailwind CSS, Recharts       │ ─────► │ routers → schemas (валидация)             │
│                              │ ◄───── │        → generation_service               │
│ Главная · Студия · Каталог   │  /api  │            ├─ prompt_builder               │
│ История · Аналитика · Настр. │        │            ├─ gemini_client ──HTTPS──► Gemini API
└──────────────────────────────┘        │            └─ quality (проверки)           │
                                        │ sqlite3 ──────────────────────► SQLite     │
                                        └───────────────────────────────────────────┘
```

## Поток данных при генерации

```mermaid
sequenceDiagram
    participant U as Пользователь
    participant F as Frontend
    participant B as Backend (FastAPI)
    participant G as Gemini API
    participant D as SQLite

    U->>F: Заполняет форму, нажимает «Сгенерировать»
    F->>F: Проверка полей в форме
    F->>B: POST /api/generations (JSON)
    B->>B: Pydantic: длина, допустимые значения
    B->>D: Чтение настроек (модель, температура, голос бренда)
    B->>B: Сборка системной инструкции, запроса и JSON-схемы
    B->>G: generateContent (ключ в заголовке x-goog-api-key)
    G-->>B: JSON-ответ + usageMetadata (токены)
    B->>B: Разбор JSON, нормализация хэштегов
    B->>B: Автоматические проверки качества → оценка 0–100
    B->>D: INSERT в generations (результат, метрики, промпт)
    B-->>F: Запись генерации
    F-->>U: Блоки текста, проверки, метрики
```

При ошибке Gemini (квота, таймаут, неверный формат ответа) запись всё равно сохраняется со статусом `error` — это нужно для раздела «Аналитика» (доля успешных запросов, частые ошибки). Исключение — отсутствие API-ключа: это ошибка настройки, запрос к модели не выполняется и в историю не пишется.

## Слои backend

| Слой | Файлы | Ответственность |
|---|---|---|
| Точка входа | `main.py` | Создание приложения, CORS, перевод ошибок валидации на русский, раздача собранного фронтенда |
| Конфигурация | `config.py` | Чтение `.env`: ключ, модель, путь к БД |
| Данные | `database.py` | Схема таблиц, подключение, начальные товары |
| Модели | `schemas.py` | Pydantic-модели: ограничения полей и формат ответов |
| API | `routers/*.py` | HTTP-эндпоинты, SQL-запросы, коды ответов |
| Логика ИИ | `services/*.py` | Промпт, вызов модели, проверка качества, экспорт |

## REST API

| Метод | Путь | Назначение |
|---|---|---|
| GET | `/api/health` | Состояние сервера, задан ли ключ |
| GET / POST | `/api/products` | Список (поиск, категория) / создание товара |
| GET / PUT / DELETE | `/api/products/{id}` | Товар: чтение / изменение / удаление |
| POST | `/api/products/import` | Импорт CSV |
| POST | `/api/generations` | **Генерация контента через Gemini** |
| GET | `/api/generations` | История с фильтрами и пагинацией |
| GET / PATCH / DELETE | `/api/generations/{id}` | Запись: чтение / правка текста и оценка / удаление |
| GET | `/api/generations/{id}/export?format=txt\|md\|json` | Скачивание результата |
| GET | `/api/generations/export.csv` | Экспорт истории в CSV |
| GET | `/api/analytics/summary?days=30` | Аналитика за период (0 — всё время) |
| GET / PUT | `/api/settings` | Настройки |
| POST | `/api/settings/test` | Проверка ключа: список доступных моделей |

Интерактивная документация: http://127.0.0.1:8000/docs (Swagger UI генерируется FastAPI автоматически).

## Frontend

- `pages/` — шесть разделов и страница одной генерации.
- `components/ResultView.tsx` — просмотр, редактирование, копирование, скачивание, оценка, проверки качества.
- `components/charts.tsx` — графики Recharts с единой палитрой.
- `api.ts` — типизированный клиент REST API; понятные сообщения об ошибках.
- `types.ts` — типы, совпадающие с Pydantic-моделями backend.

В режиме разработки Vite проксирует `/api` на порт 8000. В обычном режиме `npm run build` создаёт `frontend/dist`, который отдаёт сам FastAPI, — достаточно одного процесса.

## Почему выбраны эти решения

- **Ключ на сервере, а не в браузере.** В прототипе `index.html` ключ вводился в браузере — это небезопасно. Теперь браузер вообще не знает ключа.
- **FastAPI.** Асинхронность (ожидание ответа модели не блокирует сервер), автоматическая валидация через Pydantic и документация Swagger.
- **SQLite.** Не требует установки сервера БД, файл базы создаётся автоматически; для одного магазина объёма достаточно.
- **Gemini Flash.** Есть бесплатная квота, поддержка русского и казахского языков, режим structured output (ответ по JSON-схеме).
- **Recharts.** Декларативные графики для React без ручной работы с SVG.

## Развёртывание

| Режим | Как запускается | Где ключ Gemini | Где база SQLite |
|---|---|---|---|
| Локально (Windows) | `setup.bat` → `start.bat`, uvicorn на 127.0.0.1:8000 | `backend\.env` | `backend\data\contentai.db` |
| Render, Free | `Dockerfile`: сборка React (node:22) → FastAPI (python:3.12), порт из `$PORT` | переменная окружения Render | `data/contentai.db` во временной файловой системе (сбрасывается) |
| Render, Starter + диск | то же | переменная окружения Render | `/var/data/contentai.db` на постоянном диске |

В обоих режимах один процесс FastAPI отдаёт и API (`/api/*`), и собранный сайт, поэтому фронтенд обращается к API по относительному пути и CORS не нужен. Подробности — [DEPLOY_RENDER.md](DEPLOY_RENDER.md).

Интерфейс рассчитан на предпринимателя: технические данные (модель, токены, промпт, доля ошибок, проверка ключа) в нём не показываются, но остаются в базе и доступны через API (`GET /api/generations/{id}`, `GET /api/analytics/summary`, `POST /api/settings/test`) и Swagger `/docs`.
