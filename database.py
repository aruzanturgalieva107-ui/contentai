"""Работа с SQLite: создание схемы, подключение, начальные данные.

Используется стандартный модуль sqlite3 и явные SQL-запросы,
чтобы структура базы и все запросы были видны и понятны.
"""
import sqlite3
from collections.abc import Iterator
from datetime import datetime

from .config import settings

SCHEMA = """
CREATE TABLE IF NOT EXISTS products (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL,
    category    TEXT    NOT NULL DEFAULT '',
    features    TEXT    NOT NULL,
    audience    TEXT    NOT NULL DEFAULT '',
    price       REAL,
    created_at  TEXT    NOT NULL,
    updated_at  TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS generations (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id      INTEGER REFERENCES products(id) ON DELETE SET NULL,
    product_name    TEXT    NOT NULL,
    features        TEXT    NOT NULL,
    audience        TEXT    NOT NULL,
    extra_notes     TEXT    NOT NULL DEFAULT '',
    language        TEXT    NOT NULL,
    tone            TEXT    NOT NULL,
    platform        TEXT    NOT NULL,
    content_types   TEXT    NOT NULL,          -- JSON-массив запрошенных блоков
    model           TEXT    NOT NULL,
    temperature     REAL    NOT NULL,
    prompt          TEXT    NOT NULL,          -- полный текст запроса к модели
    status          TEXT    NOT NULL CHECK (status IN ('success', 'error')),
    error_message   TEXT,
    result_json     TEXT,                      -- исходный ответ модели (JSON)
    edited_json     TEXT,                      -- версия после правки пользователем
    quality_json    TEXT,                      -- результаты автоматических проверок
    quality_score   INTEGER,                   -- доля пройденных проверок, 0–100
    latency_ms      INTEGER,
    prompt_tokens   INTEGER,
    output_tokens   INTEGER,
    total_tokens    INTEGER,
    rating          INTEGER CHECK (rating BETWEEN 1 AND 5),
    created_at      TEXT    NOT NULL,
    updated_at      TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_generations_created ON generations (created_at);
CREATE INDEX IF NOT EXISTS idx_generations_product ON generations (product_id);

CREATE TABLE IF NOT EXISTS settings (
    key    TEXT PRIMARY KEY,
    value  TEXT NOT NULL
);
"""

DEMO_PRODUCTS = [
    (
        "Термокружка «Горный ветер» 450 мл",
        "Посуда",
        "Сталь 304, держит тепло 8 часов, герметичная крышка, влезает в подстаканник авто, 4 цвета, гарантия 1 год",
        "Студенты и офисные сотрудники, 20–35 лет",
        6990,
    ),
    (
        "Беспроводные наушники Pulse Air",
        "Электроника",
        "Bluetooth 5.3, активное шумоподавление, до 30 часов с кейсом, защита IPX4, зарядка USB-C",
        "Молодёжь 18–30 лет, любители музыки и спорта",
        24990,
    ),
    (
        "Рюкзак городской Urban Pro 25 л",
        "Аксессуары",
        "Отделение для ноутбука до 16 дюймов, водоотталкивающая ткань, скрытый карман, USB-порт для зарядки",
        "Студенты и IT-специалисты",
        18500,
    ),
    (
        "Крем для рук «Облепиха» 75 мл",
        "Косметика",
        "Масло облепихи и масло ши, быстро впитывается, без парабенов, подходит для сухой кожи",
        "Женщины 25–45 лет",
        2490,
    ),
]


def now_iso() -> str:
    """Локальное время в формате ISO без микросекунд."""
    return datetime.now().replace(microsecond=0).isoformat()


def connect() -> sqlite3.Connection:
    settings.database_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(settings.database_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    # встроенный LOWER в SQLite не понимает кириллицу — регистрируем свою функцию
    conn.create_function("ULOWER", 1, lambda s: s.lower() if isinstance(s, str) else s, deterministic=True)
    return conn


def get_db() -> Iterator[sqlite3.Connection]:
    """Зависимость FastAPI: отдельное соединение на каждый запрос."""
    conn = connect()
    try:
        yield conn
    finally:
        conn.close()


def init_db() -> None:
    conn = connect()
    try:
        conn.executescript(SCHEMA)
        empty = conn.execute("SELECT COUNT(*) FROM products").fetchone()[0] == 0
        no_history = conn.execute("SELECT COUNT(*) FROM generations").fetchone()[0] == 0
        if settings.seed_demo_products and empty and no_history:
            ts = now_iso()
            conn.executemany(
                "INSERT INTO products (name, category, features, audience, price, created_at, updated_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?)",
                [(*p, ts, ts) for p in DEMO_PRODUCTS],
            )
        conn.commit()
    finally:
        conn.close()
