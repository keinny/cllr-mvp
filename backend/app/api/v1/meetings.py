from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Query, Response, status

from app.api.deps import store_errors
from app.core.security import admins, any_signed_in, csrf_guard, get_store, minute_takers, schedulers
from app.schemas.models import (
    AgendaItem,
    AgendaItemCreate,
    AgendaItemUpdate,
    AgendaReorder,
    AttendanceLock,
    AttendanceRecord,
    AttendanceUpdate,
    Meeting,
    MeetingCreate,
    MeetingDetail,
    MeetingStatus,
    MeetingType,
    MeetingUpdate,
    Minutes,
    MinutesStatusUpdate,
    MinutesUpdate,
    RegisterEntry,
    SignInRequest,
)
from app.services.records import RecordsSession

router = APIRouter(prefix="/meetings", tags=["meetings"], dependencies=[Depends(csrf_guard)])

User = dict[str, Any]


@router.get("", response_model=list[Meeting])
def list_meetings(
    q: str = Query("", max_length=100),
    type: MeetingType | None = None,
    year: int | None = Query(None, ge=2000, le=2100),
    status_: MeetingStatus | None = Query(None, alias="status"),
    committee: str | None = Query(None, max_length=200),
    user: User = Depends(any_signed_in),
    store: RecordsSession = Depends(get_store),
) -> list[dict[str, Any]]:
    return store.list_meetings(user, q=q, type_=type, year=year, status=status_, committee=committee)


@router.post("", response_model=Meeting, status_code=status.HTTP_201_CREATED)
def create_meeting(body: MeetingCreate, _: User = Depends(schedulers), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        return store.create_meeting(body.model_dump(by_alias=True))


@router.get("/{meeting_id}", response_model=MeetingDetail)
def get_meeting(meeting_id: str, user: User = Depends(any_signed_in), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        return store.meeting_detail(meeting_id, user)


@router.patch("/{meeting_id}", response_model=Meeting)
def update_meeting(meeting_id: str, body: MeetingUpdate, user: User = Depends(minute_takers), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        changes = body.model_dump(by_alias=True, exclude_unset=True)
        store.check_meeting_change(user, meeting_id, changes)
        return store.update_meeting(meeting_id, changes)


# ---------------------------------------------------------------- agenda


@router.get("/{meeting_id}/agenda", response_model=list[AgendaItem])
def list_agenda(meeting_id: str, user: User = Depends(any_signed_in), store: RecordsSession = Depends(get_store)) -> list[dict[str, Any]]:
    with store_errors():
        return store.list_agenda(meeting_id, user)


@router.post("/{meeting_id}/agenda", response_model=AgendaItem, status_code=status.HTTP_201_CREATED)
def add_agenda_item(meeting_id: str, body: AgendaItemCreate, user: User = Depends(minute_takers), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        store.check_clerk(user, meeting_id)
        return store.add_agenda_item(meeting_id, body.model_dump(by_alias=True))


@router.put("/{meeting_id}/agenda", response_model=list[AgendaItem])
def reorder_agenda(meeting_id: str, body: AgendaReorder, user: User = Depends(minute_takers), store: RecordsSession = Depends(get_store)) -> list[dict[str, Any]]:
    with store_errors():
        store.check_clerk(user, meeting_id)
        return store.reorder_agenda(meeting_id, body.item_ids)


@router.patch("/{meeting_id}/agenda/{item_id}", response_model=AgendaItem)
def update_agenda_item(meeting_id: str, item_id: str, body: AgendaItemUpdate, user: User = Depends(minute_takers),
                       store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        store.check_clerk(user, meeting_id)
        return store.update_agenda_item(meeting_id, item_id, body.model_dump(by_alias=True, exclude_unset=True))


@router.delete("/{meeting_id}/agenda/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_agenda_item(meeting_id: str, item_id: str, user: User = Depends(minute_takers), store: RecordsSession = Depends(get_store)) -> Response:
    with store_errors():
        store.check_clerk(user, meeting_id)
        store.delete_agenda_item(meeting_id, item_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------- attendance


@router.get("/{meeting_id}/attendance", response_model=list[AttendanceRecord])
def get_attendance(meeting_id: str, user: User = Depends(any_signed_in), store: RecordsSession = Depends(get_store)) -> list[dict[str, Any]]:
    with store_errors():
        return store.get_attendance(meeting_id, user)


@router.put("/{meeting_id}/attendance", response_model=list[AttendanceRecord])
def set_attendance(meeting_id: str, body: AttendanceUpdate, user: User = Depends(minute_takers), store: RecordsSession = Depends(get_store)) -> list[dict[str, Any]]:
    with store_errors():
        store.check_clerk(user, meeting_id)
        return store.set_attendance(meeting_id, [r.model_dump(by_alias=True) for r in body.records])


@router.get("/{meeting_id}/register", response_model=list[RegisterEntry])
def attendance_register(meeting_id: str, user: User = Depends(minute_takers), store: RecordsSession = Depends(get_store)) -> list[dict[str, Any]]:
    with store_errors():
        store.check_clerk(user, meeting_id)
        return store.attendance_register(meeting_id)


@router.put("/{meeting_id}/attendance/lock", response_model=MeetingDetail)
def set_attendance_lock(meeting_id: str, body: AttendanceLock, user: User = Depends(admins), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    """ICT unlocks "Attend meeting" for the committee's members, or locks it again."""
    with store_errors():
        store.set_attendance_open(meeting_id, user, body.open)
        return store.meeting_detail(meeting_id, user)


@router.post("/{meeting_id}/sign-in", response_model=MeetingDetail)
def sign_in(meeting_id: str, body: SignInRequest, user: User = Depends(any_signed_in), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    """The signed-in councillor marks themselves present and signs. Returns the meeting, now open to them."""
    with store_errors():
        store.sign_in(meeting_id, user, body.signature.model_dump(by_alias=True))
        return store.meeting_detail(meeting_id, user)


# ---------------------------------------------------------------- minutes


@router.put("/{meeting_id}/minutes", response_model=Minutes)
def save_minutes(meeting_id: str, body: MinutesUpdate, user: User = Depends(minute_takers), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    with store_errors():
        store.check_clerk(user, meeting_id)
        return store.save_minutes(meeting_id, user, body.model_dump(by_alias=True))


@router.put("/{meeting_id}/minutes/status", response_model=MeetingDetail)
def set_minutes_status(meeting_id: str, body: MinutesStatusUpdate, user: User = Depends(minute_takers), store: RecordsSession = Depends(get_store)) -> dict[str, Any]:
    """Send the minutes to members, take them back, or record that they were confirmed and signed."""
    with store_errors():
        store.check_clerk(user, meeting_id)
        store.set_minutes_status(meeting_id, user, body.status, str(body.confirmed_on) if body.confirmed_on else None, body.signed_by)
        return store.meeting_detail(meeting_id, user)
