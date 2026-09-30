"""Public content endpoints for the website: GET /content, /content/{slug}, /content/{slug}/pdf.

Only documents listed in the current tenant's docs.yaml are served; the slug is looked up in
that list, never used as a path, so nothing outside the tenant's docs can be reached.
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse

from app.content import ContentCatalog

router = APIRouter(prefix="/content", tags=["content"])
CACHE = {"Cache-Control": "public, max-age=300"}


def _catalog(request: Request) -> ContentCatalog:
    return request.app.state.content


@router.get("")
def list_content(request: Request):
    return {"documents": _catalog(request).list()}


@router.get("/{slug}")
def get_content(slug: str, request: Request):
    page = _catalog(request).page(slug)
    if page is None:
        raise HTTPException(404, "Not found")
    return page


@router.get("/{slug}/pdf")
def get_pdf(slug: str, request: Request):
    path = _catalog(request).pdf_path(slug)
    if path is None or not path.is_file():
        raise HTTPException(404, "Not found")
    return FileResponse(path, media_type="application/pdf", filename=path.name, headers=CACHE)
