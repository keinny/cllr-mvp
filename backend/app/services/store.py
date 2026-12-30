"""The council's rules, applied to records held as plain lists.

Where the records come from is decided in services/records.py: the database, or
the sample records in memory. Methods marked `@writes` change records; they run
in one database transaction and are entered in the activity log.

Visibility rule (enforced here, server side): councillors and management only
see published material. Draft meetings, draft agenda items and unpublished
documents are visible to the Council Secretary and the System Administrator.
A committee clerk has the same view and works on committee meetings only.

Committee meetings have a sign-in register. Until the meeting is over, a
councillor sees its agenda, papers and resolutions only after signing in as
present. Council staff are exempt: they prepare and support the meeting.
"""

from __future__ import annotations

import copy
import threading
import uuid
from collections.abc import Callable, Collection
from datetime import date, datetime
from typing import Any, TypeVar
from zoneinfo import ZoneInfo

from app.sample_data import seed as seed_module
from app.services.storage import SAMPLE_FILES, SAMPLE_PREFIX

LUSAKA = ZoneInfo("Africa/Lusaka")

EDITOR_ROLES = {"secretary", "admin"}
CLERK_CATEGORIES = {"Draft minutes", "Confirmed minutes", "Committee report"}  # what a committee clerk may upload
HIDDEN_MEETING_STATUSES = {"Draft", "Awaiting approval"}
VISIBLE_DOC_STATUSES = {"Published", "Superseded", "Archived"}


Viewer = dict[str, Any]  # the signed-in user: role, and councillorId for councillors
SYSTEM: Viewer = {"role": "secretary", "councillorId": None}  # for the store's own lookups


def now_local() -> datetime:
    return datetime.now(LUSAKA)


def now_iso() -> str:
    return now_local().isoformat(timespec="seconds")


def new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:10]}"


def seat_label(councillor: dict[str, Any]) -> str:
    """What a councillor was elected for. Never names the category: a disability is sensitive personal data."""
    return councillor["ward"] or "Proportional representation"


def _sees_private(councillor_id: str, viewer: Viewer) -> bool:
    """A councillor's category and equipment are for the councillor, the principal officer and ICT."""
    return viewer["role"] in EDITOR_ROLES or viewer.get("councillorId") == councillor_id


class NotFound(Exception):
    pass


class Conflict(Exception):
    pass


class NotAllowed(Exception):
    pass


F = TypeVar("F", bound=Callable[..., Any])


def writes(action: str | Callable[..., str]) -> Callable[[F], F]:
    """Mark a method that changes records, with its wording in the activity log."""

    def mark(method: F) -> F:
        method.writes = action  # type: ignore[attr-defined]
        return method

    return mark


# Reference codes of meetings that are not a committee's.
COUNCIL_MEETINGS = {"Full Council Meeting", "Ordinary Council Meeting", "Special Council Meeting"}
MEETING_CODES = {
    "Full Council Meeting": "FC", "Ordinary Council Meeting": "FC", "Special Council Meeting": "SP",
    "Committee Meeting": "CM", "Management Meeting": "MGT",
}


class Store:
    def __init__(self, data: dict[str, Any] | None = None) -> None:
        self._lock = threading.RLock()
        data = data or sample_records()
        self.council_name: str = data["councilName"]
        self.demo_users: list[dict[str, Any]] = data["demoUsers"]
        self.committees: list[dict[str, Any]] = data["committees"]
        self.councillors: list[dict[str, Any]] = data["councillors"]
        self.councillor_contacts: dict[str, dict[str, str]] = data["councillorContacts"]
        self.equipment: list[dict[str, Any]] = data["equipment"]
        self.meetings: list[dict[str, Any]] = data["meetings"]
        self.agenda: list[dict[str, Any]] = data["agenda"]
        self.documents: list[dict[str, Any]] = data["documents"]
        self.resolutions: list[dict[str, Any]] = data["resolutions"]
        self.attendance: dict[str, list[dict[str, Any]]] = data["attendance"]
        self.minutes: list[dict[str, Any]] = data["minutes"]
        self.announcements: list[dict[str, Any]] = data["announcements"]
        # Where each document's file is kept (never exposed to clients).
        self.file_keys: dict[str, str] = data["fileKeys"]

    def records(self) -> dict[str, Any]:
        return {
            "councilName": self.council_name, "demoUsers": self.demo_users, "committees": self.committees, "councillors": self.councillors,
            "councillorContacts": self.councillor_contacts, "equipment": self.equipment, "meetings": self.meetings, "agenda": self.agenda,
            "documents": self.documents, "resolutions": self.resolutions, "attendance": self.attendance,
            "minutes": self.minutes, "announcements": self.announcements, "fileKeys": self.file_keys,
        }

    def label(self, item_id: str) -> str:
        """How the activity log names a record."""
        committee = next((c for c in self.committees if c["code"] == item_id), None)
        if committee is not None:
            return committee["name"]
        for items in (self.meetings, self.resolutions, self.documents, self.agenda, self.councillors, self.equipment):
            item = self._find(items, item_id)
            if item is not None:
                return " · ".join(str(item[k]) for k in ("reference", "title", "subject", "name") if item.get(k))
        return item_id

    # ------------------------------------------------------------ helpers

    @staticmethod
    def can_edit(viewer: Viewer, meeting: dict[str, Any] | None) -> bool:
        if viewer["role"] == "clerk":
            return meeting is not None and meeting["type"] == "Committee Meeting"
        return viewer["role"] in EDITOR_ROLES

    def check_clerk(self, viewer: Viewer, meeting_id: str | None) -> None:
        """A committee clerk changes committee meetings only. Other editors are not limited."""
        if viewer["role"] == "clerk" and not self.can_edit(viewer, self.get_meeting(meeting_id or "", viewer)):
            raise NotAllowed

    def check_clerk_paper(self, viewer: Viewer, doc_id: str | None, meeting_id: str | None, category: str | None) -> None:
        """A clerk uploads and changes only the minutes and reports of committee meetings."""
        if viewer["role"] != "clerk":
            return
        if doc_id:
            doc = self.get_document(doc_id, viewer)
            if doc["category"] not in CLERK_CATEGORIES or (meeting_id and doc["meetingId"] != meeting_id):
                raise NotAllowed
            meeting_id = doc["meetingId"]
        if not meeting_id or (category and category not in CLERK_CATEGORIES):
            raise NotAllowed
        self.check_clerk(viewer, meeting_id)

    def _meeting_visible(self, meeting: dict[str, Any], viewer: Viewer) -> bool:
        return self.can_edit(viewer, meeting) or meeting["status"] not in HIDDEN_MEETING_STATUSES

    def _doc_visible(self, doc: dict[str, Any], viewer: Viewer) -> bool:
        meeting = self._find(self.meetings, doc["meetingId"]) if doc["meetingId"] else None
        if self.can_edit(viewer, meeting):
            return True
        if doc["status"] not in VISIBLE_DOC_STATUSES:
            return False
        if doc["meetingId"]:
            return meeting is not None and self._meeting_visible(meeting, viewer)
        return True

    def _agenda_visible(self, item: dict[str, Any], viewer: Viewer) -> bool:
        meeting = self._find(self.meetings, item["meetingId"])
        if self.can_edit(viewer, meeting):
            return True
        return item["status"] != "Draft" and meeting is not None and self._meeting_visible(meeting, viewer)

    def _resolution_visible(self, res: dict[str, Any], viewer: Viewer) -> bool:
        meeting = self._find(self.meetings, res["meetingId"])
        if meeting is None or not self._meeting_visible(meeting, viewer):
            return False
        return not self.meeting_access(meeting, viewer)["locked"]

    # ------------------------------------------------------------ attending a committee meeting

    @staticmethod
    def _has_started(meeting: dict[str, Any]) -> bool:
        return now_local().strftime("%Y-%m-%dT%H:%M") >= f"{meeting['date']}T{meeting['startTime']}"

    def _attendance_stage(self, meeting: dict[str, Any]) -> str:
        """closed until ICT unlocks "Attend meeting", then open (members can sign), then finished."""
        if meeting["type"] != "Committee Meeting" or meeting["status"] in {"Completed", "Archived"}:
            return "finished"
        if str(meeting["date"]) < str(now_local().date()):
            return "finished"
        return "open" if meeting.get("attendanceOpenedAt") and self._has_started(meeting) else "closed"

    def meeting_access(self, meeting: dict[str, Any], viewer: Viewer) -> dict[str, Any]:
        stage = self._attendance_stage(meeting)
        record = self._attendance_record(meeting["id"], viewer.get("councillorId"))
        signed_at = record.get("signedAt") if record else None
        bound = viewer["role"] == "councillor" and stage != "finished" and not signed_at
        return {
            "stage": stage,
            "locked": bound,
            "canSign": bound and stage == "open" and self._is_member(meeting, viewer.get("councillorId")),
            "canUnlock": viewer["role"] == "admin" and stage == "closed" and self._has_started(meeting),
            "signedAt": signed_at,
        }

    @writes(lambda meeting_id, viewer, is_open: "Unlocked Attend meeting" if is_open else "Locked Attend meeting")
    def set_attendance_open(self, meeting_id: str, viewer: Viewer, is_open: bool) -> None:
        """ICT unlocks "Attend meeting" once the meeting has started, or locks it again."""
        with self._lock:
            meeting = self.get_meeting(meeting_id, viewer)
            stage = self._attendance_stage(meeting)
            if stage == "finished":
                raise Conflict("Only a committee meeting that is not over can be unlocked.")
            if is_open and not self._has_started(meeting):
                raise Conflict(f"This meeting can be unlocked from {meeting['startTime']} on {meeting['date']}.")
            if is_open == (stage == "open"):
                return
            meeting["attendanceOpenedAt"] = now_iso() if is_open else None

    def _attendance_record(self, meeting_id: str, councillor_id: str | None) -> dict[str, Any] | None:
        return next((r for r in self.attendance.get(meeting_id, []) if r["councillorId"] == councillor_id), None)

    def _is_member(self, meeting: dict[str, Any], councillor_id: str | None) -> bool:
        councillor = self._find(self.councillors, councillor_id) if councillor_id else None
        committee = meeting.get("committee")
        return councillor is not None and (not committee or any(s["name"] == committee for s in councillor["committees"]))

    @writes("Signed in to meeting")
    def sign_in(self, meeting_id: str, viewer: Viewer, signature: dict[str, Any]) -> None:
        """A member ticks "present" and signs, for themselves only."""
        with self._lock:
            meeting = self.get_meeting(meeting_id, viewer)
            if meeting["type"] != "Committee Meeting":
                raise Conflict("Only committee meetings are signed in to.")
            if not self._is_member(meeting, viewer.get("councillorId")):
                raise Conflict("Only members of this committee can sign in to the meeting.")
            access = self.meeting_access(meeting, viewer)
            if access["signedAt"]:
                raise Conflict("You have already signed in to this meeting.")
            if not access["canSign"]:
                raise Conflict("ICT has not unlocked this meeting yet.")
            records = {r["councillorId"]: r for r in self.get_attendance(meeting_id, SYSTEM)}
            records[viewer["councillorId"]] = {
                "councillorId": viewer["councillorId"], "status": "Present", "signedAt": now_iso(), "signature": signature,
            }
            self.attendance[meeting_id] = list(records.values())

    @staticmethod
    def _find(items: list[dict[str, Any]], item_id: str) -> dict[str, Any] | None:
        return next((i for i in items if i["id"] == item_id), None)

    # ------------------------------------------------------------ users

    def get_demo_user(self, user_id: str) -> dict[str, Any] | None:
        return self._find(self.demo_users, user_id)

    # ------------------------------------------------------------ meetings

    def list_meetings(self, viewer: Viewer, *, q: str = "", type_: str | None = None, year: int | None = None,
                      status: str | None = None, committee: str | None = None) -> list[dict[str, Any]]:
        q = q.strip().lower()
        with self._lock:
            result = [m for m in self.meetings if self._meeting_visible(m, viewer)]
        if q:
            result = [m for m in result if q in m["title"].lower() or q in m["reference"].lower() or q in m["venue"].lower()]
        if type_:
            result = [m for m in result if m["type"] == type_]
        if year:
            result = [m for m in result if str(m["date"]).startswith(str(year))]
        if status:
            result = [m for m in result if m["status"] == status]
        if committee:
            result = [m for m in result if m.get("committee") == committee]
        return sorted(result, key=lambda m: str(m["date"]), reverse=True)

    def get_meeting(self, meeting_id: str, viewer: Viewer) -> dict[str, Any]:
        meeting = self._find(self.meetings, meeting_id)
        if meeting is None or not self._meeting_visible(meeting, viewer):
            raise NotFound  # 404, not 403, so hidden drafts are not revealed
        return meeting

    def meeting_detail(self, meeting_id: str, viewer: Viewer) -> dict[str, Any]:
        meeting = self.get_meeting(meeting_id, viewer)
        return {
            "meeting": meeting,
            "agenda": self.list_agenda(meeting_id, viewer),
            "documents": self.list_documents(viewer, meeting_id=meeting_id, include_superseded=True),
            "resolutions": self.list_resolutions(viewer, meeting_id=meeting_id),
            "attendance": self.get_attendance(meeting_id, viewer),
            "access": self.meeting_access(meeting, viewer),
            "minutes": self._minutes_seen_by(meeting, viewer),
        }

    @writes("Created meeting")
    def create_meeting(self, data: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            year = str(data["date"])[:4]
            committee = self._committee_named(data.get("committee"))
            prefix = committee["code"] if committee else MEETING_CODES[data["type"]]
            count = sum(1 for m in self.meetings if m["reference"].startswith(f"MMC/{prefix}/") and m["reference"].endswith(year)) + 1
            stamp = now_iso()
            meeting = {
                "id": new_id("m"),
                "reference": f"MMC/{prefix}/{count:02d}/{year}",
                "createdAt": stamp,
                "updatedAt": stamp,
                **data,
                "date": str(data["date"]),
            }
            if not meeting.get("chair"):
                meeting["chair"] = "To be confirmed"
            self.meetings.append(meeting)
            self.attendance[meeting["id"]] = [{"councillorId": c["id"], "status": "Not yet recorded"} for c in self.councillors]
            return meeting

    @writes("Changed meeting")
    def update_meeting(self, meeting_id: str, changes: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            meeting = self._find(self.meetings, meeting_id)
            if meeting is None:
                raise NotFound
            new_type = changes.get("type", meeting["type"])
            if new_type != "Committee Meeting":
                if self._minutes_of(meeting_id):
                    raise Conflict("This meeting has committee minutes, so its type cannot be changed.")
                changes["committee"] = None  # only committee meetings belong to a committee
            self._committee_named(changes.get("committee"))
            for key, value in changes.items():
                meeting[key] = str(value) if key == "date" else value
            meeting["updatedAt"] = now_iso()
            return meeting

    # ------------------------------------------------------------ agenda

    def list_agenda(self, meeting_id: str, viewer: Viewer) -> list[dict[str, Any]]:
        self.get_meeting(meeting_id, viewer)
        with self._lock:
            items = [a for a in self.agenda if a["meetingId"] == meeting_id and self._agenda_visible(a, viewer)]
        return sorted(items, key=lambda a: a["number"])

    @writes("Added agenda item")
    def add_agenda_item(self, meeting_id: str, data: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            self._check_not_confirmed(meeting_id)
            if self._find(self.meetings, meeting_id) is None:
                raise NotFound
            numbers = [a["number"] for a in self.agenda if a["meetingId"] == meeting_id]
            item = {
                "id": new_id("a"),
                "meetingId": meeting_id,
                "number": max(numbers, default=0) + 1,
                "relatedResolutionIds": [],
                **data,
            }
            self.agenda.append(item)
            return item

    @writes("Changed agenda item")
    def update_agenda_item(self, meeting_id: str, item_id: str, changes: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            self._check_not_confirmed(meeting_id)
            item = self._find(self.agenda, item_id)
            if item is None or item["meetingId"] != meeting_id:
                raise NotFound
            item.update(changes)
            return item

    @writes("Removed agenda item")
    def delete_agenda_item(self, meeting_id: str, item_id: str) -> None:
        with self._lock:
            self._check_not_confirmed(meeting_id)
            item = self._find(self.agenda, item_id)
            if item is None or item["meetingId"] != meeting_id:
                raise NotFound
            self.agenda.remove(item)
            minutes = self._minutes_of(meeting_id)
            if minutes and minutes["itemNotes"].pop(item_id, None) is not None:
                minutes["version"] += 1
            # Papers and resolutions stay with the meeting; they are just no longer tied to the item.
            for doc in self.documents:
                if doc["agendaItemId"] == item_id:
                    doc["agendaItemId"] = None
            for res in self.resolutions:
                if res["agendaItemId"] == item_id:
                    res["agendaItemId"] = None
            self._renumber(meeting_id, [a["id"] for a in sorted(
                (a for a in self.agenda if a["meetingId"] == meeting_id), key=lambda a: a["number"])])

    @writes("Reordered agenda")
    def reorder_agenda(self, meeting_id: str, item_ids: list[str]) -> list[dict[str, Any]]:
        with self._lock:
            self._check_not_confirmed(meeting_id)
            if self._find(self.meetings, meeting_id) is None:
                raise NotFound
            current = {a["id"] for a in self.agenda if a["meetingId"] == meeting_id}
            if set(item_ids) != current or len(item_ids) != len(current):
                raise Conflict("The new order must list every agenda item of the meeting exactly once.")
            self._renumber(meeting_id, item_ids)
        return self.list_agenda(meeting_id, SYSTEM)

    def _renumber(self, meeting_id: str, item_ids: list[str]) -> None:
        for number, item_id in enumerate(item_ids, start=1):
            item = self._find(self.agenda, item_id)
            if item is not None and item["meetingId"] == meeting_id:
                item["number"] = number

    # ------------------------------------------------------------ documents

    def list_documents(self, viewer: Viewer, *, meeting_id: str | None = None, category: str | None = None,
                       status: str | None = None, q: str = "", year: int | None = None,
                       department: str | None = None, include_superseded: bool = False) -> list[dict[str, Any]]:
        q = q.strip().lower()
        with self._lock:
            docs = [d for d in self.documents if self._doc_visible(d, viewer)]
        if not include_superseded and status != "Superseded":
            docs = [d for d in docs if d["status"] != "Superseded"]
        if meeting_id:
            docs = [d for d in docs if d["meetingId"] == meeting_id]
        if category:
            docs = [d for d in docs if d["category"] == category]
        if status:
            docs = [d for d in docs if d["status"] == status]
        if department:
            docs = [d for d in docs if d["department"] == department]
        if year:
            docs = [d for d in docs if d.get("budgetYear") == year or str(d["uploadedAt"]).startswith(str(year))]
        if q:
            docs = [d for d in docs if q in d["title"].lower() or q in d["category"].lower()
                    or q in (d["description"] or "").lower() or q in (d["department"] or "").lower()]
        return sorted(docs, key=lambda d: str(d["uploadedAt"]), reverse=True)

    def get_document(self, doc_id: str, viewer: Viewer) -> dict[str, Any]:
        doc = self._find(self.documents, doc_id)
        if doc is None or not self._doc_visible(doc, viewer):
            raise NotFound
        return doc

    def document_versions(self, doc_id: str, viewer: Viewer) -> list[dict[str, Any]]:
        doc = self.get_document(doc_id, viewer)
        with self._lock:
            versions = [d for d in self.documents if d["versionGroupId"] == doc["versionGroupId"] and self._doc_visible(d, viewer)]
        return sorted(versions, key=lambda d: d["version"], reverse=True)

    def file_key(self, doc_id: str) -> str:
        return self.file_keys[doc_id]

    @writes("Uploaded paper")
    def add_document(self, meta: dict[str, Any], file_key: str, replaces_id: str | None) -> dict[str, Any]:
        with self._lock:
            meeting_id = meta.get("meetingId")
            if meeting_id and self._find(self.meetings, meeting_id) is None:
                raise NotFound
            agenda_item_id = meta.get("agendaItemId")
            if agenda_item_id:
                item = self._find(self.agenda, agenda_item_id)
                if item is None or item["meetingId"] != meeting_id:
                    raise Conflict("The agenda item does not belong to the selected meeting.")
            doc_id = new_id("d")
            group, version = doc_id, 1
            if replaces_id:
                previous = self._find(self.documents, replaces_id)
                if previous is None:
                    raise NotFound
                if previous["status"] == "Superseded":
                    raise Conflict("That version has already been replaced. Replace the latest version instead.")
                group, version = previous["versionGroupId"], previous["version"] + 1
                # Only a published replacement supersedes the live version; a draft revision does not.
                if meta["status"] == "Published":
                    previous["status"] = "Superseded"
            doc = {
                "id": doc_id,
                "versionGroupId": group,
                "version": version,
                "uploadedAt": now_iso(),
                "budgetYear": None,
                "budgetType": None,
                "demoFigureZmw": None,
                **meta,
            }
            self.documents.append(doc)
            self.file_keys[doc_id] = file_key
            return doc

    @writes("Changed paper")
    def update_document(self, doc_id: str, changes: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            doc = self._find(self.documents, doc_id)
            if doc is None:
                raise NotFound
            if doc["status"] == "Superseded" and "status" in changes:
                raise Conflict("A superseded version cannot be republished. Upload a new version instead.")
            if changes.get("agendaItemId"):
                item = self._find(self.agenda, changes["agendaItemId"])
                if item is None or item["meetingId"] != doc["meetingId"]:
                    raise Conflict("The agenda item does not belong to this document's meeting.")
            if changes.get("status") == "Published":
                # Publishing a newer draft version supersedes the currently published one.
                for other in self.documents:
                    if (other["versionGroupId"] == doc["versionGroupId"] and other["id"] != doc_id
                            and other["status"] == "Published" and other["version"] < doc["version"]):
                        other["status"] = "Superseded"
            doc.update(changes)
            return doc

    # ------------------------------------------------------------ resolutions

    def list_resolutions(self, viewer: Viewer, *, meeting_id: str | None = None, status: str | None = None,
                         department: str | None = None, year: int | None = None, q: str = "") -> list[dict[str, Any]]:
        q = q.strip().lower()
        with self._lock:
            items = [r for r in self.resolutions if self._resolution_visible(r, viewer)]
        if meeting_id:
            items = [r for r in items if r["meetingId"] == meeting_id]
        if status:
            items = [r for r in items if r["status"] == status]
        if department:
            items = [r for r in items if r["department"] == department]
        if year:
            items = [r for r in items if self._resolution_year(r) == year]
        if q:
            items = [r for r in items if q in r["subject"].lower() or q in r["wording"].lower() or q in r["reference"].lower()]
        return sorted(items, key=lambda r: str(r["dateAdopted"] or "9999"), reverse=True)

    def _resolution_year(self, res: dict[str, Any]) -> int | None:
        if res["dateAdopted"]:
            return int(str(res["dateAdopted"])[:4])
        meeting = self._find(self.meetings, res["meetingId"])
        return int(str(meeting["date"])[:4]) if meeting else None

    def get_resolution(self, res_id: str, viewer: Viewer) -> dict[str, Any]:
        res = self._find(self.resolutions, res_id)
        if res is None or not self._resolution_visible(res, viewer):
            raise NotFound
        return res

    @writes("Added resolution")
    def add_resolution(self, data: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            meeting = self._find(self.meetings, data["meetingId"])
            if meeting is None:
                raise NotFound
            if data.get("agendaItemId"):
                item = self._find(self.agenda, data["agendaItemId"])
                if item is None or item["meetingId"] != meeting["id"]:
                    raise Conflict("The agenda item does not belong to the selected meeting.")
            self._check_not_confirmed(meeting["id"])
            self._check_movers(meeting, data.get("proposedBy"), data.get("secondedBy"))
            prefix = meeting["reference"].split("/", 1)[1]
            count = sum(1 for r in self.resolutions if r["meetingId"] == meeting["id"]) + 1
            recorded = data["recordStatus"] == "Recorded"
            res = {
                "id": new_id("r"),
                "reference": f"{prefix}/{count:02d}",
                "status": "Pending",
                "dateAdopted": str(meeting["date"]) if recorded else None,
                "progressNotes": [],
                "kind": "Resolution",
                "councilDecision": None,
                "councilMeetingId": None,
                **data,
                "targetDate": str(data["targetDate"]) if data.get("targetDate") else None,
            }
            self._check_recommendation(res, meeting)
            self.resolutions.append(res)
            if res["agendaItemId"]:
                item = self._find(self.agenda, res["agendaItemId"])
                if item is not None:
                    item["relatedResolutionIds"].append(res["id"])
            return res

    @writes("Changed resolution")
    def update_resolution(self, res_id: str, changes: dict[str, Any], author: str) -> dict[str, Any]:
        with self._lock:
            res = self._find(self.resolutions, res_id)
            if res is None:
                raise NotFound
            if changes.get("wording") is None:
                changes.pop("wording", None)
            elif changes["wording"] != res["wording"] and res["recordStatus"] == "Recorded":
                raise Conflict("The wording of a recorded decision cannot be changed.")
            if "proposedBy" in changes or "secondedBy" in changes:
                self._check_movers(self._find(self.meetings, res["meetingId"]), changes.get("proposedBy", res["proposedBy"]),
                                   changes.get("secondedBy", res["secondedBy"]), keep={res["proposedBy"], res["secondedBy"]})
            if any(changes.get(k, res[k]) != res[k] for k in ("proposedBy", "secondedBy")):
                self._check_not_confirmed(res["meetingId"])
            if changes.get("kind") is None:
                changes.pop("kind", None)
            elif changes["kind"] != res["kind"] and res["recordStatus"] == "Recorded":
                raise Conflict("A recorded decision cannot be changed.")
            home = self._find(self.meetings, res["meetingId"])
            if home and {"kind", "councilDecision", "councilMeetingId"} & changes.keys():
                self._check_recommendation({**res, **changes}, home)
            note = changes.pop("progressNote", None)
            if "targetDate" in changes and changes["targetDate"] is not None:
                changes["targetDate"] = str(changes["targetDate"])
            if changes.get("recordStatus") == "Recorded" and not res["dateAdopted"]:
                meeting = self._find(self.meetings, res["meetingId"])
                res["dateAdopted"] = str(meeting["date"]) if meeting else str(date.today())
            res.update(changes)
            if note:
                res["progressNotes"].append({"date": str(datetime.now(LUSAKA).date()), "note": note, "author": author})
            return res

    def _check_movers(self, meeting: dict[str, Any] | None, proposed_by: str | None, seconded_by: str | None,
                      keep: Collection[str | None] = ()) -> None:
        """Movers must be different councillors and, at a committee meeting, members who were present.
        Names already on the record (keep) are not checked again."""
        for councillor_id in (proposed_by, seconded_by):
            if not councillor_id or councillor_id in keep:
                continue
            councillor = self._find(self.councillors, councillor_id)
            if councillor is None:
                raise Conflict("Unknown councillor.")
            if meeting is None or meeting["type"] != "Committee Meeting":
                continue
            if not self._is_member(meeting, councillor_id):
                raise Conflict(f"{councillor['name']} is not a member of the {meeting['committee']}.")
            record = self._attendance_record(meeting["id"], councillor_id)
            if record is None or record["status"] != "Present":
                raise Conflict(f"{councillor['name']} is not marked present at this meeting.")
        if proposed_by and proposed_by == seconded_by:
            raise Conflict("The proposer and the seconder must be different councillors.")

    # ------------------------------------------------------------ minutes of committee meetings

    def _minutes_of(self, meeting_id: str) -> dict[str, Any] | None:
        return next((m for m in self.minutes if m["meetingId"] == meeting_id), None)

    def _minutes_seen_by(self, meeting: dict[str, Any], viewer: Viewer) -> dict[str, Any] | None:
        minutes = self._minutes_of(meeting["id"])
        if minutes is None or self.can_edit(viewer, meeting):
            return minutes
        return None if minutes["status"] == "Draft" or self.meeting_access(meeting, viewer)["locked"] else minutes

    def _check_not_confirmed(self, meeting_id: str) -> None:
        minutes = self._minutes_of(meeting_id)
        if minutes and minutes["status"] == "Confirmed":
            raise Conflict("The minutes of this meeting are confirmed and signed, so its record cannot be changed.")

    @writes("Wrote minutes")
    def save_minutes(self, meeting_id: str, viewer: Viewer, data: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            meeting = self.get_meeting(meeting_id, viewer)
            if meeting["type"] != "Committee Meeting":
                raise Conflict("Minutes are written here for committee meetings only.")
            self._check_not_confirmed(meeting_id)
            items = {a["id"] for a in self.agenda if a["meetingId"] == meeting_id}
            if data["itemNotes"].keys() - items:
                raise Conflict("An item of this meeting was removed. Open the minutes again.")
            minutes = self._minutes_of(meeting_id)
            if data["version"] != (minutes["version"] if minutes else 0):
                raise Conflict("Someone else has saved these minutes since you opened them. Copy your text, then open the minutes again.")
            if minutes is None:
                minutes = {"meetingId": meeting_id, "status": "Draft", "confirmedOn": None, "signedBy": None}
                self.minutes.append(minutes)
            minutes.update(data, version=data["version"] + 1, updatedAt=now_iso(), updatedBy=viewer["name"])
            return minutes

    @writes(lambda meeting_id, viewer, status, *_: {
        "Draft": "Took back minutes", "Circulated": "Sent minutes to members", "Confirmed": "Confirmed minutes"}[status])
    def set_minutes_status(self, meeting_id: str, viewer: Viewer, status: str, confirmed_on: str | None = None,
                           signed_by: str | None = None) -> dict[str, Any]:
        """Draft, then circulated to members, then confirmed and signed. Confirming records every resolution in them."""
        with self._lock:
            meeting = self.get_meeting(meeting_id, viewer)
            minutes = self._minutes_of(meeting_id)
            if minutes is None:
                raise Conflict("Write the minutes first.")
            self._check_not_confirmed(meeting_id)
            if status == "Confirmed":
                if minutes["status"] != "Circulated":
                    raise Conflict("Send the minutes to members before they are confirmed.")
                if not str(meeting["date"]) <= str(confirmed_on) <= str(now_local().date()):
                    raise Conflict("The date of confirmation must be between the meeting and today.")
                minutes.update(confirmedOn=str(confirmed_on), signedBy=(signed_by or "").strip())
                for res in self.resolutions:
                    if res["meetingId"] == meeting_id and res["recordStatus"] == "Draft":
                        res.update(recordStatus="Recorded", dateAdopted=res["dateAdopted"] or str(meeting["date"]))
            minutes.update(status=status, version=minutes["version"] + 1, updatedAt=now_iso(), updatedBy=viewer["name"])
            return minutes

    def list_minutes(self, viewer: Viewer) -> list[dict[str, Any]]:
        """For the clerk's list of work."""
        return [m for m in self.minutes if self.can_edit(viewer, self._find(self.meetings, m["meetingId"]))]

    def _check_recommendation(self, res: dict[str, Any], meeting: dict[str, Any]) -> None:
        if res["kind"] == "Recommendation":
            if meeting["type"] != "Committee Meeting":
                raise Conflict("Only a committee makes recommendations to Council.")
        elif res["councilDecision"] or res["councilMeetingId"]:
            raise Conflict("Council's decision is recorded on recommendations only.")
        if res["councilDecision"] and not res["councilMeetingId"]:
            raise Conflict("Choose the Council meeting that decided on it.")
        if res["councilMeetingId"]:
            council = self._find(self.meetings, res["councilMeetingId"])
            if council is None or council["type"] not in COUNCIL_MEETINGS or str(council["date"]) < str(meeting["date"]):
                raise Conflict("Choose a Council meeting held on or after the committee's meeting.")

    # ------------------------------------------------------------ committees and councillors (Settings, ICT only)

    def _committee_named(self, name: str | None) -> dict[str, Any] | None:
        if not name:
            return None
        found = next((c for c in self.committees if c["name"] == name), None)
        if found is None:
            raise Conflict("There is no such committee. It may have been renamed.")
        return found

    def _committee(self, code: str) -> dict[str, Any]:
        found = next((c for c in self.committees if c["code"] == code), None)
        if found is None:
            raise NotFound
        return found

    def _check_committee_name(self, name: str, own: dict[str, Any] | None = None) -> None:
        if any(c is not own and c["name"].casefold() == name.casefold() for c in self.committees):
            raise Conflict("There is already a committee with this name.")

    def _seat_members(self, committee: str, members: list[dict[str, str]]) -> None:
        roles = {m["councillorId"]: m["role"] for m in members}
        if roles.keys() - {c["id"] for c in self.councillors}:
            raise Conflict("Unknown councillor.")
        for councillor in self.councillors:
            seats, role = councillor["committees"], roles.get(councillor["id"])
            seat = next((s for s in seats if s["name"] == committee), None)
            if seat and role:
                seat["role"] = role
            elif seat:
                seats.remove(seat)
            elif role:
                seats.append({"name": committee, "role": role})

    def council(self) -> dict[str, str]:
        """The type is part of the name, as in "Mansa Municipal Council", so the two can never disagree."""
        return {"name": self.council_name, "type": self.council_name.split()[-2]}

    @writes("Changed council type")
    def set_council_type(self, council_type: str) -> dict[str, str]:
        with self._lock:
            place = self.council_name.rsplit(" ", 2)[0]
            self.council_name = f"{place} {council_type} Council"
            return {"id": self.council_name, **self.council()}

    @writes("Added committee")
    def add_committee(self, code: str, name: str, kind: str, members: list[dict[str, str]]) -> dict[str, Any]:
        with self._lock:
            if code in MEETING_CODES.values() or any(c["code"] == code for c in self.committees):
                raise Conflict(f"The code {code} is already used. Choose another.")
            self._check_committee_name(name)
            self._seat_members(name, members)
            committee = {"name": name, "code": code, "kind": kind}
            self.committees.append(committee)
            return committee

    @writes("Changed committee")
    def update_committee(self, code: str, name: str, kind: str, members: list[dict[str, str]]) -> dict[str, Any]:
        """A new name also goes on the committee's meetings, past ones too, so its archive stays together."""
        with self._lock:
            committee = self._committee(code)
            self._check_committee_name(name, own=committee)
            old = committee["name"]
            self._seat_members(old, members)
            for record, key in [*((m, "committee") for m in self.meetings),
                                *((seat, "name") for c in self.councillors for seat in c["committees"])]:
                if record.get(key) == old:
                    record[key] = name
            committee.update(name=name, kind=kind)
            return committee

    @writes("Removed committee")
    def remove_committee(self, code: str) -> dict[str, Any]:
        with self._lock:
            committee = self._committee(code)
            if any(m.get("committee") == committee["name"] for m in self.meetings):
                raise Conflict("This committee has meetings on record, so it cannot be removed.")
            self._seat_members(committee["name"], [])
            self.committees.remove(committee)
            return {"id": committee["name"]}  # what the activity log names, now that the committee is gone

    def _check_councillor_name(self, name: str, own: dict[str, Any] | None = None) -> None:
        if any(c is not own and c["name"].casefold() == name.casefold() for c in self.councillors):
            raise Conflict("There is already a councillor with this name.")

    @writes("Added councillor")
    def add_councillor(self, name: str, ward: str | None, pr_category: str | None) -> dict[str, Any]:
        with self._lock:
            self._check_councillor_name(name)
            councillor = {"id": new_id("c"), "name": name, "ward": ward, "prCategory": pr_category, "committees": []}
            self.councillors.append(councillor)
            return councillor

    @writes("Changed councillor")
    def update_councillor(self, councillor_id: str, name: str, ward: str | None, pr_category: str | None) -> dict[str, Any]:
        with self._lock:
            councillor = self._find(self.councillors, councillor_id)
            if councillor is None:
                raise NotFound
            self._check_councillor_name(name, own=councillor)
            councillor.update(name=name, ward=ward, prCategory=pr_category)
            for user in self.demo_users:
                if user["councillorId"] == councillor_id:
                    user.update(name=name, title=f"Councillor, {seat_label(councillor)}")
            return councillor

    @staticmethod
    def _councillor_view(councillor: dict[str, Any], viewer: Viewer) -> dict[str, Any]:
        """Everyone sees who was elected by proportional representation, but not in which category."""
        return councillor if _sees_private(councillor["id"], viewer) else {**councillor, "prCategory": None}

    def list_councillors(self, viewer: Viewer) -> list[dict[str, Any]]:
        with self._lock:
            return copy.deepcopy([self._councillor_view(c, viewer) for c in self.councillors])

    def councillor_profile(self, councillor_id: str, viewer: Viewer) -> dict[str, Any]:
        with self._lock:
            councillor = self._find(self.councillors, councillor_id)
            if councillor is None:
                raise NotFound
            visible = self.list_resolutions(viewer)
            attended = {
                meeting_id for meeting_id, records in self.attendance.items()
                if any(r["councillorId"] == councillor_id and r["status"] == "Present" for r in records)
            }
            return copy.deepcopy({
                "councillor": self._councillor_view(councillor, viewer),
                "equipment": [e for e in self.equipment if e["councillorId"] == councillor_id]
                if _sees_private(councillor_id, viewer) else None,
                "proposed": [r for r in visible if r["proposedBy"] == councillor_id],
                "seconded": [r for r in visible if r["secondedBy"] == councillor_id],
                "decisions": [r for r in visible if r["recordStatus"] == "Recorded" and r["meetingId"] in attended],
            })

    # ------------------------------------------------------------ council equipment (Settings, ICT only)

    def list_equipment(self) -> list[dict[str, Any]]:
        with self._lock:
            return copy.deepcopy(self.equipment)

    def _check_equipment(self, fields: dict[str, Any], own: dict[str, Any] | None = None) -> None:
        holder = self._find(self.councillors, fields["councillorId"])
        if holder is None:
            raise Conflict("Unknown councillor.")
        serial = fields["serialNumber"].casefold()
        if not serial or fields["returnedOn"]:
            return
        for other in self.equipment:
            if other is not own and not other["returnedOn"] and other["serialNumber"].casefold() == serial:
                name = self._find(self.councillors, other["councillorId"])["name"]
                raise Conflict(f"{name} still has the item with this serial number. Record its return first.")

    @writes("Gave equipment")
    def add_equipment(self, fields: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            self._check_equipment(fields)
            item = {"id": new_id("e"), **fields}
            self.equipment.append(item)
            return item

    @writes("Changed equipment")
    def update_equipment(self, equipment_id: str, fields: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            item = self._find(self.equipment, equipment_id)
            if item is None:
                raise NotFound
            self._check_equipment(fields, own=item)
            item.update(fields)
            return item

    @writes("Removed equipment")
    def remove_equipment(self, equipment_id: str) -> dict[str, Any]:
        """For entries made by mistake. Equipment that came back keeps its record, with the return date."""
        with self._lock:
            item = self._find(self.equipment, equipment_id)
            if item is None:
                raise NotFound
            self.equipment.remove(item)
            return {"id": item["name"]}  # what the activity log names, now that the item is gone

    # ------------------------------------------------------------ attendance and search

    def get_attendance(self, meeting_id: str, viewer: Viewer) -> list[dict[str, Any]]:
        meeting = self.get_meeting(meeting_id, viewer)
        with self._lock:
            records = copy.deepcopy(self.attendance.get(
                meeting_id, [{"councillorId": c["id"], "status": "Not yet recorded"} for c in self.councillors]))
        if not self.can_edit(viewer, meeting):
            # Everyone sees who signed and when; the signature itself only its owner and the Secretariat.
            for record in records:
                if record["councillorId"] != viewer.get("councillorId"):
                    record.pop("signature", None)
        return records

    def attendance_register(self, meeting_id: str) -> list[dict[str, Any]]:
        """Who attended, with contact details from their accounts. For the Secretary and Admin only."""
        records = {r["councillorId"]: r for r in self.get_attendance(meeting_id, SYSTEM)}
        return [
            {
                "councillorId": c["id"], "name": c["name"], "ward": c["ward"],
                "phone": None, "email": None, **self.councillor_contacts.get(c["id"], {}),
                "signedAt": records[c["id"]].get("signedAt"), "signature": records[c["id"]].get("signature"),
            }
            for c in self.councillors
            if records.get(c["id"], {}).get("status") == "Present"
        ]

    @writes("Recorded attendance")
    def set_attendance(self, meeting_id: str, records: list[dict[str, str]]) -> list[dict[str, Any]]:
        with self._lock:
            self._check_not_confirmed(meeting_id)
            if self._find(self.meetings, meeting_id) is None:
                raise NotFound
            known = {c["id"] for c in self.councillors}
            if any(r["councillorId"] not in known for r in records):
                raise Conflict("Unknown councillor in attendance list.")
            current = {r["councillorId"]: r for r in self.get_attendance(meeting_id, SYSTEM)}
            for record in records:
                previous = current.get(record["councillorId"], {})
                # A signature stands only while its owner is marked present.
                signed = {k: previous[k] for k in ("signedAt", "signature") if k in previous} if record["status"] == "Present" else {}
                current[record["councillorId"]] = {**record, **signed}
            self.attendance[meeting_id] = list(current.values())
            return copy.deepcopy(self.attendance[meeting_id])

    def search(self, viewer: Viewer, q: str, limit: int = 50) -> list[dict[str, Any]]:
        """Metadata search only: titles, categories, departments, agenda text and resolution wording.
        It does not read the text inside PDF files."""
        q = q.strip().lower()
        if not q:
            return []
        hits: list[dict[str, Any]] = []
        for m in self.list_meetings(viewer, q=q):
            hits.append({"kind": "meeting", "id": m["id"], "title": m["title"], "subtitle": f"{m['type']} · {m['reference']}",
                         "meetingId": m["id"], "date": m["date"]})
        for d in self.list_documents(viewer, q=q):
            hits.append({"kind": "document", "id": d["id"], "title": d["title"], "subtitle": f"{d['category']} · v{d['version']}",
                         "meetingId": d["meetingId"], "date": str(d["uploadedAt"])[:10]})
        with self._lock:
            agenda = [a for a in self.agenda if self._agenda_visible(a, viewer)
                      and (q in a["title"].lower() or q in a["description"].lower() or q in a["department"].lower())]
        for a in agenda:
            meeting = self._find(self.meetings, a["meetingId"])
            if meeting is None:
                continue
            hits.append({"kind": "agenda", "id": a["id"], "title": f"Item {a['number']}: {a['title']}",
                         "subtitle": meeting["title"], "meetingId": a["meetingId"], "date": meeting["date"]})
        for r in self.list_resolutions(viewer, q=q):
            hits.append({"kind": "resolution", "id": r["id"], "title": r["subject"], "subtitle": f"Resolution {r['reference']} · {r['status']}",
                         "meetingId": r["meetingId"], "date": r["dateAdopted"]})
        return hits[:limit]

    def counts(self) -> dict[str, int]:
        with self._lock:
            return {
                "meetings": len(self.meetings),
                "agendaItems": len(self.agenda),
                "documents": len(self.documents),
                "resolutions": len(self.resolutions),
                "councillors": len(self.councillors),
            }


def sample_records() -> dict[str, Any]:
    data = copy.deepcopy(seed_module.seed())
    data["fileKeys"] = {}
    for doc in data["documents"]:
        path = SAMPLE_FILES / doc["fileName"]
        doc["sizeBytes"] = path.stat().st_size if path.exists() else 0
        data["fileKeys"][doc["id"]] = f"{SAMPLE_PREFIX}{doc['fileName']}"
    return data
