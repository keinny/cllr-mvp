from __future__ import annotations

import io
from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from app.services import store as store_module
from tests.conftest import ADMIN, COUNCILLOR, HEADERS, MANAGEMENT, SECRETARY

FC = "m-2026-12-fc"
PDF = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n"


def upload(client: TestClient, content: bytes = PDF, name: str = "minutes.pdf", **fields: str):
    data = {"title": "Test paper", "category": "Draft minutes", "status": "Published", "meetingId": FC, **fields}
    return client.post("/api/v1/documents/upload", data=data, files={"file": (name, io.BytesIO(content), "application/pdf")})


# ------------------------------------------------------------------ health and headers


def test_health(client: TestClient) -> None:
    for path in ("/health", "/api/v1/health"):
        response = client.get(path)
        assert response.status_code == 200
        assert response.json()["status"] == "ok"


def test_security_headers_present(client: TestClient) -> None:
    response = client.get("/health")
    assert response.headers["x-content-type-options"] == "nosniff"
    assert "frame-ancestors 'self'" in response.headers["content-security-policy"]
    assert response.headers["referrer-policy"] == "strict-origin-when-cross-origin"


def test_unknown_host_rejected(client: TestClient) -> None:
    assert client.get("/health", headers={"Host": "evil.example.com"}).status_code == 400


def test_cors_allows_only_listed_origins(client: TestClient) -> None:
    ok = client.options("/api/v1/meetings", headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"})
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:5173"
    bad = client.options("/api/v1/meetings", headers={"Origin": "https://evil.example.com", "Access-Control-Request-Method": "GET"})
    assert "access-control-allow-origin" not in bad.headers


# ------------------------------------------------------------------ authentication


def test_reads_require_sign_in(client: TestClient) -> None:
    assert client.get("/api/v1/meetings").status_code == 401
    assert client.get("/api/v1/auth/me").status_code == 401


def test_demo_login_sets_httponly_cookie(client: TestClient) -> None:
    response = client.post("/api/v1/auth/demo-login", json={"userId": COUNCILLOR})
    assert response.status_code == 200
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie
    assert client.get("/api/v1/auth/me").json()["role"] == "councillor"


def test_unknown_demo_user_fails_generically(client: TestClient) -> None:
    response = client.post("/api/v1/auth/demo-login", json={"userId": "nobody"})
    assert response.status_code == 401
    assert response.json()["detail"] == "Sign-in failed."


def test_tampered_token_is_rejected(client: TestClient) -> None:
    client.cookies.set("cc_session", "not-a-real-token")
    assert client.get("/api/v1/meetings").status_code == 401


def test_logout_clears_session(login) -> None:
    client = login(COUNCILLOR)
    assert client.post("/api/v1/auth/logout").status_code == 204
    assert client.get("/api/v1/meetings").status_code == 401


def test_login_is_rate_limited(client: TestClient) -> None:
    codes = [client.post("/api/v1/auth/demo-login", json={"userId": COUNCILLOR}).status_code for _ in range(6)]
    assert codes[:5] == [200] * 5
    assert codes[5] == 429


def test_state_change_without_csrf_header_is_refused(login) -> None:
    client = login(SECRETARY)
    response = client.post("/api/v1/meetings", headers={"X-Requested-With": ""},
                           json={"title": "X", "type": "Committee Meeting", "date": "2027-01-10", "startTime": "09:00", "venue": "Room 1"})
    assert response.status_code == 403


def test_demo_login_can_be_switched_off(settings, client: TestClient) -> None:
    settings.demo_login_enabled = False
    assert client.get("/api/v1/auth/options").json() == {"method": "password", "demoUsers": []}
    assert client.post("/api/v1/auth/demo-login", json={"userId": COUNCILLOR}).status_code == 404


# ------------------------------------------------------------------ authorisation (server-side)


@pytest.mark.parametrize("user", [COUNCILLOR, MANAGEMENT])
def test_readers_cannot_write(login, user: str) -> None:
    client = login(user)
    meeting = {"title": "X", "type": "Committee Meeting", "date": "2027-01-10", "startTime": "09:00", "venue": "Room 1"}
    assert client.post("/api/v1/meetings", json=meeting).status_code == 403
    assert client.patch(f"/api/v1/meetings/{FC}", json={"title": "Changed"}).status_code == 403
    assert client.post(f"/api/v1/meetings/{FC}/agenda", json={"title": "X", "department": "Finance"}).status_code == 403
    assert upload(client).status_code == 403
    assert client.post("/api/v1/resolutions", json={"meetingId": FC, "subject": "X", "wording": "Y", "department": "Finance"}).status_code == 403
    assert client.get("/api/v1/admin/overview").status_code == 403


def test_councillor_cannot_see_drafts(login) -> None:
    client = login(COUNCILLOR)
    ids = {m["id"] for m in client.get("/api/v1/meetings").json()}
    assert "m-2026-12-mgmt" not in ids  # draft meeting hidden
    assert client.get("/api/v1/meetings/m-2026-12-mgmt").status_code == 404  # and not revealed by id
    docs = {d["id"] for d in client.get("/api/v1/documents").json()}
    assert "d-fc-draft-aob" not in docs
    assert client.get("/api/v1/documents/d-fc-draft-aob/download").status_code == 404
    hits = client.get("/api/v1/archive", params={"q": "management"}).json()
    assert all(h["meetingId"] != "m-2026-12-mgmt" for h in hits)


def test_secretary_sees_drafts(login) -> None:
    client = login(SECRETARY)
    assert client.get("/api/v1/meetings/m-2026-12-mgmt").status_code == 200
    assert client.get("/api/v1/documents/d-fc-draft-aob").status_code == 200


def test_only_admin_sees_overview(login) -> None:
    client = login(SECRETARY)
    assert client.get("/api/v1/admin/overview").status_code == 403
    login(ADMIN)
    body = client.get("/api/v1/admin/overview").json()
    assert body["counts"]["meetings"] >= 10


# ------------------------------------------------------------------ meetings and agenda


def test_meeting_list_filters(login) -> None:
    client = login(COUNCILLOR)
    full = client.get("/api/v1/meetings", params={"type": "Full Council Meeting"}).json()
    assert full and all(m["type"] == "Full Council Meeting" for m in full)
    y2025 = client.get("/api/v1/meetings", params={"year": 2025}).json()
    assert {m["date"][:4] for m in y2025} == {"2025"}


def test_meeting_detail_contains_pack(login) -> None:
    client = login(COUNCILLOR)
    detail = client.get(f"/api/v1/meetings/{FC}").json()
    assert detail["meeting"]["reference"] == "MMC/FC/04/2026"
    assert len(detail["agenda"]) == 10
    assert [a["number"] for a in detail["agenda"]] == list(range(1, 11))
    assert any(d["status"] == "Superseded" for d in detail["documents"])  # version history visible
    assert len(detail["attendance"]) == 12


def test_secretary_creates_meeting_and_agenda(login) -> None:
    client = login(SECRETARY)
    created = client.post("/api/v1/meetings", json={
        "title": "Housing Committee", "type": "Committee Meeting", "date": "2027-01-20", "startTime": "10:00",
        "venue": "Committee Room 2", "status": "Draft"})
    assert created.status_code == 201
    meeting = created.json()
    assert meeting["reference"].startswith("MMC/CM/")
    a = client.post(f"/api/v1/meetings/{meeting['id']}/agenda", json={"title": "Opening", "department": "Office of the Town Clerk"}).json()
    b = client.post(f"/api/v1/meetings/{meeting['id']}/agenda", json={"title": "Housing report", "department": "Housing and Social Services"}).json()
    assert (a["number"], b["number"]) == (1, 2)
    reordered = client.put(f"/api/v1/meetings/{meeting['id']}/agenda", json={"itemIds": [b["id"], a["id"]]}).json()
    assert [i["title"] for i in reordered] == ["Housing report", "Opening"]
    edited = client.patch(f"/api/v1/meetings/{meeting['id']}/agenda/{a['id']}", json={"title": "Opening and prayers"})
    assert edited.json()["title"] == "Opening and prayers"
    assert client.delete(f"/api/v1/meetings/{meeting['id']}/agenda/{b['id']}").status_code == 204
    remaining = client.get(f"/api/v1/meetings/{meeting['id']}/agenda").json()
    assert [(i["number"], i["title"]) for i in remaining] == [(1, "Opening and prayers")]
    published = client.patch(f"/api/v1/meetings/{meeting['id']}", json={"status": "Published"})
    assert published.json()["status"] == "Published"


def test_reorder_must_list_every_item(login) -> None:
    client = login(SECRETARY)
    assert client.put(f"/api/v1/meetings/{FC}/agenda", json={"itemIds": [f"{FC}-a01"]}).status_code == 409


def test_validation_errors_are_clear(login) -> None:
    client = login(SECRETARY)
    response = client.post("/api/v1/meetings", json={"title": "", "type": "Party", "date": "x", "startTime": "25:00", "venue": "R"})
    assert response.status_code == 422
    fields = {e["field"] for e in response.json()["errors"]}
    assert {"title", "type", "date", "startTime"} <= fields


def test_attendance_update(login) -> None:
    client = login(SECRETARY)
    response = client.put(f"/api/v1/meetings/{FC}/attendance", json={"records": [{"councillorId": "c01", "status": "Present"}]})
    assert response.status_code == 200
    statuses = {r["councillorId"]: r["status"] for r in response.json()}
    assert statuses["c01"] == "Present" and statuses["c02"] == "Not yet recorded"


# ------------------------------------------------------------------ uploads


def test_valid_pdf_upload_and_download(login) -> None:
    client = login(SECRETARY)
    response = upload(client, agendaItemId=f"{FC}-a02")
    assert response.status_code == 201, response.text
    doc = response.json()
    assert doc["fileKind"] == "pdf" and doc["version"] == 1 and doc["agendaItemId"] == f"{FC}-a02"
    download = client.get(f"/api/v1/documents/{doc['id']}/download")
    assert download.status_code == 200
    assert download.content == PDF
    assert download.headers["content-disposition"].startswith("attachment")
    inline = client.get(f"/api/v1/documents/{doc['id']}/download", params={"inline": "true"})
    assert inline.headers["content-disposition"].startswith("inline")


def test_sample_pdf_download(login) -> None:
    client = login(COUNCILLOR)
    response = client.get("/api/v1/documents/d-fc-agenda/download")
    assert response.status_code == 200 and response.content.startswith(b"%PDF")


def test_docx_inline_is_forced_to_download(login) -> None:
    client = login(COUNCILLOR)
    response = client.get("/api/v1/documents/d-fc-planning/download", params={"inline": "true"})
    assert response.headers["content-disposition"].startswith("attachment")


def test_upload_rejects_wrong_extension(login) -> None:
    client = login(SECRETARY)
    assert upload(client, name="virus.exe").status_code == 415


def test_upload_rejects_fake_pdf(login) -> None:
    client = login(SECRETARY)
    response = upload(client, content=b"MZ\x90\x00 this is really an executable", name="report.pdf")
    assert response.status_code == 415


def test_upload_rejects_mismatched_content(login) -> None:
    client = login(SECRETARY)
    png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
    response = upload(client, content=png, name="minutes.pdf")
    assert response.status_code == 415


def test_upload_rejects_oversized_file(login, settings) -> None:
    client = login(SECRETARY)
    big = PDF + b"0" * (settings.max_upload_bytes + 1)
    assert upload(client, content=big).status_code == 413
    assert not any(p.name.startswith(".incoming") for p in settings.upload_dir.iterdir())


def test_upload_rejects_empty_file(login) -> None:
    client = login(SECRETARY)
    assert upload(client, content=b"").status_code == 400


def test_upload_filename_is_sanitised(login, settings) -> None:
    client = login(SECRETARY)
    doc = upload(client, name="../../etc/pass wd.pdf").json()
    assert doc["fileName"] == "pass-wd.pdf"
    stored = list(settings.upload_dir.iterdir())
    assert len(stored) == 1 and stored[0].parent == settings.upload_dir
    assert "pass" not in stored[0].name  # random server-side name


def test_upload_to_unknown_meeting_leaves_no_file(login, settings) -> None:
    client = login(SECRETARY)
    assert upload(client, meetingId="m-nope").status_code == 404
    assert list(settings.upload_dir.iterdir()) == []


def test_agenda_item_must_belong_to_meeting(login) -> None:
    client = login(SECRETARY)
    assert upload(client, agendaItemId="m-2026-10-fc-a02").status_code == 409


def test_replacing_a_document_creates_new_version(login) -> None:
    client = login(SECRETARY)
    response = upload(client, title="Report of the Finance Committee", category="Committee report",
                      replacesId="d-fc-fgp-report-v2")
    assert response.status_code == 201
    new = response.json()
    assert new["version"] == 3 and new["versionGroupId"] == "g-fc-fgp-report"
    versions = client.get(f"/api/v1/documents/{new['id']}/versions").json()
    assert [(v["version"], v["status"]) for v in versions] == [(3, "Published"), (2, "Superseded"), (1, "Superseded")]
    # A superseded version cannot be replaced again or republished.
    assert upload(client, replacesId="d-fc-fgp-report-v1").status_code == 409
    assert client.patch("/api/v1/documents/d-fc-fgp-report-v1", json={"status": "Published"}).status_code == 409


def test_publishing_a_draft_revision_supersedes_live_version(login) -> None:
    client = login(SECRETARY)
    draft = upload(client, status="Draft", replacesId="d-fc-agenda", category="Agenda").json()
    assert client.get("/api/v1/documents/d-fc-agenda").json()["status"] == "Published"  # still live while draft
    client.patch(f"/api/v1/documents/{draft['id']}", json={"status": "Published"})
    assert client.get("/api/v1/documents/d-fc-agenda").json()["status"] == "Superseded"


def test_councillor_does_not_see_unpublished_upload(login) -> None:
    client = login(SECRETARY)
    draft = upload(client, status="Draft").json()
    login(COUNCILLOR)
    assert client.get(f"/api/v1/documents/{draft['id']}").status_code == 404


# ------------------------------------------------------------------ resolutions and search


def test_resolution_filters(login) -> None:
    client = login(COUNCILLOR)
    completed = client.get("/api/v1/resolutions", params={"status": "Completed"}).json()
    assert completed and all(r["status"] == "Completed" for r in completed)
    finance = client.get("/api/v1/resolutions", params={"department": "Finance"}).json()
    assert finance and all(r["department"] == "Finance" for r in finance)
    y2025 = client.get("/api/v1/resolutions", params={"year": 2025}).json()
    assert {r["reference"] for r in y2025} == {"FC/04/2025/01", "FC/03/2025/01"}


def test_resolution_create_draft_then_record(login) -> None:
    client = login(SECRETARY)
    res = client.post("/api/v1/resolutions", json={
        "meetingId": FC, "agendaItemId": f"{FC}-a05", "subject": "Adoption of the 2027 budget",
        "wording": "That Council ADOPTS the 2027 budget.", "department": "Finance"}).json()
    assert res["recordStatus"] == "Draft" and res["dateAdopted"] is None
    assert res["reference"].startswith("FC/04/2026/")
    updated = client.patch(f"/api/v1/resolutions/{res['id']}", json={"recordStatus": "Recorded", "status": "In progress",
                                                                      "progressNote": "Budget submitted to the Ministry."}).json()
    assert updated["dateAdopted"] == "2026-12-17"
    assert updated["progressNotes"][-1]["author"] == "Mrs. Blue"
    agenda = client.get(f"/api/v1/meetings/{FC}/agenda").json()
    assert res["id"] in next(a for a in agenda if a["id"] == f"{FC}-a05")["relatedResolutionIds"]


def test_councillor_profile(login) -> None:
    client = login("cllr-mulenga")
    me = client.get("/api/v1/auth/me").json()
    profile = client.get(f"/api/v1/councillors/{me['councillorId']}/profile").json()
    assert {c["name"] for c in profile["councillor"]["committees"]} == {
        "Finance, Valuation and Commercial Undertaking Committee", "Human Resource Management Committee", "Constituency Development Fund Committee (CDFC)"}
    assert profile["proposed"] and all(r["proposedBy"] == "c04" for r in profile["proposed"])
    assert profile["seconded"] and all(r["secondedBy"] == "c04" for r in profile["seconded"])
    assert profile["decisions"] and all(r["recordStatus"] == "Recorded" for r in profile["decisions"])
    # Cllr. Indigo (c12) was absent in October 2026, so that meeting's decisions are not listed.
    absent = client.get("/api/v1/councillors/c12/profile").json()
    assert absent["decisions"] and all(r["meetingId"] != "m-2026-10-fc" for r in absent["decisions"])
    assert client.get("/api/v1/councillors/nobody/profile").status_code == 404


def test_councillor_profile_needs_sign_in(client: TestClient) -> None:
    assert client.get("/api/v1/councillors/c04/profile").status_code == 401


def test_profile_hides_motions_of_draft_meetings(login) -> None:
    body = {"meetingId": "m-2026-12-mgmt", "subject": "Hidden", "wording": "That X", "department": "Finance", "proposedBy": "c04"}
    assert login("sec-mwale").post("/api/v1/resolutions", json=body).status_code == 201
    proposed = login("cllr-mulenga").get("/api/v1/councillors/c04/profile").json()["proposed"]
    assert all(r["subject"] != "Hidden" for r in proposed)


def test_movers_are_validated(login) -> None:
    client = login("sec-mwale")
    body = {"meetingId": FC, "subject": "X", "wording": "That X", "department": "Finance"}
    assert client.post("/api/v1/resolutions", json={**body, "proposedBy": "c04", "secondedBy": "c04"}).status_code == 409
    assert client.post("/api/v1/resolutions", json={**body, "proposedBy": "nobody"}).status_code == 409
    res = client.post("/api/v1/resolutions", json={**body, "proposedBy": "c04", "secondedBy": "c05"}).json()
    assert client.patch(f"/api/v1/resolutions/{res['id']}", json={"secondedBy": "c04"}).status_code == 409
    assert client.patch(f"/api/v1/resolutions/{res['id']}", json={"secondedBy": "c06"}).json()["secondedBy"] == "c06"


def test_committee_movers_must_be_members(login) -> None:
    client = login(SECRETARY)
    body = {"meetingId": "m-2026-12-eng", "agendaItemId": "m-2026-12-eng-a02", "subject": "Drainage", "wording": "That X", "department": "Engineering Services"}
    refused = client.post("/api/v1/resolutions", json={**body, "proposedBy": "c04", "secondedBy": "c05"})
    assert refused.status_code == 409 and "not a member" in refused.text
    movers = {**body, "proposedBy": "c05", "secondedBy": "c07"}
    absent = client.post("/api/v1/resolutions", json=movers)
    assert absent.status_code == 409 and "not marked present" in absent.text
    url = "/api/v1/meetings/m-2026-12-eng/attendance"
    present = [{"councillorId": c, "status": "Present"} for c in ("c05", "c07")]
    assert client.put(url, json={"records": present}).status_code == 200
    res = client.post("/api/v1/resolutions", json=movers).json()
    assert client.patch(f"/api/v1/resolutions/{res['id']}", json={"secondedBy": "c04"}).status_code == 409
    # A later attendance correction does not block edits that leave the recorded names alone.
    client.put(url, json={"records": [{"councillorId": "c07", "status": "Absent"}]})
    assert client.patch(f"/api/v1/resolutions/{res['id']}", json={"wording": "That Y"}).status_code == 200


# ------------------------------------------------------------------ attending a committee meeting

CDFC = "m-2027-01-cdf"
SIGNED = {"present": True, "signature": {"strokes": [[10, 10, 20, 30, 40, 50, 60, 40, 80, 20]], "typedName": None}}


@pytest.fixture
def clock(client: TestClient, services, settings, monkeypatch: pytest.MonkeyPatch):
    """Set the time in Lusaka. Starts when the sample CDFC meeting does."""
    settings.login_rate_limit_per_minute = 100

    def at(moment: str) -> None:
        monkeypatch.setattr(store_module, "now_local", lambda: datetime.fromisoformat(moment + ":00+02:00"))

    start = services.records.read().get_meeting(CDFC, store_module.SYSTEM)["startTime"]
    at(f"2027-01-14T{start}")
    return at


def unlock(login, meeting: str = CDFC, is_open: bool = True):
    return login(ADMIN).put(f"/api/v1/meetings/{meeting}/attendance/lock", json={"open": is_open})


def sign(client: TestClient, meeting: str = CDFC, body: dict = SIGNED):
    return client.post(f"/api/v1/meetings/{meeting}/sign-in", json=body)


def access(client: TestClient, meeting: str = CDFC) -> dict:
    return client.get(f"/api/v1/meetings/{meeting}").json()["access"]


def test_members_read_first_and_attend_after_ict_unlocks(login, clock) -> None:
    resolution = {"meetingId": CDFC, "subject": "Bursary list", "wording": "That X", "department": "Finance"}
    res = login(SECRETARY).post("/api/v1/resolutions", json=resolution).json()
    clock("2027-01-10T08:00")
    client = login(COUNCILLOR)
    body = client.get(f"/api/v1/meetings/{CDFC}").json()
    assert len(body["agenda"]) == 3 and body["documents"] and body["resolutions"] == []
    assert body["access"] == {"stage": "closed", "locked": True, "canSign": False, "canUnlock": False, "signedAt": None}
    assert client.get("/api/v1/documents/d-cdf-projects/download").status_code == 200
    assert client.get(f"/api/v1/resolutions/{res['id']}").status_code == 404
    assert "Bursary list" not in client.get("/api/v1/resolutions").text + client.get("/api/v1/archive", params={"q": "Bursary"}).text
    assert sign(client).status_code == 409

    clock("2027-01-14T23:00")
    assert sign(client).status_code == 409
    assert unlock(login).json()["access"]["stage"] == "open"
    opened = sign(login(COUNCILLOR))
    assert opened.status_code == 200
    assert opened.json()["access"]["signedAt"] and len(opened.json()["resolutions"]) == 1
    assert next(a for a in opened.json()["attendance"] if a["councillorId"] == "c04")["status"] == "Present"
    assert client.get(f"/api/v1/resolutions/{res['id']}").status_code == 200
    assert sign(client).status_code == 409


def test_only_ict_unlocks_and_only_once_the_meeting_starts(login, clock) -> None:
    for user in (SECRETARY, MANAGEMENT, COUNCILLOR):
        assert login(user).put(f"/api/v1/meetings/{CDFC}/attendance/lock", json={"open": True}).status_code == 403
        assert access(login(user))["canUnlock"] is False
    assert access(login(ADMIN))["canUnlock"] is True
    clock("2027-01-14T00:01")
    assert access(login(ADMIN))["canUnlock"] is False
    assert unlock(login).status_code == 409
    assert unlock(login, FC).status_code == 409  # not a committee meeting
    login(SECRETARY).patch(f"/api/v1/meetings/{CDFC}", json={"status": "In progress"})
    assert access(login(COUNCILLOR))["stage"] == "closed"


def test_ict_can_lock_again(login, clock) -> None:
    unlock(login)
    assert access(login(COUNCILLOR))["canSign"] is True
    assert unlock(login, is_open=False).json()["access"]["stage"] == "closed"
    assert sign(login(COUNCILLOR)).status_code == 409


def test_staff_and_finished_meetings_are_not_locked(login, clock) -> None:
    unlock(login)
    for user in (SECRETARY, ADMIN, MANAGEMENT):
        assert not access(login(user))["locked"]
        assert sign(login(user)).status_code == 409
    finished = login(COUNCILLOR).get("/api/v1/meetings/m-2026-11-hrm").json()
    assert finished["resolutions"] and finished["access"]["stage"] == "finished"


def test_only_members_can_sign(login, clock) -> None:
    clock("2026-12-16T23:00")
    assert unlock(login, "m-2026-12-eng").status_code == 200
    client = login(COUNCILLOR)
    assert access(client, "m-2026-12-eng")["canSign"] is False
    refused = sign(client, "m-2026-12-eng")
    assert refused.status_code == 409 and "Only members" in refused.text


@pytest.mark.parametrize("body", [
    {"signature": SIGNED["signature"]},
    {**SIGNED, "present": False},
    {"present": True, "signature": {"strokes": [], "typedName": None}},
    {"present": True, "signature": {"strokes": [[1, 2]], "typedName": None}},
    {"present": True, "signature": {"strokes": [[9999, 1, 2, 3, 4, 5, 6, 7, 8, 9]], "typedName": None}},
])
def test_sign_in_needs_the_tick_and_a_real_signature(login, clock, body) -> None:
    unlock(login)
    assert sign(login(COUNCILLOR), body=body).status_code == 422


def test_signatures_are_private_and_cannot_be_forged(login, clock) -> None:
    unlock(login)
    sign(login(COUNCILLOR))
    url = f"/api/v1/meetings/{CDFC}/attendance"

    def mine(user: str) -> dict:
        return next(a for a in login(user).get(url).json() if a["councillorId"] == "c04")

    def put(user: str, **entry: object):
        return login(user).put(url, json={"records": [entry]})

    assert mine(COUNCILLOR)["signature"] and mine(SECRETARY)["signature"]
    assert mine(MANAGEMENT)["signedAt"] and not mine(MANAGEMENT)["signature"]
    assert put(SECRETARY, councillorId="c05", status="Present", signature=SIGNED["signature"]).status_code == 422
    assert put(SECRETARY, councillorId="c04", status="Present").status_code == 200
    assert mine(SECRETARY)["signature"]
    put(SECRETARY, councillorId="c04", status="Absent")
    assert not mine(SECRETARY)["signedAt"]
    assert access(login(COUNCILLOR))["locked"]


def test_register_lists_who_attended_with_contacts(login, clock) -> None:
    unlock(login)
    sign(login(COUNCILLOR))
    records = [{"councillorId": "c10", "status": "Present"}, {"councillorId": "c05", "status": "Absent"}]
    login(SECRETARY).put(f"/api/v1/meetings/{CDFC}/attendance", json={"records": records})
    url = f"/api/v1/meetings/{CDFC}/register"
    for user in (SECRETARY, ADMIN):
        yellow, gold = login(user).get(url).json()
        assert (yellow["name"], yellow["ward"]) == ("Cllr. Yellow", "Banana Ward")
        assert (yellow["phone"], yellow["email"]) == ("0900 000 004", "yellow@example.com")
        assert yellow["signedAt"] and yellow["signature"]
        assert gold["councillorId"] == "c10" and gold["signedAt"] is None
    for user in (COUNCILLOR, MANAGEMENT):
        client = login(user)
        assert client.get(url).status_code == 403
        assert "example.com" not in client.get("/api/v1/councillors").text + client.get(f"/api/v1/meetings/{CDFC}").text


def test_wording_is_locked_once_recorded(login) -> None:
    client = login(SECRETARY)
    url = "/api/v1/resolutions/r-2026-12-fgp-01"
    assert client.patch(url, json={"wording": "That Y"}).json()["wording"] == "That Y"
    assert client.patch(url, json={"recordStatus": "Recorded"}).status_code == 200
    assert client.patch(url, json={"wording": "That Z"}).status_code == 409
    assert client.patch(url, json={"wording": "That Y", "status": "Completed"}).status_code == 200


def test_meetings_filter_by_committee(login) -> None:
    client = login("cllr-mulenga")
    audit = client.get("/api/v1/meetings", params={"committee": "Audit Committee"}).json()
    assert [m["id"] for m in audit] == ["m-2026-11-aud"]
    assert client.get("/api/v1/meetings", params={"committee": "No such committee"}).json() == []


def test_every_committee_has_a_meeting_and_members(login) -> None:
    from app.sample_data.seed import COMMITTEES

    client = login("sec-mwale")
    councillors = client.get("/api/v1/councillors").json()
    for name, _, _ in COMMITTEES:
        assert client.get("/api/v1/meetings", params={"committee": name}).json(), name
        assert any(seat["name"] == name for c in councillors for seat in c["committees"]), name


def test_committee_meeting_reference_uses_committee_code(login) -> None:
    client = login("sec-mwale")
    body = {"title": "Audit Committee", "type": "Committee Meeting", "committee": "Audit Committee",
            "date": "2027-02-11", "startTime": "09:30", "venue": "Committee Room 2"}
    meeting = client.post("/api/v1/meetings", json=body).json()
    assert meeting["reference"] == "MMC/AUD/01/2027" and meeting["committee"] == "Audit Committee"
    wrong = client.post("/api/v1/meetings", json={**body, "type": "Full Council Meeting"})
    assert wrong.status_code == 422
    changed = client.patch(f"/api/v1/meetings/{meeting['id']}", json={"type": "Special Council Meeting"}).json()
    assert changed["committee"] is None


def test_archive_search_covers_metadata(login) -> None:
    client = login(COUNCILLOR)
    kinds = {h["kind"] for h in client.get("/api/v1/archive", params={"q": "budget"}).json()}
    assert {"meeting", "document", "agenda", "resolution"} <= kinds
    assert client.get("/api/v1/archive", params={"q": "x"}).status_code == 422  # too short


def test_unhandled_errors_are_generic(settings) -> None:
    from app.main import create_app
    from app.core.config import get_settings

    app = create_app(settings)
    app.dependency_overrides[get_settings] = lambda: settings

    @app.get("/boom")
    def boom() -> None:
        raise RuntimeError("secret internal detail")

    with TestClient(app, raise_server_exceptions=False, headers=HEADERS) as c:
        response = c.get("/boom")
    assert response.status_code == 500
    assert "secret" not in response.text and "ref" in response.json()


def test_seed_matches_frontend_copy() -> None:
    """The frontend's mock mode must use exactly the same sample data."""
    import json
    from pathlib import Path

    from app.sample_data.seed import seed

    front = Path(__file__).resolve().parents[2] / "frontend" / "src" / "data" / "seed.json"
    exported = json.loads(front.read_text(encoding="utf-8"))
    ours = seed()
    for key in ("meetings", "agenda", "resolutions", "councillors", "demoUsers", "announcements", "committees", "minutes"):
        assert exported[key] == ours[key], f"{key} differs: run python scripts/build_sample_data.py"
    assert [d["id"] for d in exported["documents"]] == [d["id"] for d in ours["documents"]]
