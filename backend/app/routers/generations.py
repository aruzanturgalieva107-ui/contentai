"""Генерация контента, история, редактирование, оценка и экспорт."""
import sqlite3
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import JSONResponse, Response

from ..database import get_db, now_iso
from ..schemas import GenerateRequest, Generation, GenerationList, GenerationUpdate
from ..services import export, settings_store
from ..services.gemini_client import GeminiError
from ..services.generation_service import get_generation, row_to_generation, run_generation

router = APIRouter(prefix="/api/generations", tags=["generations"])


def _get_or_404(conn: sqlite3.Connection, generation_id: int) -> Generation:
    g = get_generation(conn, generation_id)
    if not g:
        raise HTTPException(404, "Генерация не найдена")
    return g


@router.post("", response_model=Generation, status_code=201)
async def generate(req: GenerateRequest, conn: sqlite3.Connection = Depends(get_db)):
    app_settings = settings_store.load(conn)
    try:
        generation, error = await run_generation(conn, req, app_settings)
    except GeminiError as exc:  # например, не настроен ключ — запись не создаётся
        raise HTTPException(exc.status_code, exc.message)
    if error:
        # Неудачная попытка сохранена в истории, клиенту возвращаем понятную ошибку и её id
        return JSONResponse(
            status_code=error.status_code,
            content={"detail": error.message, "generation_id": generation.id},
        )
    return generation


def _filters(search: str, platform: str, status: str, product_id: int | None):
    sql, params = " WHERE 1=1", []
    if search.strip():
        sql += " AND (ULOWER(product_name) LIKE ? OR ULOWER(result_json) LIKE ? OR ULOWER(edited_json) LIKE ?)"
        like = f"%{search.strip().lower()}%"
        params += [like, like, like]
    if platform:
        sql += " AND platform = ?"
        params.append(platform)
    if status:
        sql += " AND status = ?"
        params.append(status)
    if product_id is not None:
        sql += " AND product_id = ?"
        params.append(product_id)
    return sql, params


@router.get("", response_model=GenerationList)
def list_generations(
    search: str = "",
    platform: str = "",
    status: Literal["", "success", "error"] = "",
    product_id: int | None = None,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    conn: sqlite3.Connection = Depends(get_db),
):
    where, params = _filters(search, platform, status, product_id)
    total = conn.execute("SELECT COUNT(*) FROM generations" + where, params).fetchone()[0]
    rows = conn.execute(
        "SELECT * FROM generations" + where + " ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
        [*params, limit, offset],
    ).fetchall()
    return GenerationList(items=[row_to_generation(r) for r in rows], total=total)


@router.get("/export.csv")
def export_history_csv(
    search: str = "", platform: str = "", status: Literal["", "success", "error"] = "",
    conn: sqlite3.Connection = Depends(get_db),
):
    where, params = _filters(search, platform, status, None)
    rows = conn.execute("SELECT * FROM generations" + where + " ORDER BY created_at DESC", params).fetchall()
    content = export.history_csv([row_to_generation(r) for r in rows])
    return Response(
        content=content.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="contentai_history.csv"'},
    )


@router.get("/{generation_id}", response_model=Generation)
def read_generation(generation_id: int, conn: sqlite3.Connection = Depends(get_db)):
    return _get_or_404(conn, generation_id)


@router.patch("/{generation_id}", response_model=Generation)
def update_generation(generation_id: int, data: GenerationUpdate, conn: sqlite3.Connection = Depends(get_db)):
    g = _get_or_404(conn, generation_id)
    if g.status != "success":
        raise HTTPException(400, "Нельзя редактировать неудачную генерацию")
    if data.reset_to_original:
        conn.execute("UPDATE generations SET edited_json = NULL, updated_at = ? WHERE id = ?", (now_iso(), generation_id))
    elif data.result is not None:
        edited = data.result.model_dump_json(exclude_none=True)
        original = g.original.model_dump_json(exclude_none=True) if g.original else None
        # если пользователь вернул текст к исходному — не считаем это правкой
        value = None if edited == original else edited
        conn.execute("UPDATE generations SET edited_json = ?, updated_at = ? WHERE id = ?", (value, now_iso(), generation_id))
    if data.rating is not None:
        conn.execute("UPDATE generations SET rating = ?, updated_at = ? WHERE id = ?", (data.rating, now_iso(), generation_id))
    conn.commit()
    return _get_or_404(conn, generation_id)


@router.delete("/{generation_id}", status_code=204)
def delete_generation(generation_id: int, conn: sqlite3.Connection = Depends(get_db)):
    _get_or_404(conn, generation_id)
    conn.execute("DELETE FROM generations WHERE id = ?", (generation_id,))
    conn.commit()


@router.get("/{generation_id}/export")
def export_generation(
    generation_id: int,
    format: Literal["txt", "md", "json"] = "txt",
    conn: sqlite3.Connection = Depends(get_db),
):
    g = _get_or_404(conn, generation_id)
    if g.status != "success":
        raise HTTPException(400, "Нет результата для экспорта")
    builders = {
        "txt": (export.to_txt, "text/plain"),
        "md": (export.to_markdown, "text/markdown"),
        "json": (export.to_json, "application/json"),
    }
    build, mime = builders[format]
    return Response(
        content=build(g).encode("utf-8"),
        media_type=f"{mime}; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="contentai_{g.id}.{format}"'},
    )
