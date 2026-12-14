"""Живая проверка качества работы модели Gemini.

Скрипт отправляет набор тестовых сценариев в ЗАПУЩЕННОЕ приложение
(POST /api/generations), то есть через настоящий Gemini API, и сохраняет
отчёт с фактическими результатами автоматических проверок.
Все записи попадают в историю и учитываются в разделе «Аналитика».

Запуск (сервер должен работать на http://127.0.0.1:8000):
    .venv\\Scripts\\python.exe scripts\\live_eval.py
    .venv\\Scripts\\python.exe scripts\\live_eval.py --base http://127.0.0.1:8000 --pause 5

Внимание: каждый сценарий расходует один запрос к квоте Gemini.
"""
import argparse
import sys
import time
from datetime import datetime
from pathlib import Path

import httpx

ALL = ["title", "description", "posts", "slogans", "hashtags"]

SCENARIOS = [
    {
        "name": "RU / дружелюбный / Instagram",
        "payload": {
            "product_name": "Термокружка «Горный ветер» 450 мл",
            "features": "Сталь 304, держит тепло 8 часов, герметичная крышка, влезает в подстаканник авто, 4 цвета, гарантия 1 год",
            "audience": "Студенты и офисные сотрудники, 20–35 лет",
            "language": "ru", "tone": "friendly", "platform": "instagram", "content_types": ALL,
        },
    },
    {
        "name": "RU / экспертный / маркетплейс",
        "payload": {
            "product_name": "Беспроводные наушники Pulse Air",
            "features": "Bluetooth 5.3, активное шумоподавление, до 30 часов с кейсом, защита IPX4, зарядка USB-C",
            "audience": "Молодёжь 18–30 лет, любители музыки и спорта",
            "language": "ru", "tone": "expert", "platform": "marketplace",
            "content_types": ["title", "description", "hashtags"],
        },
    },
    {
        "name": "KK / дружелюбный / Telegram",
        "payload": {
            "product_name": "Рюкзак Urban Pro 25 л",
            "features": "Отделение для ноутбука до 16 дюймов, водоотталкивающая ткань, скрытый карман, USB-порт",
            "audience": "Студенты и IT-специалисты",
            "language": "kk", "tone": "friendly", "platform": "telegram",
            "content_types": ["title", "description", "posts"],
        },
    },
    {
        "name": "EN / премиальный / сайт",
        "payload": {
            "product_name": "Крем для рук «Облепиха» 75 мл",
            "features": "Масло облепихи и масло ши, быстро впитывается, без парабенов, подходит для сухой кожи",
            "audience": "Женщины 25–45 лет",
            "language": "en", "tone": "premium", "platform": "website",
            "content_types": ["title", "description", "slogans"],
        },
    },
    {
        "name": "RU / шутливый / TikTok",
        "payload": {
            "product_name": "Термокружка «Горный ветер» 450 мл",
            "features": "Сталь 304, держит тепло 8 часов, герметичная крышка, 4 цвета",
            "audience": "Студенты 18–25 лет",
            "language": "ru", "tone": "playful", "platform": "tiktok",
            "content_types": ["posts", "hashtags"],
        },
    },
]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://127.0.0.1:8000")
    parser.add_argument("--pause", type=float, default=4.0, help="пауза между запросами, сек (лимиты бесплатной квоты)")
    args = parser.parse_args()

    rows, details = [], []
    with httpx.Client(base_url=args.base, timeout=180) as client:
        try:
            client.get("/api/health").raise_for_status()
        except httpx.HTTPError:
            print(f"Сервер {args.base} недоступен. Сначала запустите backend.")
            return 1

        for i, sc in enumerate(SCENARIOS, 1):
            print(f"[{i}/{len(SCENARIOS)}] {sc['name']} ...", flush=True)
            r = client.post("/api/generations", json=sc["payload"])
            body = r.json()
            if r.status_code == 201:
                failed = [c for c in body["quality"] if not c["passed"]]
                rows.append((sc["name"], "успех", body["quality_score"], body["latency_ms"], body["total_tokens"],
                             "; ".join(f"{c['label']} ({c['details']})" for c in failed) or "—"))
                details.append((sc["name"], body))
            else:
                rows.append((sc["name"], "ошибка", "", "", "", body.get("detail", r.text)[:200]))
            print(f"    → {rows[-1][1]}, качество: {rows[-1][2]}", flush=True)
            if i < len(SCENARIOS):
                time.sleep(args.pause)

    ok = [r for r in rows if r[1] == "успех"]
    stamp = datetime.now().strftime("%Y-%m-%d_%H-%M")
    out_dir = Path(__file__).resolve().parent.parent / "reports"
    out_dir.mkdir(exist_ok=True)
    path = out_dir / f"live_eval_{stamp}.md"

    lines = [
        f"# Отчёт живой проверки ContentAI ({datetime.now():%d.%m.%Y %H:%M})",
        "",
        f"Сценариев: {len(rows)}, успешных: {len(ok)}.",
    ]
    if ok:
        lines.append(f"Средняя оценка автопроверок: {sum(r[2] for r in ok) / len(ok):.1f}%. "
                     f"Средняя задержка: {sum(r[3] for r in ok) / len(ok):.0f} мс.")
    lines += [
        "",
        "| Сценарий | Статус | Качество, % | Задержка, мс | Токены | Непройденные проверки |",
        "|---|---|---|---|---|---|",
    ]
    lines += [f"| {' | '.join(str(c) for c in r)} |" for r in rows]
    for name, body in details:
        lines += ["", f"## {name} (генерация №{body['id']})", ""]
        for key, value in (body["result"] or {}).items():
            if value is None:
                continue
            lines.append(f"**{key}:**")
            lines += [f"- {v}" for v in value] if isinstance(value, list) else [value]
            lines.append("")
    path.write_text("\n".join(lines), encoding="utf-8")
    print(f"\nОтчёт сохранён: {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
