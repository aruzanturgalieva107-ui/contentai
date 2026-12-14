"""Аналитика. Все показатели считаются только по фактическим записям в базе."""
import json
import sqlite3
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from statistics import mean, median

from fastapi import APIRouter, Depends, Query

from ..database import get_db

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


def _avg(values: list[float]) -> float | None:
    return round(mean(values), 1) if values else None


def _group(rows: list[sqlite3.Row], key: str) -> list[dict]:
    groups: dict[str, list[sqlite3.Row]] = defaultdict(list)
    for r in rows:
        groups[r[key]].append(r)
    result = []
    for k, items in groups.items():
        ok = [i for i in items if i["status"] == "success"]
        result.append({
            "key": k,
            "count": len(items),
            "success": len(ok),
            "avg_quality": _avg([i["quality_score"] for i in ok if i["quality_score"] is not None]),
        })
    return sorted(result, key=lambda x: -x["count"])


@router.get("/summary")
def summary(days: int = Query(30, ge=0, le=365), conn: sqlite3.Connection = Depends(get_db)):
    """days=0 — за всё время."""
    if days:
        start = date.today() - timedelta(days=days - 1)
        rows = conn.execute(
            "SELECT * FROM generations WHERE created_at >= ? ORDER BY created_at", (start.isoformat(),)
        ).fetchall()
    else:
        rows = conn.execute("SELECT * FROM generations ORDER BY created_at").fetchall()
        first = rows[0]["created_at"][:10] if rows else date.today().isoformat()
        start = datetime.fromisoformat(first).date()

    ok = [r for r in rows if r["status"] == "success"]
    latencies = [r["latency_ms"] for r in ok if r["latency_ms"] is not None]
    qualities = [r["quality_score"] for r in ok if r["quality_score"] is not None]
    tokens = [r["total_tokens"] for r in ok if r["total_tokens"] is not None]
    ratings = [r["rating"] for r in ok if r["rating"] is not None]
    edited = [r for r in ok if r["edited_json"]]

    # по дням, включая дни без генераций
    per_day: dict[str, dict] = {}
    d = start
    while d <= date.today():
        per_day[d.isoformat()] = {"date": d.isoformat(), "success": 0, "error": 0, "latencies": []}
        d += timedelta(days=1)
    for r in rows:
        day = per_day.get(r["created_at"][:10])
        if day is None:
            continue
        day[r["status"]] += 1
        if r["status"] == "success" and r["latency_ms"] is not None:
            day["latencies"].append(r["latency_ms"])
    by_day = [
        {"date": v["date"], "success": v["success"], "error": v["error"], "avg_latency_ms": _avg(v["latencies"])}
        for v in per_day.values()
    ]

    # какие блоки контента запрашивали
    content_counter: Counter[str] = Counter()
    for r in rows:
        content_counter.update(json.loads(r["content_types"]))

    # статистика по каждой автоматической проверке качества
    check_stats: dict[str, dict] = {}
    for r in ok:
        for c in json.loads(r["quality_json"] or "[]"):
            s = check_stats.setdefault(c["code"], {"code": c["code"], "label": c["label"], "total": 0, "passed": 0})
            s["total"] += 1
            s["passed"] += int(c["passed"])
            s["label"] = c["label"]
    checks = sorted(
        ({**s, "pass_rate": round(100 * s["passed"] / s["total"], 1)} for s in check_stats.values()),
        key=lambda s: s["pass_rate"],
    )

    errors = Counter(r["error_message"] for r in rows if r["status"] == "error")
    products = Counter(r["product_name"] for r in rows)

    return {
        "period_days": days,
        "period_start": start.isoformat(),
        "products_total": conn.execute("SELECT COUNT(*) FROM products").fetchone()[0],
        "generations_total": len(rows),
        "generations_all_time": conn.execute("SELECT COUNT(*) FROM generations").fetchone()[0],
        "success_count": len(ok),
        "error_count": len(rows) - len(ok),
        "success_rate": round(100 * len(ok) / len(rows), 1) if rows else None,
        "avg_latency_ms": _avg(latencies),
        "median_latency_ms": round(median(latencies)) if latencies else None,
        "avg_quality": _avg(qualities),
        "tokens_total": sum(tokens),
        "avg_tokens": _avg(tokens),
        "edited_count": len(edited),
        "edit_rate": round(100 * len(edited) / len(ok), 1) if ok else None,
        "rated_count": len(ratings),
        "avg_rating": round(mean(ratings), 2) if ratings else None,
        "by_day": by_day,
        "by_platform": _group(rows, "platform"),
        "by_tone": _group(rows, "tone"),
        "by_language": _group(rows, "language"),
        "by_model": _group(rows, "model"),
        "by_content_type": [{"key": k, "count": v} for k, v in content_counter.most_common()],
        "quality_checks": checks,
        "top_products": [{"name": k, "count": v} for k, v in products.most_common(5)],
        "top_errors": [{"message": k, "count": v} for k, v in errors.most_common(5)],
    }
