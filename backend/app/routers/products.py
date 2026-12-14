"""CRUD каталога товаров и импорт из CSV."""
import csv
import io
import sqlite3

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import ValidationError

from ..database import get_db, now_iso
from ..schemas import Product, ProductIn

router = APIRouter(prefix="/api/products", tags=["products"])

SELECT_WITH_COUNT = """
SELECT p.*, (SELECT COUNT(*) FROM generations g WHERE g.product_id = p.id) AS generations_count
FROM products p
"""

MAX_CSV_BYTES = 1_000_000


def _get_or_404(conn: sqlite3.Connection, product_id: int) -> Product:
    row = conn.execute(SELECT_WITH_COUNT + " WHERE p.id = ?", (product_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Товар не найден")
    return Product(**dict(row))


@router.get("", response_model=list[Product])
def list_products(search: str = "", category: str = "", conn: sqlite3.Connection = Depends(get_db)):
    sql, params = SELECT_WITH_COUNT + " WHERE 1=1", []
    if search.strip():
        sql += " AND (ULOWER(p.name) LIKE ? OR ULOWER(p.features) LIKE ?)"
        like = f"%{search.strip().lower()}%"
        params += [like, like]
    if category.strip():
        sql += " AND p.category = ?"
        params.append(category.strip())
    sql += " ORDER BY p.updated_at DESC, p.id DESC"
    return [Product(**dict(r)) for r in conn.execute(sql, params)]


@router.get("/{product_id}", response_model=Product)
def get_product(product_id: int, conn: sqlite3.Connection = Depends(get_db)):
    return _get_or_404(conn, product_id)


@router.post("", response_model=Product, status_code=201)
def create_product(data: ProductIn, conn: sqlite3.Connection = Depends(get_db)):
    ts = now_iso()
    cur = conn.execute(
        "INSERT INTO products (name, category, features, audience, price, created_at, updated_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?)",
        (data.name, data.category, data.features, data.audience, data.price, ts, ts),
    )
    conn.commit()
    return _get_or_404(conn, cur.lastrowid)


@router.put("/{product_id}", response_model=Product)
def update_product(product_id: int, data: ProductIn, conn: sqlite3.Connection = Depends(get_db)):
    _get_or_404(conn, product_id)
    conn.execute(
        "UPDATE products SET name=?, category=?, features=?, audience=?, price=?, updated_at=? WHERE id=?",
        (data.name, data.category, data.features, data.audience, data.price, now_iso(), product_id),
    )
    conn.commit()
    return _get_or_404(conn, product_id)


@router.delete("/{product_id}", status_code=204)
def delete_product(product_id: int, conn: sqlite3.Connection = Depends(get_db)):
    _get_or_404(conn, product_id)
    # история генераций сохраняется: product_id станет NULL (ON DELETE SET NULL)
    conn.execute("DELETE FROM products WHERE id = ?", (product_id,))
    conn.commit()


@router.post("/import")
async def import_csv(file: UploadFile = File(...), conn: sqlite3.Connection = Depends(get_db)):
    """Импорт товаров из CSV. Колонки: name, category, features, audience, price."""
    raw = await file.read(MAX_CSV_BYTES + 1)
    if len(raw) > MAX_CSV_BYTES:
        raise HTTPException(413, "Файл больше 1 МБ")
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("cp1251", errors="replace")
    if not text.strip():
        raise HTTPException(400, "Файл пустой")

    first_line = text.splitlines()[0]
    delimiter = ";" if first_line.count(";") > first_line.count(",") else ","
    reader = csv.DictReader(io.StringIO(text), delimiter=delimiter)
    headers = {h.strip().lower() for h in (reader.fieldnames or [])}
    if not {"name", "features"} <= headers:
        raise HTTPException(400, "В CSV нужны как минимум колонки name и features")

    created, errors = 0, []
    ts = now_iso()
    for line_no, row in enumerate(reader, start=2):
        row = {(k or "").strip().lower(): (v or "").strip() for k, v in row.items()}
        try:
            price_raw = row.get("price", "").replace(" ", "").replace(",", ".")
            item = ProductIn(
                name=row.get("name", ""),
                category=row.get("category", ""),
                features=row.get("features", ""),
                audience=row.get("audience", ""),
                price=float(price_raw) if price_raw else None,
            )
        except (ValidationError, ValueError) as exc:
            if isinstance(exc, ValidationError):
                field = str(exc.errors()[0]["loc"][0]) if exc.errors()[0]["loc"] else ""
                msg = {
                    "name": "название пустое или короче 2 символов",
                    "features": "характеристики пустые или короче 10 символов",
                    "price": "цена должна быть неотрицательным числом",
                }.get(field, f"некорректное значение поля {field}")
            else:
                msg = "неверная цена"
            errors.append({"row": line_no, "message": msg})
            continue
        conn.execute(
            "INSERT INTO products (name, category, features, audience, price, created_at, updated_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (item.name, item.category, item.features, item.audience, item.price, ts, ts),
        )
        created += 1
    conn.commit()
    return {"created": created, "errors": errors}
