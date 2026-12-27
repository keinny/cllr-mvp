"""Resolutions, archive search, councillors, announcements and the admin overview."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Query, status

from app.api.deps import store_errors
from app.core.config import Settings, get_settings
from app.core.security import admins, any_signed_in, csrf_guard, editors, get_store
from app.schemas.models import (
    ActivityEntry,
    AdminOverview,
    Announcement,
    Councillor,
    CouncillorProfile,
    Resolution,
    ResolutionCreate,
    ResolutionStatus,
    ResolutionUpdate,
    SearchHit,
)
from app.services.container import Services, get_services
from app.services.records import RecordsSession

router = APIRouter(dependencies=[Depends(csrf_guard)])

User = dict[str, Any]


@router.get("/resolutions", response_model=list[Resolution], tags=["resolutions"])
def list_resolutions(
    status_: ResolutionStatus | None = Query(None, alias="status"),
    department: str | None = Query(None, max_length=60),
    meeting_id: str | None = Query(None, alias="meetingId", max_length=40),
    year: int | None = Query(None, ge=2000, le=2100),
    q: str = Query("", max_length=100),
    user: User = Depends(any_signed_in),
    store: RecordsSession = Depends(get_store),
) -> list[dict[str, Any]]:
    return store.list_resolutions(user, status=status_, department=department, meeting_id=meeting_id, year=year, q=q)


@router.post("/resolutions", response_model=Resolution, status_code=status.HTTP_201_CREATED, tags=["resolutions"])
def create_resolution(body: ResolutionCreate, _: User = Depends(editors), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        return store.add_resolution(body.model_dump(by_alias=True))


@router.get("/resolutions/{res_id}", response_model=Resolution, tags=["resolutions"])
def get_resolution(res_id: str, user: User = Depends(any_signed_in), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        return store.get_resolution(res_id, user)


@router.patch("/resolutions/{res_id}", response_model=Resolution, tags=["resolutions"])
def update_resolution(res_id: str, body: ResolutionUpdate, user: User = Depends(editors), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        return store.update_resolution(res_id, body.model_dump(by_alias=True, exclude_unset=True), user["name"])


@router.get("/archive", response_model=list[SearchHit], tags=["archive"])
def archive_search(
    q: str = Query(..., min_length=2, max_length=100),
    user: User = Depends(any_signed_in),
    store: RecordsSession = Depends(get_store),
) -> list[dict[str, Any]]:
    return store.search(user, q)


@router.get("/councillors", response_model=list[Councillor], tags=["reference"])
def councillors(_: User = Depends(any_signed_in), store: RecordsSession = Depends(get_store)) -> list[dict[str, Any]]:
    return store.councillors


@router.get("/councillors/{councillor_id}/profile", response_model=CouncillorProfile, tags=["reference"])
def councillor_profile(councillor_id: str, user: User = Depends(any_signed_in), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        return store.councillor_profile(councillor_id, user)


@router.get("/announcements", response_model=list[Announcement], tags=["reference"])
def announcements(_: User = Depends(any_signed_in), store: RecordsSession = Depends(get_store)) -> list[dict[str, Any]]:
    return store.announcements


@router.get("/admin/overview", response_model=AdminOverview, tags=["admin"])
def admin_overview(_: User = Depends(admins), settings: Settings = Depends(get_settings),
                   services: Services = Depends(get_services), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    return {
        "environment": settings.environment,
        "demoLoginEnabled": settings.demo_login_enabled,
        "maxUploadMb": settings.max_upload_mb,
        "counts": store.counts(),
        "users": store.demo_users,
        "accountsEnabled": services.accounts is not None,
        "storageNote": services.files.note,
    }


@router.get("/admin/activity", response_model=list[ActivityEntry], tags=["admin"])
def activity(limit: int = Query(50, ge=1, le=200), _: User = Depends(admins),
             services: Services = Depends(get_services)) -> list[dict[str, Any]]:
    return services.records.activity(limit)
