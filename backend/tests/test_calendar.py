"""The Council Calendar: committee clerks and ICT set up meetings and events, everyone else reads."""

from __future__ import annotations

import pytest

from tests.conftest import ADMIN, COUNCILLOR, MANAGEMENT, SECRETARY

CLERK = "clerk-olive"
API = "/api/v1"
MEETING = {"title": "First Quarter Council Meeting", "type": "Full Council Meeting", "date": "2027-03-18", "startTime": "09:00", "venue": "Council Chamber"}
EVENT = {"title": " Budget consultation ", "kind": "Council event", "startDate": "2027-02-03", "startTime": "10:00", "endTime": "12:00", "venue": "Civic Centre"}
MGMT = f"{API}/meetings/m-2026-12-mgmt"  # a draft
CDFC = f"{API}/meetings/m-2027-01-cdf"  # published


@pytest.mark.parametrize("user", [CLERK, ADMIN])
def test_clerks_and_ict_set_up_meetings_of_any_kind(login, user) -> None:
    client = login(user)
    made = client.post(f"{API}/meetings", json=MEETING).json()
    url = f"{API}/meetings/{made['id']}"
    assert login(COUNCILLOR).get(url).status_code == 404  # still a draft
    client = login(user)
    assert client.patch(url, json={"date": "2027-03-25", "venue": "Town Hall"}).json()["date"] == "2027-03-25"
    assert client.patch(url, json={"status": "Published"}).status_code == 200
    assert login(COUNCILLOR).get(url).json()["meeting"]["venue"] == "Town Hall"


@pytest.mark.parametrize("user", [COUNCILLOR, SECRETARY, MANAGEMENT])
def test_nobody_else_sets_up_meetings_or_events(login, user) -> None:
    client = login(user)
    assert client.post(f"{API}/meetings", json=MEETING).status_code == 403
    assert client.patch(CDFC, json={"date": "2027-01-20"}).status_code == 403
    assert client.post(f"{API}/events", json=EVENT).status_code == 403
    first = client.get(f"{API}/events").json()[0]  # but everyone sees them
    assert client.put(f"{API}/events/{first['id']}", json=EVENT).status_code == 403
    assert client.delete(f"{API}/events/{first['id']}").status_code == 403


def test_the_principal_officer_still_publishes_and_writes_the_notice(login) -> None:
    client = login(SECRETARY)
    same = client.get(MGMT).json()["meeting"]
    changes = {"notice": "Notice is hereby given.", "status": "Published", "date": same["date"], "venue": same["venue"]}
    assert client.patch(MGMT, json=changes).json()["status"] == "Published"


def test_a_clerk_changes_no_status_but_a_draft_and_no_closed_record(login) -> None:
    client = login(CLERK)
    assert client.patch(CDFC, json={"status": "Completed"}).status_code == 403
    assert client.patch(CDFC, json={"status": "Draft"}).status_code == 403
    assert client.patch(f"{API}/meetings/m-2026-11-hrm", json={"date": "2026-11-01"}).status_code == 409  # its minutes are confirmed


def test_an_event_is_added_changed_and_removed(login, services) -> None:
    client = login(CLERK)
    made = client.post(f"{API}/events", json=EVENT).json()
    assert (made["title"], made["endDate"], made["description"]) == ("Budget consultation", None, "")
    url = f"{API}/events/{made['id']}"
    two_days = {**EVENT, "endDate": "2027-02-04", "endTime": "09:00"}  # ends earlier in the day, but on the next one
    assert client.put(url, json=two_days).json()["endDate"] == "2027-02-04"
    starts = [e["startDate"] for e in login(COUNCILLOR).get(f"{API}/events").json()]
    assert "2027-02-03" in starts and starts == sorted(starts)
    client = login(CLERK)
    assert client.delete(url).status_code == 204
    assert client.delete(url).status_code == 404 and client.put(url, json=EVENT).status_code == 404
    assert [(e["action"], e["target"]) for e in services.records.activity(3)] == [
        ("Removed event", "Budget consultation"), ("Changed event", "Budget consultation"), ("Added event", "Budget consultation")]


@pytest.mark.parametrize("change", [
    {"title": "  "}, {"kind": "Party"}, {"endDate": "2027-02-02"}, {"endTime": "09:00"}, {"startTime": None}, {"startTime": "25:00"}])
def test_an_event_that_makes_no_sense_is_refused(login, change) -> None:
    assert login(CLERK).post(f"{API}/events", json={**EVENT, **change}).status_code == 422
