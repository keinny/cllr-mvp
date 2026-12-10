from __future__ import annotations

from typing import Any
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse

from app.api.deps import store_errors
from app.core.config import Settings, get_settings
from app.core.security import any_signed_in, csrf_guard, editors
from app.schemas.models import Document, DocumentCategory, DocumentStatus, DocumentUpdate
from app.services.files import MIME_BY_KIND_EXT, UploadRejected, save_upload
from app.services.store import Store, get_store

router = APIRouter(prefix="/documents", tags=["documents"], dependencies=[Depends(csrf_guard)])

User = dict[str, Any]


@router.get("", response_model=list[Document])
def list_documents(
    meeting_id: str | None = Query(None, alias="meetingId", max_length=40),
    category: DocumentCategory | None = None,
    status_: DocumentStatus | None = Query(None, alias="status"),
    q: str = Query("", max_length=100),
    year: int | None = Query(None, ge=2000, le=2100),
    department: str | None = Query(None, max_length=60),
    user: User = Depends(any_signed_in),
    store: Store = Depends(get_store),
) -> list[dict[str, Any]]:
    return store.list_documents(user["role"], meeting_id=meeting_id, category=category, status=status_, q=q,
                                year=year, department=department)


@router.post("/upload", response_model=Document, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    title: str = Form(..., min_length=1, max_length=200),
    category: DocumentCategory = Form(...),
    status_: DocumentStatus = Form("Draft", alias="status"),
    meeting_id: str | None = Form(None, alias="meetingId", max_length=40),
    agenda_item_id: str | None = Form(None, alias="agendaItemId", max_length=40),
    description: str = Form("", max_length=1000),
    replaces_id: str | None = Form(None, alias="replacesId", max_length=40),
    user: User = Depends(editors),
    settings: Settings = Depends(get_settings),
    store: Store = Depends(get_store),
) -> dict[str, Any]:
    if status_ == "Superseded":
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "A new upload cannot start as superseded.")
    try:
        path, rule, display_name, size = await save_upload(file, settings.upload_dir, settings.max_upload_bytes)
    except UploadRejected as exc:
        raise HTTPException(exc.status_code, exc.message) from None

    meta = {
        "meetingId": meeting_id or None,
        "agendaItemId": agenda_item_id or None,
        "title": title.strip(),
        "category": category,
        "status": status_,
        "fileKind": rule.kind,
        "fileName": display_name,
        "sizeBytes": size,
        "department": None,
        "description": description.strip(),
        "uploadedBy": user["name"],
    }
    try:
        with store_errors():
            return store.add_document(meta, path, replaces_id or None)
    except HTTPException:
        path.unlink(missing_ok=True)  # do not leave orphaned files behind
        raise


@router.get("/{doc_id}", response_model=Document)
def get_document(doc_id: str, user: User = Depends(any_signed_in), store: Store = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        return store.get_document(doc_id, user["role"])


@router.get("/{doc_id}/versions", response_model=list[Document])
def document_versions(doc_id: str, user: User = Depends(any_signed_in), store: Store = Depends(get_store)) -> list[dict[str, Any]]:
    with store_errors():
        return store.document_versions(doc_id, user["role"])


@router.patch("/{doc_id}", response_model=Document)
def update_document(doc_id: str, body: DocumentUpdate, _: User = Depends(editors), store: Store = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        return store.update_document(doc_id, body.model_dump(by_alias=True, exclude_unset=True))


@router.get("/{doc_id}/download")
def download_document(
    doc_id: str,
    inline: bool = False,
    user: User = Depends(any_signed_in),
    store: Store = Depends(get_store),
) -> FileResponse:
    with store_errors():
        doc = store.get_document(doc_id, user["role"])
    path = store.file_path(doc_id)
    if not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "The file is no longer available (uploads reset when the server restarts).")
    ext = doc["fileName"].rsplit(".", 1)[-1].lower()
    media_type = MIME_BY_KIND_EXT.get(ext, "application/octet-stream")
    # Only PDFs and images may display inline; everything else is always a download.
    disposition = "inline" if inline and doc["fileKind"] in {"pdf", "image"} else "attachment"
    return FileResponse(
        path,
        media_type=media_type,
        headers={
            "Content-Disposition": f"{disposition}; filename*=UTF-8''{quote(doc['fileName'])}",
            "Content-Security-Policy": "frame-ancestors 'self'",
            "Cache-Control": "private, no-store",
        },
    )
