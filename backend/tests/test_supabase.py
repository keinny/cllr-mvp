"""The calls to Supabase, checked against recorded answers."""

from __future__ import annotations

import json
from pathlib import Path

import httpx
import pytest

from app.services.storage import FileMissing
from app.services.supabase import EmailTaken, PasswordRefused, ServiceUnavailable, SupabaseAuth, SupabaseStorage

URL = "https://project.supabase.co"


def answer(service, status: int = 200, body: object = None, seen: list | None = None, content: bytes | None = None):
    def handle(request: httpx.Request) -> httpx.Response:
        request.read()
        if seen is not None:
            seen.append(request)
        return httpx.Response(status, content=content) if content is not None else httpx.Response(status, json=body)

    service._http = httpx.Client(base_url=service._http.base_url, headers=service._http.headers, transport=httpx.MockTransport(handle))
    return service


def test_secret_key_goes_only_in_the_apikey_header() -> None:
    seen: list[httpx.Request] = []
    auth = answer(SupabaseAuth(URL, "sb_secret_x"), body={"user": {"id": "u1"}}, seen=seen)
    assert auth.check_password("a@example.com", "pw") == "u1"
    assert str(seen[0].url) == f"{URL}/auth/v1/token?grant_type=password"
    assert seen[0].headers["apikey"] == "sb_secret_x" and "authorization" not in seen[0].headers
    assert SupabaseAuth(URL, "eyOld")._http.headers["authorization"] == "Bearer eyOld"


def test_wrong_password_is_not_a_fault_but_other_refusals_are() -> None:
    assert answer(SupabaseAuth(URL, "k"), 400, {"error_code": "invalid_credentials"}).check_password("a", "b") is None
    for status, body in ((429, {"error_code": "over_request_rate_limit"}), (401, {"message": "Invalid API key"}), (500, {})):
        with pytest.raises(ServiceUnavailable):
            answer(SupabaseAuth(URL, "k"), status, body).check_password("a", "b")


def test_refusals_when_making_a_user() -> None:
    with pytest.raises(EmailTaken):
        answer(SupabaseAuth(URL, "k"), 422, {"error_code": "email_exists"}).create_user("a", "b")
    with pytest.raises(PasswordRefused):
        answer(SupabaseAuth(URL, "k"), 422, {"error_code": "weak_password"}).set_password("u1", "b")


def test_papers_are_stored_and_the_temporary_file_removed(tmp_path: Path) -> None:
    seen: list[httpx.Request] = []
    path = tmp_path / "abc.pdf"
    path.write_bytes(b"%PDF")
    files = answer(SupabaseStorage(URL, "k", "papers"), body={"Key": "papers/abc.pdf"}, seen=seen)
    assert files.keep(path, "application/pdf") == "abc.pdf" and not path.exists()
    assert seen[0].url.path == "/storage/v1/object/papers/abc.pdf"
    assert seen[0].content == b"%PDF" and seen[0].headers["content-type"] == "application/pdf"


def test_opening_papers() -> None:
    files = SupabaseStorage(URL, "k", "papers")
    assert b"".join(answer(files, content=b"%PDF").open("abc.pdf")) == b"%PDF"
    with pytest.raises(FileMissing):
        answer(files, 400, {"statusCode": "404", "error": "not_found", "message": "Object not found"}).open("abc.pdf")
    assert files.open("sample/fc-dec-2026-agenda.pdf").is_file()


def test_the_folder_for_papers_must_be_private() -> None:
    with pytest.raises(RuntimeError, match="public"):
        answer(SupabaseStorage(URL, "k", "papers"), body={"public": True}).ensure_bucket()
    seen: list[httpx.Request] = []

    def handle(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(400, json={"error": "Bucket not found"}) if request.method == "GET" else httpx.Response(200, json={})

    files = SupabaseStorage(URL, "k", "papers")
    files._http = httpx.Client(base_url=files._http.base_url, transport=httpx.MockTransport(handle))
    files.ensure_bucket()
    assert json.loads(seen[1].content) == {"id": "papers", "name": "papers", "public": False}
