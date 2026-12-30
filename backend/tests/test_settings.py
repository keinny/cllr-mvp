"""What ICT changes in Settings: committees and councillors."""

from __future__ import annotations

import pytest

from tests.conftest import ADMIN, COUNCILLOR, MANAGEMENT, SECRETARY

CLERK = "clerk-olive"
ROADS = {"code": "rds", "name": " Roads Committee ", "kind": "Special",
         "members": [{"councillorId": "c04", "role": "Chairperson"}, {"councillorId": "c06", "role": "Member"}]}
MEETING = {"title": "Roads", "type": "Committee Meeting", "committee": "Roads Committee", "date": "2027-03-01", "startTime": "09:00", "venue": "Room 1"}


def seats(client, name: str) -> dict[str, str]:
    return {c["id"]: s["role"] for c in client.get("/api/v1/councillors").json() for s in c["committees"] if s["name"] == name}


def test_ict_adds_changes_and_removes_a_committee(login, services) -> None:
    client = login(ADMIN)
    assert client.post("/api/v1/committees", json=ROADS).json() == {
        "code": "RDS", "name": "Roads Committee", "kind": "Special", "description": "", "clerk": "", "quorum": None, "active": True, "others": []}
    assert seats(client, "Roads Committee") == {"c04": "Chairperson", "c06": "Member"}

    changed = {"name": "Roads Committee", "kind": "Standing", "members": [{"councillorId": "c06", "role": "Chairperson"}, {"councillorId": "c07", "role": "Member"}]}
    assert client.put("/api/v1/committees/RDS", json=changed).json()["kind"] == "Standing"
    assert seats(client, "Roads Committee") == {"c06": "Chairperson", "c07": "Member"}

    assert client.delete("/api/v1/committees/RDS").status_code == 204
    assert seats(client, "Roads Committee") == {} and len(client.get("/api/v1/committees").json()) == 10
    assert client.put("/api/v1/committees/RDS", json=changed).status_code == 404
    assert [(e["action"], e["target"]) for e in services.records.activity(3)] == [
        ("Removed committee", "Roads Committee"), ("Changed committee", "Roads Committee"), ("Added committee", "Roads Committee")]


def test_a_renamed_committee_keeps_its_meetings_and_members(login) -> None:
    client = login(ADMIN)
    client.post("/api/v1/committees", json=ROADS)
    meeting = client.post("/api/v1/meetings", json=MEETING).json()
    assert meeting["reference"] == "MMC/RDS/01/2027"
    client.put("/api/v1/committees/RDS", json={"name": "Roads and Bridges Committee", "kind": "Special", "members": ROADS["members"]})
    found = client.get("/api/v1/meetings", params={"committee": "Roads and Bridges Committee"}).json()
    assert [m["id"] for m in found] == [meeting["id"]] and found[0]["reference"] == "MMC/RDS/01/2027"
    assert seats(client, "Roads and Bridges Committee").keys() == {"c04", "c06"} and seats(client, "Roads Committee") == {}
    assert client.post("/api/v1/meetings", json=MEETING).status_code == 409  # the old name is gone
    assert client.patch(f"/api/v1/meetings/{meeting['id']}", json={"committee": "Roads Committee"}).status_code == 409
    assert client.delete("/api/v1/committees/RDS").status_code == 409  # it has a meeting on record


@pytest.mark.parametrize(("change", "status"), [
    ({"code": "FIN"}, 409), ({"code": "FC"}, 409), ({"code": "R/1"}, 422), ({"name": "audit committee"}, 409), ({"name": "  "}, 422),
    ({"members": [{"councillorId": "nobody", "role": "Member"}]}, 409),
    ({"members": [{"councillorId": "c04", "role": "Member"}, {"councillorId": "c04", "role": "Chairperson"}]}, 422),
    ({"members": [{"councillorId": "c04", "role": "Chairperson"}, {"councillorId": "c06", "role": "Chairperson"}]}, 422),
])
def test_a_committee_that_makes_no_sense_is_refused(login, change, status) -> None:
    client = login(ADMIN)
    assert client.post("/api/v1/committees", json={**ROADS, **change}).status_code == status
    assert len(client.get("/api/v1/committees").json()) == 10


def test_ict_adds_and_corrects_a_councillor(login) -> None:
    client = login(ADMIN)
    made = client.post("/api/v1/councillors", json={"name": "Cllr. White", "ward": "Fig Ward"}).json()
    assert client.post("/api/v1/councillors", json={"name": "cllr. white", "ward": "Kiwi Ward"}).status_code == 409
    assert client.put(f"/api/v1/councillors/{made['id']}", json={"name": "Cllr. Cream", "ward": "Kiwi Ward"}).json()["ward"] == "Kiwi Ward"
    assert client.get(f"/api/v1/councillors/{made['id']}/profile").json()["councillor"]["name"] == "Cllr. Cream"
    assert client.put("/api/v1/councillors/nobody", json={"name": "X", "ward": "Y"}).status_code == 404


def test_a_councillor_by_proportional_representation(login) -> None:
    client = login(ADMIN)
    made = client.post("/api/v1/councillors", json={"name": "Cllr. Cream", "prCategory": "Youth"}).json()
    assert (made["ward"], made["prCategory"]) == (None, "Youth")
    url = f"/api/v1/councillors/{made['id']}"
    assert client.put(url, json={"name": "Cllr. Cream", "ward": "Fig Ward"}).json()["prCategory"] is None
    assert client.put(url, json={"name": "Cllr. Cream", "prCategory": "Women"}).json()["ward"] is None
    for wrong in ({}, {"ward": "Fig Ward", "prCategory": "Women"}, {"prCategory": "Elders"}, {"ward": " "}):
        assert client.post("/api/v1/councillors", json={"name": "Cllr. Beige", **wrong}).status_code == 422


@pytest.mark.parametrize(("user", "told"), [(ADMIN, True), (SECRETARY, True), (CLERK, False), (MANAGEMENT, False), (COUNCILLOR, False)])
def test_who_is_told_the_category(login, services, user, told) -> None:
    client = login(user)
    listed = next(c for c in client.get("/api/v1/councillors").json() if c["id"] == "c15")
    shown = client.get("/api/v1/councillors/c15/profile").json()["councillor"]
    assert listed == shown and listed["ward"] is None
    assert listed["prCategory"] == ("Persons with disabilities" if told else None)
    own = services.records.read().councillor_profile("c15", {"role": "councillor", "councillorId": "c15"})
    assert own["councillor"]["prCategory"] == "Persons with disabilities"


@pytest.mark.parametrize("user", [COUNCILLOR, SECRETARY, MANAGEMENT])
def test_only_ict_may_change_committees_and_councillors(login, user) -> None:
    client = login(user)
    assert client.get("/api/v1/committees").status_code == 200
    person = {"name": "Cllr. White", "ward": "Fig Ward"}
    change = {k: v for k, v in ROADS.items() if k != "code"}
    assert client.post("/api/v1/committees", json=ROADS).status_code == 403
    assert client.put("/api/v1/committees/FIN", json=change).status_code == 403
    assert client.delete("/api/v1/committees/FIN").status_code == 403
    assert client.post("/api/v1/councillors", json=person).status_code == 403
    assert client.put("/api/v1/councillors/c04", json=person).status_code == 403
