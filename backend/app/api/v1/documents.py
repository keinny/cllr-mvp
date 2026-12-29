from __future__ import annotations

from pathlib import Path
from typing import Any
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, Response, StreamingResponse

from app.api.deps import store_errors
from app.core.config import Settings, get_settings
from app.core.security import any_signed_in, csrf_guard, get_store, minute_takers
from app.schemas.models import Document, DocumentCategory, DocumentStatus, DocumentUpdate
from app.services.files import MIME_BY_KIND_EXT, UploadRejected, save_upload
from app.services.container import Services, get_services
from app.services.records import RecordsSession
from app.services.storage import FileMissing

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
    store: RecordsSession = Depends(get_store),
) -> list[dict[str, Any]]:
    return store.list_documents(user, meeting_id=meeting_id, category=category, status=status_, q=q,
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
    user: User = Depends(minute_takers),
    settings: Settings = Depends(get_settings),
    services: Services = Depends(get_services),
    store: RecordsSession = Depends(get_store),
) -> dict[str, Any]:
    if status_ == "Superseded":
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "A new upload cannot start as superseded.")

    def check_clerk() -> None:
        with store_errors():
            store.check_clerk_paper(user, replaces_id or None, meeting_id or None, category)

    await run_in_threadpool(check_clerk)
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

    def store_paper() -> dict[str, Any]:
        with store_errors():
            key = services.files.keep(path, rule.mime)
            try:
                return store.add_document(meta, key, replaces_id or None)
            except BaseException:
                services.files.delete(key)  # do not leave orphaned files behind
                raise

    return await run_in_threadpool(store_paper)  # talks to the network: keep the server free meanwhile


@router.get("/{doc_id}", response_model=Document)
def get_document(doc_id: str, user: User = Depends(any_signed_in), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        return store.get_document(doc_id, user)


@router.get("/{doc_id}/versions", response_model=list[Document])
def document_versions(doc_id: str, user: User = Depends(any_signed_in), store: RecordsSession = Depends(get_store)) -> list[dict[str, Any]]:
    with store_errors():
        return store.document_versions(doc_id, user)


@router.patch("/{doc_id}", response_model=Document)
def update_document(doc_id: str, body: DocumentUpdate, user: User = Depends(minute_takers), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        store.check_clerk_paper(user, doc_id, None, None)
        return store.update_document(doc_id, body.model_dump(by_alias=True, exclude_unset=True))


@router.get("/{doc_id}/download")
def download_document(
    doc_id: str,
    inline: bool = False,
    user: User = Depends(any_signed_in),
    services: Services = Depends(get_services),
    store: RecordsSession = Depends(get_store),
) -> Response:
    with store_errors():
        doc = store.get_document(doc_id, user)
        try:
            content = services.files.open(store.file_key(doc_id))
        except FileMissing:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "The file is no longer available.") from None
    ext = doc["fileName"].rsplit(".", 1)[-1].lower()
    media_type = MIME_BY_KIND_EXT.get(ext, "application/octet-stream")
    # Only PDFs and images may display inline; everything else is always a download.
    disposition = "inline" if inline and doc["fileKind"] in {"pdf", "image"} else "attachment"
    headers = {
        "Content-Disposition": f"{disposition}; filename*=UTF-8''{quote(doc['fileName'])}",
        "Content-Security-Policy": "frame-ancestors 'self'",
        "Cache-Control": "private, no-store",
    }
    if isinstance(content, Path):
        return FileResponse(content, media_type=media_type, headers=headers)
    return StreamingResponse(content, media_type=media_type, headers={**headers, "Content-Length": str(doc["sizeBytes"])})
