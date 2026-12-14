"""Интеграционные тесты REST API (база настоящая, ответ ИИ подменён)."""
from app.services.gemini_client import GeminiError

from .conftest import generation_payload


# ---------- Каталог ----------

def test_product_crud(client):
    r = client.post("/api/products", json={"name": "Чайник", "category": "Кухня", "features": "Объём 1,7 л, сталь, автоотключение", "price": 9900})
    assert r.status_code == 201
    pid = r.json()["id"]

    assert client.get(f"/api/products/{pid}").json()["name"] == "Чайник"
    assert len(client.get("/api/products", params={"search": "чайн"}).json()) == 1  # поиск без учёта регистра
    assert len(client.get("/api/products", params={"search": "утюг"}).json()) == 0

    r = client.put(f"/api/products/{pid}", json={"name": "Чайник Pro", "features": "Объём 1,7 л, сталь, автоотключение"})
    assert r.status_code == 200 and r.json()["name"] == "Чайник Pro"

    assert client.delete(f"/api/products/{pid}").status_code == 204
    assert client.get(f"/api/products/{pid}").status_code == 404


def test_product_validation(client):
    r = client.post("/api/products", json={"name": "A", "features": "коротко"})
    assert r.status_code == 422
    assert "Название" in r.json()["detail"]
    r = client.post("/api/products", json={"name": "Товар", "features": "достаточно длинное описание", "price": -5})
    assert r.status_code == 422


def test_csv_import(client):
    csv_text = "name;category;features;audience;price\nЛампа;Дом;Тёплый свет, 3 режима яркости;Студенты;4500\nX;;коротко;;\n"
    r = client.post("/api/products/import", files={"file": ("p.csv", csv_text.encode("utf-8"), "text/csv")})
    assert r.status_code == 200
    body = r.json()
    assert body["created"] == 1
    assert body["errors"][0]["row"] == 3


def test_csv_import_requires_columns(client):
    r = client.post("/api/products/import", files={"file": ("p.csv", b"title,price\nA,1\n", "text/csv")})
    assert r.status_code == 400


# ---------- Генерация ----------

def test_generation_success(client, fake_gemini):
    r = client.post("/api/generations", json=generation_payload())
    assert r.status_code == 201, r.text
    g = r.json()
    assert g["status"] == "success"
    assert g["result"]["title"].startswith("Термокружка")
    assert g["result"]["hashtags"][0] == "термокружка"  # символ # удалён
    assert g["prompt_tokens"] == 120 and g["latency_ms"] == 850
    assert 0 <= g["quality_score"] <= 100
    # в промпт попали данные товара, а в схему — только запрошенные поля
    call = fake_gemini.calls[0]
    assert "Сталь 304" in call["user"]
    assert set(call["schema"]["properties"]) == {"title", "description", "posts", "slogans", "hashtags"}


def test_generation_only_selected_blocks(client, fake_gemini):
    fake_gemini.content = {"title": "Короткий заголовок"}
    r = client.post("/api/generations", json=generation_payload(content_types=["title"]))
    assert r.status_code == 201
    assert list(fake_gemini.calls[0]["schema"]["properties"]) == ["title"]


def test_generation_input_validation(client, fake_gemini):
    r = client.post("/api/generations", json=generation_payload(content_types=[]))
    assert r.status_code == 422
    r = client.post("/api/generations", json=generation_payload(features="мало"))
    assert r.status_code == 422
    r = client.post("/api/generations", json=generation_payload(platform="myspace"))
    assert r.status_code == 422
    r = client.post("/api/generations", json=generation_payload(posts_count=10))
    assert r.status_code == 422
    assert fake_gemini.calls == []  # некорректные запросы не доходят до ИИ


def test_generation_ai_error_is_saved(client, fake_gemini):
    fake_gemini.error = GeminiError("Превышен лимит запросов Gemini (квота).", 429)
    r = client.post("/api/generations", json=generation_payload())
    assert r.status_code == 429
    gid = r.json()["generation_id"]
    g = client.get(f"/api/generations/{gid}").json()
    assert g["status"] == "error" and "квота" in g["error_message"]


def test_generation_invalid_json_from_model(client, fake_gemini):
    fake_gemini.content = "это не JSON"
    r = client.post("/api/generations", json=generation_payload())
    assert r.status_code == 502
    assert "неверном формате" in r.json()["detail"]


def test_generation_without_api_key(client, fake_gemini, monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "gemini_api_key", "")
    r = client.post("/api/generations", json=generation_payload())
    assert r.status_code == 503
    assert client.get("/api/generations").json()["total"] == 0  # запись не создаётся


def test_edit_rating_reset_and_export(client, fake_gemini):
    gid = client.post("/api/generations", json=generation_payload()).json()["id"]

    edited = dict(fake_gemini.content, title="Новый заголовок")
    r = client.patch(f"/api/generations/{gid}", json={"result": edited, "rating": 5})
    g = r.json()
    assert g["is_edited"] and g["result"]["title"] == "Новый заголовок" and g["rating"] == 5
    assert g["original"]["title"].startswith("Термокружка")

    for fmt in ("txt", "md", "json"):
        r = client.get(f"/api/generations/{gid}/export", params={"format": fmt})
        assert r.status_code == 200
        assert "Новый заголовок" in r.text
        assert "attachment" in r.headers["content-disposition"]

    g = client.patch(f"/api/generations/{gid}", json={"reset_to_original": True}).json()
    assert not g["is_edited"]

    assert client.patch(f"/api/generations/{gid}", json={"rating": 9}).status_code == 422


def test_history_filters_and_csv(client, fake_gemini):
    client.post("/api/generations", json=generation_payload(platform="telegram"))
    client.post("/api/generations", json=generation_payload(platform="instagram"))
    fake_gemini.error = GeminiError("ошибка", 502)
    client.post("/api/generations", json=generation_payload())

    assert client.get("/api/generations").json()["total"] == 3
    assert client.get("/api/generations", params={"platform": "telegram"}).json()["total"] == 1
    assert client.get("/api/generations", params={"status": "error"}).json()["total"] == 1

    r = client.get("/api/generations/export.csv")
    assert r.status_code == 200 and r.text.count("\n") == 4  # заголовок + 3 строки


def test_delete_product_keeps_history(client, fake_gemini):
    pid = client.post("/api/products", json={"name": "Чайник", "features": "Объём 1,7 л, сталь"}).json()["id"]
    gid = client.post("/api/generations", json=generation_payload(product_id=pid)).json()["id"]
    assert client.get(f"/api/products/{pid}").json()["generations_count"] == 1
    client.delete(f"/api/products/{pid}")
    g = client.get(f"/api/generations/{gid}").json()
    assert g["product_id"] is None and g["product_name"]


# ---------- Аналитика ----------

def test_analytics_empty(client):
    a = client.get("/api/analytics/summary").json()
    assert a["generations_total"] == 0
    assert a["success_rate"] is None and a["avg_latency_ms"] is None
    assert len(a["by_day"]) == 30


def test_analytics_counts_real_records(client, fake_gemini):
    client.post("/api/generations", json=generation_payload(platform="telegram"))
    gid = client.post("/api/generations", json=generation_payload()).json()["id"]
    client.patch(f"/api/generations/{gid}", json={"rating": 4})
    fake_gemini.error = GeminiError("Сервис Gemini временно недоступен.", 503)
    client.post("/api/generations", json=generation_payload())

    a = client.get("/api/analytics/summary", params={"days": 7}).json()
    assert a["generations_total"] == 3
    assert a["success_count"] == 2 and a["error_count"] == 1
    assert a["success_rate"] == 66.7
    assert a["avg_latency_ms"] == 850
    assert a["tokens_total"] == 840
    assert a["avg_rating"] == 4
    assert sum(d["success"] + d["error"] for d in a["by_day"]) == 3
    assert {p["key"] for p in a["by_platform"]} == {"telegram", "instagram"}
    assert a["top_errors"][0]["count"] == 1


# ---------- Настройки ----------

def test_settings_roundtrip(client):
    s = client.get("/api/settings").json()
    assert s["api_key_configured"] is True
    assert "test-key" not in s["api_key_hint"]  # ключ целиком не раскрывается
    s.update({"temperature": 0.3, "brand_name": "Горный ветер", "stop_words": "лучший"})
    r = client.put("/api/settings", json=s)
    assert r.status_code == 200 and r.json()["temperature"] == 0.3
    assert client.put("/api/settings", json={**s, "temperature": 5}).status_code == 422


def test_settings_used_in_prompt(client, fake_gemini):
    s = client.get("/api/settings").json()
    s.update({"brand_name": "Горный ветер", "stop_words": "лучший", "temperature": 0.2})
    client.put("/api/settings", json=s)
    client.post("/api/generations", json=generation_payload())
    call = fake_gemini.calls[0]
    assert "Горный ветер" in call["system"] and "лучший" in call["system"]
    assert call["temperature"] == 0.2
