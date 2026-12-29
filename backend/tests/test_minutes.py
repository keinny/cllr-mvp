"""Minutes of committee meetings, and what a committee clerk may do."""

from __future__ import annotations

import pytest

from tests.conftest import ADMIN, COUNCILLOR, MANAGEMENT, SECRETARY

CLERK = "clerk-olive"
API = "/api/v1"
AUD = f"{API}/meetings/m-2026-11-aud"
FULL = f"{API}/meetings/m-2026-12-fc"
TEXT = {"openedAt": "09:00", "closedAt": "10:30", "inAttendance": "Chief Internal Auditor", "opening": "The Chairperson opened the meeting.",
        "itemNotes": {"m-2026-11-aud-a01": "The audit report was presented."}, "version": 0}
CONFIRM = {"status": "Confirmed", "confirmedOn": "2026-12-10", "signedBy": "Cllr. Silver, Chairperson"}


def recommendation(**changes: object) -> dict[str, object]:
    return {"meetingId": "m-2026-11-aud", "agendaItemId": "m-2026-11-aud-a01", "subject": "Audit report", "wording": "That the report be adopted.",
            "department": "Finance", "kind": "Recommendation", "proposedBy": "c09", "secondedBy": "c10", **changes}


def test_from_draft_to_signed_minutes(login) -> None:
    client = login(CLERK)
    minutes = client.put(f"{AUD}/minutes", json=TEXT).json()
    assert minutes["status"] == "Draft" and minutes["version"] == 1 and minutes["updatedBy"] == "Ms. Olive"
    made = client.post(f"{API}/resolutions", json=recommendation()).json()
    assert made["recordStatus"] == "Draft" and made["kind"] == "Recommendation"
    assert login(COUNCILLOR).get(AUD).json()["minutes"] is None  # still being written

    client = login(CLERK)
    assert client.put(f"{AUD}/minutes/status", json=CONFIRM).status_code == 409  # members have not seen them
    assert client.put(f"{AUD}/minutes/status", json={"status": "Circulated"}).json()["minutes"]["status"] == "Circulated"
    assert login(COUNCILLOR).get(AUD).json()["minutes"]["opening"] == TEXT["opening"]

    client = login(CLERK)
    assert client.put(f"{AUD}/minutes/status", json={"status": "Confirmed"}).status_code == 422
    assert client.put(f"{AUD}/minutes/status", json={**CONFIRM, "confirmedOn": "2026-11-01"}).status_code == 409
    detail = client.put(f"{AUD}/minutes/status", json=CONFIRM).json()
    assert detail["minutes"]["signedBy"] == "Cllr. Silver, Chairperson"
    recorded = next(r for r in detail["resolutions"] if r["id"] == made["id"])
    assert recorded["recordStatus"] == "Recorded" and recorded["dateAdopted"] == "2026-11-26"


def test_confirmed_minutes_close_the_record(login) -> None:
    client = login(SECRETARY)
    url = f"{API}/meetings/m-2026-11-hrm"
    item = {"title": "Late item", "department": "Finance"}
    assert client.put(f"{url}/minutes", json={**TEXT, "itemNotes": {}, "version": 1}).status_code == 409
    assert client.put(f"{url}/minutes/status", json={"status": "Draft"}).status_code == 409
    assert client.post(f"{url}/agenda", json=item).status_code == 409
    assert client.put(f"{url}/attendance", json={"records": [{"councillorId": "c04", "status": "Absent"}]}).status_code == 409
    assert client.post(f"{API}/resolutions", json=recommendation(meetingId="m-2026-11-hrm", agendaItemId=None, proposedBy=None, secondedBy=None)).status_code == 409
    res = f"{API}/resolutions/r-2026-11-hrm-01"
    assert client.patch(res, json={"proposedBy": None}).status_code == 409
    # Council's decision comes later, so it can still be written down.
    adopted = client.patch(res, json={"councilDecision": "Adopted", "councilMeetingId": "m-2026-12-fc"})
    assert adopted.status_code == 200 and adopted.json()["councilDecision"] == "Adopted"


def test_two_people_cannot_overwrite_each_other(login) -> None:
    client = login(CLERK)
    client.put(f"{AUD}/minutes", json=TEXT)
    assert client.put(f"{AUD}/minutes", json={**TEXT, "opening": "Another text"}).status_code == 409
    assert client.put(f"{AUD}/minutes", json={**TEXT, "version": 1, "opening": "Another text"}).json()["version"] == 2


def test_an_item_that_is_removed_takes_its_notes_along(login) -> None:
    client = login(CLERK)
    client.put(f"{AUD}/minutes", json=TEXT)
    assert client.delete(f"{AUD}/agenda/m-2026-11-aud-a01").status_code == 204
    assert client.get(AUD).json()["minutes"]["itemNotes"] == {}
    assert client.put(f"{AUD}/minutes", json={**TEXT, "version": 2}).status_code == 409


@pytest.mark.parametrize("change", [
    {"councilDecision": "Adopted"},  # by which meeting?
    {"councilMeetingId": "m-2026-10-fc"},  # before the committee met
    {"councilMeetingId": "m-2026-11-aud"},  # not a Council meeting
    {"kind": "Resolution"},  # it is recorded
])
def test_councils_decision_must_make_sense(login, change) -> None:
    assert login(CLERK).patch(f"{API}/resolutions/r-2026-11-cds-01", json=change).status_code == 409


def test_only_recommendations_go_to_council(login) -> None:
    client = login(CLERK)
    decided = {"councilDecision": "Adopted", "councilMeetingId": "m-2026-12-fc"}
    assert client.patch(f"{API}/resolutions/r-2026-11-aud-01", json=decided).status_code == 409
    full = recommendation(meetingId="m-2026-12-fc", agendaItemId=None, proposedBy=None, secondedBy=None)
    assert login(SECRETARY).post(f"{API}/resolutions", json=full).status_code == 409


def test_a_clerk_works_on_committee_meetings_only(login) -> None:
    client = login(CLERK)
    pdf = {"file": ("minutes.pdf", b"%PDF-1.4\n% sample\n", "application/pdf")}
    form = {"title": "Minutes", "category": "Draft minutes", "status": "Published", "meetingId": "m-2026-11-aud"}
    made = client.post(f"{API}/documents/upload", data=form, files=pdf)
    assert made.status_code == 201, made.text
    assert client.patch(f"{API}/documents/{made.json()['id']}", json={"status": "Archived"}).status_code == 200
    for refused in ({"category": "Budget"}, {"meetingId": "m-2026-12-fc"}, {"meetingId": ""}, {"replacesId": "d-hrm-agenda"}):
        assert client.post(f"{API}/documents/upload", data={**form, **refused}, files=pdf).status_code == 403, refused
    assert client.patch(f"{API}/documents/d-hrm-agenda", json={"status": "Draft"}).status_code == 403
    item = {"title": "Extra", "department": "Finance"}
    assert client.post(f"{AUD}/agenda", json=item).status_code == 201
    assert client.post(f"{FULL}/agenda", json=item).status_code == 403
    assert client.put(f"{FULL}/attendance", json={"records": []}).status_code == 403
    assert client.get(f"{FULL}/register").status_code == 403
    assert client.get(f"{AUD}/register").status_code == 200
    assert client.patch(f"{API}/resolutions/r-2026-10-01", json={"status": "Completed"}).status_code == 403
    assert client.get(f"{API}/meetings/m-2026-12-mgmt").status_code == 404  # a draft that is not a committee's
    assert client.patch(AUD, json={"title": "X"}).status_code == 403
    assert client.post(f"{API}/committees", json={}).status_code == 403
    assert client.get(f"{API}/admin/activity").status_code == 403


@pytest.mark.parametrize("user", [COUNCILLOR, MANAGEMENT])
def test_others_read_minutes_but_do_not_write_them(login, user) -> None:
    client = login(user)
    assert client.get(f"{API}/minutes").status_code == 403
    assert client.put(f"{AUD}/minutes", json=TEXT).status_code == 403
    assert client.put(f"{AUD}/minutes/status", json={"status": "Circulated"}).status_code == 403


def test_the_clerks_list_and_the_activity_log(login, services) -> None:
    client = login(ADMIN)
    client.put(f"{AUD}/minutes", json=TEXT)
    client.put(f"{AUD}/minutes/status", json={"status": "Circulated"})
    assert {m["meetingId"] for m in client.get(f"{API}/minutes").json()} == {"m-2026-12-fgp", "m-2026-11-hrm", "m-2026-11-aud"}
    assert [e["action"] for e in services.records.activity(2)] == ["Sent minutes to members", "Wrote minutes"]
