"""Reference numbers: patterns ICT sets, one count for each committee, and a register that never repeats."""

from __future__ import annotations

from datetime import timedelta

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, text

from app.services import numbering
from app.services.store import now_local
from tests.conftest import ADMIN, COUNCILLOR, MANAGEMENT, SECRETARY

API = "/api/v1"
CLERK = "clerk-olive"
AUD = f"{API}/meetings/m-2026-11-aud"
RULE = {"recordType": "Meeting", "series": "", "pattern": "[council]/[code]/[number]/[year]", "width": 2, "reset": "Yearly", "resetMonth": 1,
        "approvedBy": "", "reason": "Agreed with the Town Clerk"}


def meeting(client, committee: str = "Audit Committee", date: str = "2027-02-11", **changes: object) -> dict:
    body = {"title": "Meeting", "type": "Committee Meeting", "committee": committee, "date": date, "startTime": "09:30", "venue": "Room 2", **changes}
    made = client.post(f"{API}/meetings", json=body)
    assert made.status_code == 201, made.text
    return made.json()


def set_rule(client, **changes: object):
    return client.put(f"{API}/numbering/rules", json={**RULE, **changes})


def sequence(client, record_type: str, series: str) -> dict:
    return next(s for s in client.get(f"{API}/numbering").json()["sequences"] if (s["recordType"], s["series"]) == (record_type, series))


def test_each_committee_counts_on_its_own(login) -> None:
    client = login(ADMIN)
    assert [meeting(client)["reference"], meeting(client)["reference"]] == ["MMC/AUD/01/2027", "MMC/AUD/02/2027"]
    assert meeting(client, "Health Services Committee")["reference"] == "MMC/HLT/01/2027"
    assert meeting(client, date="2026-12-30")["reference"] == "MMC/AUD/04/2026"  # after 03 in the sample records


def test_ict_makes_a_committee_with_its_own_continuous_numbers(login) -> None:
    client = login(ADMIN)
    client.post(f"{API}/committees", json={"code": "RDS", "name": "Roads Committee", "kind": "Special", "members": []})
    assert set_rule(client, series="RDS", pattern="[code]-[number]", width=3, reset="Never").status_code == 200
    made = [meeting(client, "Roads Committee", day)["reference"] for day in ("2026-12-30", "2027-02-01", "2028-02-01")]
    assert made == ["RDS-001", "RDS-002", "RDS-003"]
    assert sequence(client, "Meeting", "RDS")["ownRule"] and not sequence(client, "Meeting", "AUD")["ownRule"]
    back = client.post(f"{API}/numbering/rules/remove", json={"recordType": "Meeting", "series": "RDS", "reason": "Same as the rest"}).json()
    assert back["changes"][0]["reason"] == "Same as the rest" and back["changes"][0]["by"] == "Mr. White"
    assert meeting(client, "Roads Committee", "2028-03-01")["reference"] == "MMC/RDS/04/2028"  # counts on from RDS-003, given in that year


def test_a_numbering_year_from_september(login) -> None:
    client = login(ADMIN)
    assert set_rule(client, resetMonth=9).status_code == 409  # 01/2027 would come twice
    assert set_rule(client, resetMonth=9, pattern="[code]/[number]/[years]").status_code == 200
    made = [meeting(client, "Audit Committee", day)["reference"] for day in ("2027-08-31", "2027-09-01", "2028-08-01")]
    assert made == ["AUD/04/2026-2027", "AUD/01/2027-2028", "AUD/02/2027-2028"]


def test_carrying_on_from_a_paper_register(login) -> None:
    client = login(ADMIN)
    start = {"recordType": "Meeting", "series": "AUD", "date": "2027-01-01", "number": 7, "reason": "Six meetings are on paper"}
    assert client.put(f"{API}/numbering/next", json=start).status_code == 200
    assert meeting(client)["reference"] == "MMC/AUD/07/2027"
    assert client.put(f"{API}/numbering/next", json={**start, "number": 7}).status_code == 409  # given already
    assert client.put(f"{API}/numbering/next", json={**start, "series": ""}).status_code == 409
    assert client.put(f"{API}/numbering/next", json={**start, "recordType": "Resolution"}).status_code == 409
    assert client.put(f"{API}/numbering/next", json={**start, "reason": ""}).status_code == 422
    assert meeting(client, date="2028-01-01")["reference"] == "MMC/AUD/01/2028"


def test_a_moved_meeting_leaves_a_voided_number_that_is_not_used_again(login) -> None:
    client = login(ADMIN)
    made = meeting(client)
    url = f"{API}/meetings/{made['id']}"
    moved = client.patch(url, json={"committee": "Health Services Committee"}).json()
    assert moved["reference"] == "MMC/HLT/01/2027"
    assert client.patch(url, json={"date": "2027-03-01", "title": "Later"}).json()["reference"] == "MMC/HLT/01/2027"
    assert client.patch(url, json={"date": "2028-03-01"}).json()["reference"] == "MMC/HLT/01/2028"
    voided = [n for n in client.get(f"{API}/numbering").json()["issued"] if n["voidedAt"]]
    assert {n["reference"] for n in voided} == {"MMC/AUD/01/2027", "MMC/HLT/01/2027"} and all(n["voidReason"] for n in voided)
    assert meeting(client)["reference"] == "MMC/AUD/02/2027"


def test_a_published_meeting_keeps_its_number(login) -> None:
    client = login(ADMIN)
    made = meeting(client, status="Published")
    url = f"{API}/meetings/{made['id']}"
    assert client.patch(url, json={"committee": "Health Services Committee"}).status_code == 409
    after = client.get(url).json()["meeting"]
    assert (after["reference"], after["committee"]) == (made["reference"], "Audit Committee")
    postponed = client.patch(url, json={"date": "2028-01-20"}).json()
    assert postponed["reference"] == made["reference"]
    res = {"meetingId": made["id"], "subject": "S", "wording": "W", "department": "Finance"}
    assert client.post(f"{API}/resolutions", json=res).json()["reference"] == "AUD/01/2027/01"  # goes with the meeting's number


def test_minutes_are_numbered_when_they_are_sent(login) -> None:
    client = login(CLERK)
    assert client.get(AUD).json()["proposedMinutesReference"] == "MMC/AUD/MIN/03/2026"
    client.put(f"{AUD}/minutes", json={"opening": "Opened.", "version": 0})
    assert client.get(AUD).json()["minutes"]["reference"] is None
    for status in ("Circulated", "Draft", "Circulated"):  # taken back and sent again, the number stays
        detail = client.put(f"{AUD}/minutes/status", json={"status": status}).json()
        assert detail["minutes"]["reference"] == "MMC/AUD/MIN/03/2026" and detail["proposedMinutesReference"] is None
    assert login(COUNCILLOR).get(f"{API}/meetings/m-2026-11-hlt").json()["proposedMinutesReference"] is None


def test_resolutions_can_count_on_across_meetings(login) -> None:
    client = login(ADMIN)
    assert set_rule(client, recordType="Resolution", pattern="[code]/[number]/[month]/[yy]", resetMonth=9).status_code == 200
    res = {"meetingId": "m-2026-11-aud", "subject": "S", "wording": "W", "department": "Finance"}
    assert client.post(f"{API}/resolutions", json=res).json()["reference"] == "AUD/02/11/26"
    later = meeting(client)
    assert client.post(f"{API}/resolutions", json={**res, "meetingId": later["id"]}).json()["reference"] == "AUD/03/02/27"


def test_a_pattern_change_never_repeats_an_old_reference(login) -> None:
    client = login(ADMIN)
    assert set_rule(client, series="HLT", pattern="MMC/AUD/[number]/[year]").status_code == 200  # a slip by ICT
    first = meeting(client)["reference"]
    assert first == "MMC/AUD/01/2027"
    assert meeting(client, "Health Services Committee")["reference"] == "MMC/AUD/02/2027"
    assert meeting(client)["reference"] == "MMC/AUD/03/2027"


@pytest.mark.parametrize("change", [
    {"pattern": "[council]/[code]/[year]"}, {"pattern": "[number]/[number]/[code]/[year]"}, {"pattern": "[number]/[year]"},
    {"pattern": "[code]/[number]"}, {"pattern": "[code]/[number]/[year]/[person]"}, {"pattern": "[code]/[number]/[year]<b>"},
    {"pattern": "[code]/[meeting]/[number]/[year]"}, {"reset": "Meeting"}, {"series": "XYZ"},
    {"recordType": "Resolution", "reset": "Meeting"},
])
def test_patterns_that_could_repeat_are_refused(login, change) -> None:
    client = login(ADMIN)
    before = client.get(f"{API}/numbering").json()
    assert set_rule(client, **change).status_code == 409
    assert client.get(f"{API}/numbering").json() == before


def test_the_councils_own_code(login) -> None:
    client = login(ADMIN)
    assert client.put(f"{API}/numbering/council-code", json={"code": "kmc", "reason": "Another council"}).json()["councilCode"] == "KMC"
    assert meeting(client)["reference"] == "KMC/AUD/01/2027"
    assert client.get(AUD).json()["meeting"]["reference"] == "MMC/AUD/03/2026"  # given numbers stay


@pytest.mark.parametrize("user", [COUNCILLOR, SECRETARY, MANAGEMENT, CLERK])
def test_numbering_is_for_ict(login, user) -> None:
    client = login(user)
    assert client.get(f"{API}/numbering").status_code == 403
    assert set_rule(client).status_code == 403
    for path, body in (("council-code", {"code": "ABC", "reason": "Test"}),
                       ("next", {"recordType": "Meeting", "series": "AUD", "date": "2027-01-01", "number": 7, "reason": "Test"})):
        assert client.put(f"{API}/numbering/{path}", json=body).status_code == 403
    assert client.post(f"{API}/numbering/rules/remove", json={"recordType": "Meeting", "series": "AUD", "reason": "Test"}).status_code == 403


def test_example_rules_are_sound() -> None:
    assert [numbering.problem(r) for r in numbering.EXAMPLE_RULES] == [None] * 3


# ---------------------------------------------------------------- committee setup


def audit(client, members: list[dict], **more: object):
    body = {"name": "Audit Committee", "kind": "Standing", "members": members, **more}
    return client.put(f"{API}/committees/AUD", json=body)


def test_a_meeting_keeps_the_members_of_its_day(login) -> None:
    client = login(ADMIN)
    now = client.get(AUD).json()["members"]
    assert {m["councillorId"] for m in now} == {"c03", "c09", "c10", "c12"}
    today = now_local().date()
    assert audit(client, [{"councillorId": "c04", "role": "Chairperson"}, {"councillorId": "c09", "role": "Member"}]).status_code == 200
    assert client.get(AUD).json()["members"] == now
    later = meeting(client, date=str(today + timedelta(days=40)))
    assert later["chair"] == "Cllr. Yellow"
    assert {m["councillorId"]: m["role"] for m in client.get(f"{API}/meetings/{later['id']}").json()["members"]} == {"c04": "Chairperson", "c09": "Member"}
    history = client.get(f"{API}/committees/AUD/history").json()
    silver = [(t["role"], t["startedOn"], t["endedOn"]) for t in history if t["councillorId"] == "c09"]
    assert silver == [("Member", str(today), None), ("Chairperson", "2026-09-01", str(today))]
    # A member who has left can still be recorded as the proposer at the earlier meeting.
    res = {"meetingId": "m-2026-11-aud", "subject": "S", "wording": "W", "department": "Finance", "proposedBy": "c10", "secondedBy": "c03"}
    assert client.post(f"{API}/resolutions", json=res).status_code == 201


def test_the_date_of_a_change_of_members(login) -> None:
    client = login(ADMIN)
    member = [{"councillorId": "c09", "role": "Chairperson"}]
    assert audit(client, member, effectiveOn=str(now_local().date() + timedelta(days=1))).status_code == 409
    assert audit(client, member, effectiveOn="2026-08-01").status_code == 409  # before they joined
    assert audit(client, member, effectiveOn="2026-11-01").status_code == 200
    assert [m["councillorId"] for m in client.get(AUD).json()["members"]] == ["c09"]


def test_a_committee_that_is_not_active_gets_no_new_meetings(login) -> None:
    client = login(ADMIN)
    members = client.get(AUD).json()["members"]
    others = [{"name": "Mr. Amber", "position": "Community representative"}]
    saved = audit(client, members, active=False, quorum=3, clerk="Ms. Olive", others=others, description="Audit matters").json()
    assert (saved["active"], saved["quorum"], saved["others"]) == (False, 3, others)
    body = {"title": "M", "type": "Committee Meeting", "committee": "Audit Committee", "date": "2027-02-11", "startTime": "09:30", "venue": "R"}
    assert client.post(f"{API}/meetings", json=body).status_code == 409
    assert client.patch(AUD, json={"venue": "Room 5"}).status_code == 200  # its own meetings go on


def test_records_made_before_numbering_are_carried_over(engine: Engine) -> None:
    config = Config("alembic.ini")
    with engine.connect() as conn, conn.begin() as change:
        config.attributes["connection"] = conn
        conn.execute(text("TRUNCATE councilconnect.app_state, councilconnect.committees, councilconnect.councillors, councilconnect.meetings, "
                          "councilconnect.numbering_rules, councilconnect.issued_numbers CASCADE"))
        command.downgrade(config, "0003")
        conn.execute(text("""
            INSERT INTO councilconnect.app_state (id, council_name) VALUES (1, 'Mansa Municipal Council');
            INSERT INTO councilconnect.committees (code, name, kind) VALUES ('AUD', 'Audit Committee', 'Standing');
            INSERT INTO councilconnect.councillors (id, name, ward) VALUES ('c1', 'Cllr. Red', 'Fig Ward');
            INSERT INTO councilconnect.councillor_committees (councillor_id, name, role) VALUES ('c1', 'Audit Committee', 'Member');
            INSERT INTO councilconnect.meetings (id, reference, title, type, committee, date, start_time, venue, status, chair, created_at, updated_at)
                VALUES ('m1', 'MMC/AUD/05/2026', 'M', 'Committee Meeting', 'Audit Committee', '2026-11-02', '09:00', 'R', 'Draft', 'X', now(), now());
            INSERT INTO councilconnect.resolutions (id, reference, meeting_id, subject, wording, department, status, record_status)
                VALUES ('r1', 'AUD/05/2026/02', 'm1', 'S', 'W', 'Finance', 'Pending', 'Draft');"""))
        command.upgrade(config, "head")
        assert conn.execute(text("SELECT committee_code, councillor_id, role FROM councilconnect.committee_terms")).all() == [("AUD", "c1", "Member")]
        assert conn.execute(text("SELECT record_type, series, number FROM councilconnect.issued_numbers ORDER BY 1")).all() == [
            ("Meeting", "AUD", 5), ("Resolution", "AUD", 2)]
        assert conn.execute(text("SELECT count(*) FROM councilconnect.numbering_rules")).scalar_one() == 3
        change.rollback()
