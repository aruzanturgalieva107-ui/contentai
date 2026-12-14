# Структура базы данных

СУБД — **SQLite**. Файл: `backend/data/contentai.db` (путь задаётся `DATABASE_PATH` в `.env`). Таблицы создаются автоматически при первом запуске (`database.py → init_db`). При пустой базе добавляются 4 товара-примера (отключается `SEED_DEMO_PRODUCTS=false`). Генерации-примеры **не** добавляются: история и аналитика заполняются только реальной работой приложения.

## ER-диаграмма

```mermaid
erDiagram
    products ||--o{ generations : "product_id (может быть NULL)"
    products {
        INTEGER id PK
        TEXT name
        TEXT category
        TEXT features
        TEXT audience
        REAL price
        TEXT created_at
        TEXT updated_at
    }
    generations {
        INTEGER id PK
        INTEGER product_id FK
        TEXT product_name
        TEXT features
        TEXT audience
        TEXT extra_notes
        TEXT language
        TEXT tone
        TEXT platform
        TEXT content_types
        TEXT model
        REAL temperature
        TEXT prompt
        TEXT status
        TEXT error_message
        TEXT result_json
        TEXT edited_json
        TEXT quality_json
        INTEGER quality_score
        INTEGER latency_ms
        INTEGER prompt_tokens
        INTEGER output_tokens
        INTEGER total_tokens
        INTEGER rating
        TEXT created_at
        TEXT updated_at
    }
    settings {
        TEXT key PK
        TEXT value
    }
```

## Таблица `products` — каталог товаров

| Поле | Тип | Ограничения | Описание |
|---|---|---|---|
| id | INTEGER | PK, AUTOINCREMENT | Идентификатор |
| name | TEXT | NOT NULL, 2–150 символов* | Название товара |
| category | TEXT | NOT NULL, по умолчанию `''` | Категория |
| features | TEXT | NOT NULL, 10–2000 символов* | Характеристики и преимущества — главный источник фактов для ИИ |
| audience | TEXT | NOT NULL, по умолчанию `''` | Целевая аудитория |
| price | REAL | NULL, ≥ 0* | Цена, ₸ |
| created_at, updated_at | TEXT | NOT NULL | Дата и время в формате ISO 8601 |

\* проверяется в Pydantic-модели `ProductIn` до записи в базу.

## Таблица `generations` — история генераций

| Поле | Тип | Описание |
|---|---|---|
| id | INTEGER PK | Номер генерации |
| product_id | INTEGER FK → products.id, `ON DELETE SET NULL` | Ссылка на товар. При удалении товара история сохраняется |
| product_name, features, audience, extra_notes | TEXT | **Снимок** входных данных на момент генерации (товар потом могут изменить) |
| language | TEXT | `ru` / `kk` / `en` |
| tone | TEXT | `friendly` / `expert` / `playful` / `premium` / `formal` |
| platform | TEXT | `instagram` / `telegram` / `tiktok` / `marketplace` / `website` |
| content_types | TEXT (JSON-массив) | Запрошенные блоки, например `["title","posts"]` |
| model, temperature | TEXT, REAL | Модель Gemini и температура на момент запроса |
| prompt | TEXT | Полный текст запроса (системная инструкция + данные) — для прозрачности |
| status | TEXT, CHECK in (`success`,`error`) | Результат обращения к ИИ |
| error_message | TEXT | Текст ошибки для неудачных попыток |
| result_json | TEXT (JSON) | Исходный ответ модели |
| edited_json | TEXT (JSON) | Версия после ручного редактирования; `NULL`, если не редактировали |
| quality_json | TEXT (JSON) | Список проверок: код, название, пройдена ли, детали |
| quality_score | INTEGER | Доля пройденных проверок, 0–100 |
| latency_ms | INTEGER | Время ответа Gemini, мс (с учётом повторов) |
| prompt_tokens, output_tokens, total_tokens | INTEGER | Расход токенов из `usageMetadata` ответа Gemini |
| rating | INTEGER, CHECK 1–5 | Оценка пользователя |
| created_at, updated_at | TEXT | Дата и время |

Индексы: `idx_generations_created (created_at)` — для аналитики по периодам; `idx_generations_product (product_id)` — для счётчика генераций у товара.

Хранение исходного и отредактированного ответа раздельно позволяет: (1) вернуть исходный вариант ИИ; (2) считать **долю отредактированных результатов** — косвенный показатель того, насколько ответ модели был готов к использованию.

## Таблица `settings` — настройки (ключ–значение)

| key | Пример значения | Назначение |
|---|---|---|
| model | `gemini-3.5-flash-lite` | Модель |
| temperature | `0.7` | Температура генерации |
| default_language / default_tone / default_platform | `ru` / `friendly` / `instagram` | Значения по умолчанию в форме |
| description_length | `medium` | Объём описания по умолчанию |
| brand_name, brand_voice | текст | Добавляются в системную инструкцию |
| stop_words | `лучший, уникальный` | Запрещённые слова: запрет в промпте + проверка результата |

API-ключ в базе **не хранится** — только в `backend/.env`.

## Как считается аналитика

Эндпоинт `/api/analytics/summary` выбирает записи `generations` за период и вычисляет показатели в Python:

- доля успешных = `success / всего × 100`;
- среднее и медиана `latency_ms` по успешным;
- сумма и среднее `total_tokens`;
- средний `quality_score`;
- доля отредактированных = записи с `edited_json IS NOT NULL` / успешные;
- средняя оценка по записям с `rating`;
- процент прохождения каждой проверки — по содержимому `quality_json`;
- группировки по `platform`, `tone`, `language`, `model`, `content_types`, `product_name`, `error_message`.

Если данных нет, возвращается `null`, и интерфейс показывает «—», а не ноль или выдуманное значение.
