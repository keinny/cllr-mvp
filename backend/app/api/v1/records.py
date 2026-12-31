"""Resolutions, archive search, councillors, announcements and the admin overview."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Query, Response, status

from app.api.deps import store_errors
from app.core.config import Settings, get_settings
from app.core.security import admins, any_signed_in, csrf_guard, get_store, minute_takers, schedulers
from app.schemas.models import (
    ActivityEntry,
    AdminOverview,
    Announcement,
    CalendarEvent,
    CalendarEventInput,
    Committee,
    CommitteeCreate,
    CommitteeTerm,
    CommitteeUpdate,
    Council,
    CouncilCodeInput,
    CouncilInput,
    Councillor,
    CouncillorInput,
    CouncillorProfile,
    Equipment,
    EquipmentInput,
    Minutes,
    NextNumberInput,
    Numbering,
    NumberingRuleInput,
    NumberingRuleRemoval,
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
def create_resolution(body: ResolutionCreate, user: User = Depends(minute_takers), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        store.check_clerk(user, body.meeting_id)
        return store.add_resolution(body.model_dump(by_alias=True))


@router.get("/resolutions/{res_id}", response_model=Resolution, tags=["resolutions"])
def get_resolution(res_id: str, user: User = Depends(any_signed_in), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        return store.get_resolution(res_id, user)


@router.patch("/resolutions/{res_id}", response_model=Resolution, tags=["resolutions"])
def update_resolution(res_id: str, body: ResolutionUpdate, user: User = Depends(minute_takers), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        store.check_clerk(user, store.get_resolution(res_id, user)["meetingId"])
        return store.update_resolution(res_id, body.model_dump(by_alias=True, exclude_unset=True), user["name"])


@router.get("/minutes", response_model=list[Minutes], tags=["minutes"])
def list_minutes(user: User = Depends(minute_takers), store: RecordsSession = Depends(get_store)) -> list[dict[str, Any]]:
    return store.list_minutes(user)


@router.get("/council", response_model=Council, tags=["council"])
def council(services: Services = Depends(get_services)) -> dict[str, str]:
    """Public: the sign-in page shows the council's name."""
    return services.records.read().council()


@router.put("/council", response_model=Council, tags=["council"])
def set_council_type(body: CouncilInput, _: User = Depends(admins), store: RecordsSession = Depends(get_store)) -> dict[str, str]:
    store.set_council_type(body.type)
    return store.council()


@router.get("/archive", response_model=list[SearchHit], tags=["archive"])
def archive_search(
    q: str = Query(..., min_length=2, max_length=100),
    user: User = Depends(any_signed_in),
    store: RecordsSession = Depends(get_store),
) -> list[dict[str, Any]]:
    return store.search(user, q)


@router.get("/councillors", response_model=list[Councillor], tags=["reference"])
def councillors(user: User = Depends(any_signed_in), store: RecordsSession = Depends(get_store)) -> list[dict[str, Any]]:
    return store.list_councillors(user)


@router.post("/councillors", response_model=Councillor, status_code=status.HTTP_201_CREATED, tags=["admin"])
def add_councillor(body: CouncillorInput, _: User = Depends(admins), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        return store.add_councillor(body.name, body.ward, body.pr_category)


@router.put("/councillors/{councillor_id}", response_model=Councillor, tags=["admin"])
def update_councillor(councillor_id: str, body: CouncillorInput, _: User = Depends(admins), services: Services = Depends(get_services),
                      store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        councillor = store.update_councillor(councillor_id, body.name, body.ward, body.pr_category)
    if services.accounts:
        services.accounts.follow_councillor(councillor)
    return councillor


@router.get("/equipment", response_model=list[Equipment], tags=["admin"])
def equipment(_: User = Depends(admins), store: RecordsSession = Depends(get_store)) -> list[dict[str, Any]]:
    return store.list_equipment()


@router.post("/equipment", response_model=Equipment, status_code=status.HTTP_201_CREATED, tags=["admin"])
def add_equipment(body: EquipmentInput, _: User = Depends(admins), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        return store.add_equipment(body.model_dump(by_alias=True, mode="json"))


@router.put("/equipment/{equipment_id}", response_model=Equipment, tags=["admin"])
def update_equipment(equipment_id: str, body: EquipmentInput, _: User = Depends(admins), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        return store.update_equipment(equipment_id, body.model_dump(by_alias=True, mode="json"))


@router.delete("/equipment/{equipment_id}", status_code=status.HTTP_204_NO_CONTENT, tags=["admin"])
def remove_equipment(equipment_id: str, _: User = Depends(admins), store: RecordsSession = Depends(get_store)) -> Response:
    with store_errors():
        store.remove_equipment(equipment_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/committees", response_model=list[Committee], tags=["reference"])
def committees(_: User = Depends(any_signed_in), store: RecordsSession = Depends(get_store)) -> list[dict[str, Any]]:
    return store.committees


def _committee_parts(body: CommitteeUpdate) -> tuple[dict[str, Any], list[dict[str, Any]], str | None]:
    data = body.model_dump(by_alias=True, exclude={"code", "members", "effective_on"})
    return data, [m.model_dump(by_alias=True) for m in body.members], str(body.effective_on) if body.effective_on else None


@router.post("/committees", response_model=Committee, status_code=status.HTTP_201_CREATED, tags=["admin"])
def add_committee(body: CommitteeCreate, _: User = Depends(admins), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        store.add_committee(body.code, *_committee_parts(body))
        return next(c for c in store.committees if c["code"] == body.code)


@router.put("/committees/{code}", response_model=Committee, tags=["admin"])
def update_committee(code: str, body: CommitteeUpdate, _: User = Depends(admins), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        store.update_committee(code, *_committee_parts(body))
        return next(c for c in store.committees if c["code"] == code)


@router.get("/committees/{code}/history", response_model=list[CommitteeTerm], tags=["reference"])
def committee_history(code: str, _: User = Depends(any_signed_in), store: RecordsSession = Depends(get_store)) -> list[dict[str, Any]]:
    with store_errors():
        return store.committee_history(code)


@router.delete("/committees/{code}", status_code=status.HTTP_204_NO_CONTENT, tags=["admin"])
def remove_committee(code: str, _: User = Depends(admins), store: RecordsSession = Depends(get_store)) -> Response:
    with store_errors():
        store.remove_committee(code)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/numbering", response_model=Numbering, tags=["admin"])
def numbering(_: User = Depends(admins), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    return store.numbering()


@router.put("/numbering/rules", response_model=Numbering, tags=["admin"])
def set_numbering_rule(body: NumberingRuleInput, user: User = Depends(admins), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        store.set_numbering_rule(user, body.model_dump(by_alias=True, exclude={"reason"}), body.reason)
        return store.numbering()


@router.post("/numbering/rules/remove", response_model=Numbering, tags=["admin"])
def remove_numbering_rule(body: NumberingRuleRemoval, user: User = Depends(admins), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        store.remove_numbering_rule(user, body.record_type, body.series, body.reason)
        return store.numbering()


@router.put("/numbering/next", response_model=Numbering, tags=["admin"])
def set_next_number(body: NextNumberInput, user: User = Depends(admins), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        store.set_next_number(user, body.record_type, body.series, str(body.date), body.number, body.reason)
        return store.numbering()


@router.put("/numbering/council-code", response_model=Numbering, tags=["admin"])
def set_council_code(body: CouncilCodeInput, user: User = Depends(admins), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    store.set_council_code(user, body.code, body.reason)
    return store.numbering()


@router.get("/councillors/{councillor_id}/profile", response_model=CouncillorProfile, tags=["reference"])
def councillor_profile(councillor_id: str, user: User = Depends(any_signed_in), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        return store.councillor_profile(councillor_id, user)


@router.get("/announcements", response_model=list[Announcement], tags=["reference"])
def announcements(_: User = Depends(any_signed_in), store: RecordsSession = Depends(get_store)) -> list[dict[str, Any]]:
    return store.announcements


@router.get("/events", response_model=list[CalendarEvent], tags=["calendar"])
def events(_: User = Depends(any_signed_in), store: RecordsSession = Depends(get_store)) -> list[dict[str, Any]]:
    """What the Council Calendar shows besides meetings."""
    return store.list_events()


@router.post("/events", response_model=CalendarEvent, status_code=status.HTTP_201_CREATED, tags=["calendar"])
def add_event(body: CalendarEventInput, _: User = Depends(schedulers), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        return store.add_event(body.model_dump(by_alias=True, mode="json"))


@router.put("/events/{event_id}", response_model=CalendarEvent, tags=["calendar"])
def update_event(event_id: str, body: CalendarEventInput, _: User = Depends(schedulers), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        return store.update_event(event_id, body.model_dump(by_alias=True, mode="json"))


@router.delete("/events/{event_id}", status_code=status.HTTP_204_NO_CONTENT, tags=["calendar"])
def remove_event(event_id: str, _: User = Depends(schedulers), store: RecordsSession = Depends(get_store)) -> Response:
    with store_errors():
        store.remove_event(event_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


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
