"""In-memory data store (the MVP has no database, by design).

All records live in Python lists and reset when the process restarts. Every
read and write goes through this class, so swapping it for a database-backed
repository later does not touch the API routes.

Visibility rule (enforced here, server side): councillors and management only
see published material. Draft meetings, draft agenda items and unpublished
documents are visible to the Council Secretary and the System Administrator.
"""

from __future__ import annotations

import copy
import threading
import uuid
from datetime import date, datetime
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

from app.sample_data import seed as seed_module
from app.schemas.models import COMMITTEES

LUSAKA = ZoneInfo("Africa/Lusaka")
SAMPLE_FILES = Path(seed_module.__file__).resolve().parent / "files"

EDITOR_ROLES = {"secretary", "admin"}
HIDDEN_MEETING_STATUSES = {"Draft", "Awaiting approval"}
VISIBLE_DOC_STATUSES = {"Published", "Superseded", "Archived"}


def now_iso() -> str:
    return datetime.now(LUSAKA).isoformat(timespec="seconds")


def new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:10]}"


class NotFound(Exception):
    pass


class Conflict(Exception):
    pass


COMMITTEE_CODES = {name: code for name, code, _ in COMMITTEES}


class Store:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        data = copy.deepcopy(seed_module.seed())
        self.council_name: str = data["councilName"]
        self.demo_users: list[dict[str, Any]] = data["demoUsers"]
        self.councillors: list[dict[str, Any]] = data["councillors"]
        self.meetings: list[dict[str, Any]] = data["meetings"]
        self.agenda: list[dict[str, Any]] = data["agenda"]
        self.documents: list[dict[str, Any]] = data["documents"]
        self.resolutions: list[dict[str, Any]] = data["resolutions"]
        self.attendance: dict[str, list[dict[str, str]]] = data["attendance"]
        self.announcements: list[dict[str, Any]] = data["announcements"]
        # Where each document's bytes live on disk (never exposed to clients).
        self.file_paths: dict[str, Path] = {}
        for doc in self.documents:
            path = SAMPLE_FILES / doc["fileName"]
            self.file_paths[doc["id"]] = path
            doc["sizeBytes"] = path.stat().st_size if path.exists() else 0

    # ------------------------------------------------------------ helpers

    @staticmethod
    def can_edit(role: str) -> bool:
        return role in EDITOR_ROLES

    def _meeting_visible(self, meeting: dict[str, Any], role: str) -> bool:
        return self.can_edit(role) or meeting["status"] not in HIDDEN_MEETING_STATUSES

    def _doc_visible(self, doc: dict[str, Any], role: str) -> bool:
        if self.can_edit(role):
            return True
        if doc["status"] not in VISIBLE_DOC_STATUSES:
            return False
        if doc["meetingId"]:
            meeting = self._find(self.meetings, doc["meetingId"])
            return meeting is not None and self._meeting_visible(meeting, role)
        return True

    def _agenda_visible(self, item: dict[str, Any], role: str) -> bool:
        return self.can_edit(role) or item["status"] != "Draft"

    def _resolution_visible(self, res: dict[str, Any], role: str) -> bool:
        meeting = self._find(self.meetings, res["meetingId"])
        return meeting is not None and self._meeting_visible(meeting, role)

    @staticmethod
    def _find(items: list[dict[str, Any]], item_id: str) -> dict[str, Any] | None:
        return next((i for i in items if i["id"] == item_id), None)

    # ------------------------------------------------------------ users

    def get_demo_user(self, user_id: str) -> dict[str, Any] | None:
        return self._find(self.demo_users, user_id)

    # ------------------------------------------------------------ meetings

    def list_meetings(self, role: str, *, q: str = "", type_: str | None = None, year: int | None = None,
                      status: str | None = None, committee: str | None = None) -> list[dict[str, Any]]:
        q = q.strip().lower()
        with self._lock:
            result = [m for m in self.meetings if self._meeting_visible(m, role)]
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

    def get_meeting(self, meeting_id: str, role: str) -> dict[str, Any]:
        meeting = self._find(self.meetings, meeting_id)
        if meeting is None or not self._meeting_visible(meeting, role):
            raise NotFound  # 404, not 403, so hidden drafts are not revealed
        return meeting

    def meeting_detail(self, meeting_id: str, role: str) -> dict[str, Any]:
        meeting = self.get_meeting(meeting_id, role)
        return {
            "meeting": meeting,
            "agenda": self.list_agenda(meeting_id, role),
            "documents": self.list_documents(role, meeting_id=meeting_id, include_superseded=True),
            "resolutions": self.list_resolutions(role, meeting_id=meeting_id),
            "attendance": self.get_attendance(meeting_id, role),
        }

    def create_meeting(self, data: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            year = str(data["date"])[:4]
            prefix = {
                "Full Council Meeting": "FC", "Ordinary Council Meeting": "FC", "Special Council Meeting": "SP",
                "Committee Meeting": "CM", "Management Meeting": "MGT",
            }[data["type"]]
            prefix = COMMITTEE_CODES.get(data.get("committee") or "", prefix)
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

    def update_meeting(self, meeting_id: str, changes: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            meeting = self._find(self.meetings, meeting_id)
            if meeting is None:
                raise NotFound
            new_type = changes.get("type", meeting["type"])
            if new_type != "Committee Meeting":
                changes["committee"] = None  # only committee meetings belong to a committee
            for key, value in changes.items():
                meeting[key] = str(value) if key == "date" else value
            meeting["updatedAt"] = now_iso()
            return meeting

    # ------------------------------------------------------------ agenda

    def list_agenda(self, meeting_id: str, role: str) -> list[dict[str, Any]]:
        self.get_meeting(meeting_id, role)
        with self._lock:
            items = [a for a in self.agenda if a["meetingId"] == meeting_id and self._agenda_visible(a, role)]
        return sorted(items, key=lambda a: a["number"])

    def add_agenda_item(self, meeting_id: str, data: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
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

    def update_agenda_item(self, meeting_id: str, item_id: str, changes: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            item = self._find(self.agenda, item_id)
            if item is None or item["meetingId"] != meeting_id:
                raise NotFound
            item.update(changes)
            return item

    def delete_agenda_item(self, meeting_id: str, item_id: str) -> None:
        with self._lock:
            item = self._find(self.agenda, item_id)
            if item is None or item["meetingId"] != meeting_id:
                raise NotFound
            self.agenda.remove(item)
            # Papers stay with the meeting; they are just no longer tied to the item.
            for doc in self.documents:
                if doc["agendaItemId"] == item_id:
                    doc["agendaItemId"] = None
            self._renumber(meeting_id, [a["id"] for a in sorted(
                (a for a in self.agenda if a["meetingId"] == meeting_id), key=lambda a: a["number"])])

    def reorder_agenda(self, meeting_id: str, item_ids: list[str]) -> list[dict[str, Any]]:
        with self._lock:
            if self._find(self.meetings, meeting_id) is None:
                raise NotFound
            current = {a["id"] for a in self.agenda if a["meetingId"] == meeting_id}
            if set(item_ids) != current or len(item_ids) != len(current):
                raise Conflict("The new order must list every agenda item of the meeting exactly once.")
            self._renumber(meeting_id, item_ids)
        return self.list_agenda(meeting_id, "secretary")

    def _renumber(self, meeting_id: str, item_ids: list[str]) -> None:
        for number, item_id in enumerate(item_ids, start=1):
            item = self._find(self.agenda, item_id)
            if item is not None and item["meetingId"] == meeting_id:
                item["number"] = number

    # ------------------------------------------------------------ documents

    def list_documents(self, role: str, *, meeting_id: str | None = None, category: str | None = None,
                       status: str | None = None, q: str = "", year: int | None = None,
                       department: str | None = None, include_superseded: bool = False) -> list[dict[str, Any]]:
        q = q.strip().lower()
        with self._lock:
            docs = [d for d in self.documents if self._doc_visible(d, role)]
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

    def get_document(self, doc_id: str, role: str) -> dict[str, Any]:
        doc = self._find(self.documents, doc_id)
        if doc is None or not self._doc_visible(doc, role):
            raise NotFound
        return doc

    def document_versions(self, doc_id: str, role: str) -> list[dict[str, Any]]:
        doc = self.get_document(doc_id, role)
        with self._lock:
            versions = [d for d in self.documents if d["versionGroupId"] == doc["versionGroupId"] and self._doc_visible(d, role)]
        return sorted(versions, key=lambda d: d["version"], reverse=True)

    def file_path(self, doc_id: str) -> Path:
        return self.file_paths[doc_id]

    def add_document(self, meta: dict[str, Any], path: Path, replaces_id: str | None) -> dict[str, Any]:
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
            self.file_paths[doc_id] = path
            return doc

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

    def list_resolutions(self, role: str, *, meeting_id: str | None = None, status: str | None = None,
                         department: str | None = None, year: int | None = None, q: str = "") -> list[dict[str, Any]]:
        q = q.strip().lower()
        with self._lock:
            items = [r for r in self.resolutions if self._resolution_visible(r, role)]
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

    def get_resolution(self, res_id: str, role: str) -> dict[str, Any]:
        res = self._find(self.resolutions, res_id)
        if res is None or not self._resolution_visible(res, role):
            raise NotFound
        return res

    def add_resolution(self, data: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            meeting = self._find(self.meetings, data["meetingId"])
            if meeting is None:
                raise NotFound
            if data.get("agendaItemId"):
                item = self._find(self.agenda, data["agendaItemId"])
                if item is None or item["meetingId"] != meeting["id"]:
                    raise Conflict("The agenda item does not belong to the selected meeting.")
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
                **data,
                "targetDate": str(data["targetDate"]) if data.get("targetDate") else None,
            }
            self.resolutions.append(res)
            if res["agendaItemId"]:
                item = self._find(self.agenda, res["agendaItemId"])
                if item is not None:
                    item["relatedResolutionIds"].append(res["id"])
            return res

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
                self._check_movers(self._find(self.meetings, res["meetingId"]), changes.get("proposedBy", res["proposedBy"]), changes.get("secondedBy", res["secondedBy"]))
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

    def _check_movers(self, meeting: dict[str, Any] | None, proposed_by: str | None, seconded_by: str | None) -> None:
        """Movers must be different councillors and, at a committee meeting, members of that committee."""
        committee = meeting["committee"] if meeting else None
        for councillor_id in (proposed_by, seconded_by):
            if not councillor_id:
                continue
            councillor = self._find(self.councillors, councillor_id)
            if councillor is None:
                raise Conflict("Unknown councillor.")
            if committee and all(seat["name"] != committee for seat in councillor["committees"]):
                raise Conflict(f"{councillor['name']} is not a member of the {committee}.")
        if proposed_by and proposed_by == seconded_by:
            raise Conflict("The proposer and the seconder must be different councillors.")

    def councillor_profile(self, councillor_id: str, role: str) -> dict[str, Any]:
        with self._lock:
            councillor = self._find(self.councillors, councillor_id)
            if councillor is None:
                raise NotFound
            visible = self.list_resolutions(role)
            attended = {
                meeting_id for meeting_id, records in self.attendance.items()
                if any(r["councillorId"] == councillor_id and r["status"] == "Present" for r in records)
            }
            return copy.deepcopy({
                "councillor": councillor,
                "proposed": [r for r in visible if r["proposedBy"] == councillor_id],
                "seconded": [r for r in visible if r["secondedBy"] == councillor_id],
                "decisions": [r for r in visible if r["recordStatus"] == "Recorded" and r["meetingId"] in attended],
            })

    # ------------------------------------------------------------ attendance and search

    def get_attendance(self, meeting_id: str, role: str) -> list[dict[str, str]]:
        self.get_meeting(meeting_id, role)
        with self._lock:
            return copy.deepcopy(self.attendance.get(
                meeting_id, [{"councillorId": c["id"], "status": "Not yet recorded"} for c in self.councillors]))

    def set_attendance(self, meeting_id: str, records: list[dict[str, str]]) -> list[dict[str, str]]:
        with self._lock:
            if self._find(self.meetings, meeting_id) is None:
                raise NotFound
            known = {c["id"] for c in self.councillors}
            if any(r["councillorId"] not in known for r in records):
                raise Conflict("Unknown councillor in attendance list.")
            current = {r["councillorId"]: r for r in self.get_attendance(meeting_id, "secretary")}
            for record in records:
                current[record["councillorId"]] = record
            self.attendance[meeting_id] = list(current.values())
            return copy.deepcopy(self.attendance[meeting_id])

    def search(self, role: str, q: str, limit: int = 50) -> list[dict[str, Any]]:
        """Metadata search only: titles, categories, departments, agenda text and resolution wording.
        It does not read the text inside PDF files."""
        q = q.strip().lower()
        if not q:
            return []
        hits: list[dict[str, Any]] = []
        for m in self.list_meetings(role, q=q):
            hits.append({"kind": "meeting", "id": m["id"], "title": m["title"], "subtitle": f"{m['type']} · {m['reference']}",
                         "meetingId": m["id"], "date": m["date"]})
        for d in self.list_documents(role, q=q):
            hits.append({"kind": "document", "id": d["id"], "title": d["title"], "subtitle": f"{d['category']} · v{d['version']}",
                         "meetingId": d["meetingId"], "date": str(d["uploadedAt"])[:10]})
        with self._lock:
            agenda = [a for a in self.agenda if self._agenda_visible(a, role)
                      and (q in a["title"].lower() or q in a["description"].lower() or q in a["department"].lower())]
        for a in agenda:
            meeting = self._find(self.meetings, a["meetingId"])
            if meeting is None or not self._meeting_visible(meeting, role):
                continue
            hits.append({"kind": "agenda", "id": a["id"], "title": f"Item {a['number']}: {a['title']}",
                         "subtitle": meeting["title"], "meetingId": a["meetingId"], "date": meeting["date"]})
        for r in self.list_resolutions(role, q=q):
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


_store: Store | None = None


def get_store() -> Store:
    global _store
    if _store is None:
        _store = Store()
    return _store


def reset_store() -> Store:
    """Used by tests to start each test from the seed data."""
    global _store
    _store = Store()
    return _store
