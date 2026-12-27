"""The two Supabase services the server calls: Auth (passwords) and Storage (papers).

Only the server holds the secret key. Browsers never talk to Supabase.
"""

from __future__ import annotations

import logging
from collections.abc import Iterator
from pathlib import Path
from typing import Any, Protocol

import httpx

from app.services.storage import FileMissing, sample_file

log = logging.getLogger("councilconnect")


class ServiceUnavailable(Exception):
    """Supabase did not answer, or refused our key."""


class EmailTaken(Exception):
    pass


class PasswordRefused(Exception):
    pass


class Identity(Protocol):
    """Keeps the passwords. The app itself never stores one."""

    def check_password(self, email: str, password: str) -> str | None:
        """The identity's user id, or None when the email or password is wrong."""

    def create_user(self, email: str, password: str) -> str: ...

    def set_password(self, user_id: str, password: str) -> None: ...

    def delete_user(self, user_id: str) -> None: ...


def _client(url: str, secret_key: str, path: str) -> httpx.Client:
    headers = {"apikey": secret_key}
    if secret_key.startswith("ey"):  # the older service_role key is a token and goes in both headers
        headers["Authorization"] = f"Bearer {secret_key}"
    return httpx.Client(base_url=url.rstrip("/") + path, headers=headers, timeout=httpx.Timeout(20, connect=10))


def _send(client: httpx.Client, method: str, path: str, **kwargs: Any) -> httpx.Response:
    try:
        return client.request(method, path, **kwargs)
    except httpx.HTTPError as exc:
        log.error("Supabase did not answer: %s", type(exc).__name__)
        raise ServiceUnavailable from exc


def _fail(response: httpx.Response) -> ServiceUnavailable:
    # Status and error code only: the body can repeat an email address.
    log.error("Supabase refused a request: %s %s", response.status_code, _error_code(response))
    return ServiceUnavailable()


def _error_code(response: httpx.Response) -> str:
    try:
        body = response.json()
    except ValueError:
        return ""
    return str(body.get("error_code") or body.get("error") or "") if isinstance(body, dict) else ""


class SupabaseAuth:
    def __init__(self, url: str, secret_key: str) -> None:
        self._http = _client(url, secret_key, "/auth/v1")

    def check_password(self, email: str, password: str) -> str | None:
        response = _send(self._http, "POST", "/token", params={"grant_type": "password"},
                         json={"email": email, "password": password})
        if response.status_code == 200:
            return str(response.json()["user"]["id"])  # we issue our own session; Supabase's tokens are dropped
        if response.status_code == 400 and _error_code(response) in {"invalid_credentials", "invalid_grant"}:
            return None
        raise _fail(response)

    def create_user(self, email: str, password: str) -> str:
        response = _send(self._http, "POST", "/admin/users", json={"email": email, "password": password, "email_confirm": True})
        if response.is_success:
            return str(response.json()["id"])
        if _error_code(response) in {"email_exists", "user_already_exists"}:
            raise EmailTaken
        if _error_code(response) == "weak_password":
            raise PasswordRefused
        raise _fail(response)

    def set_password(self, user_id: str, password: str) -> None:
        response = _send(self._http, "PUT", f"/admin/users/{user_id}", json={"password": password})
        if _error_code(response) in {"weak_password", "same_password"}:
            raise PasswordRefused
        if not response.is_success:
            raise _fail(response)

    def delete_user(self, user_id: str) -> None:
        response = _send(self._http, "DELETE", f"/admin/users/{user_id}")
        if not response.is_success and response.status_code != 404:
            raise _fail(response)


class SupabaseStorage:
    note = "Records are kept in the Supabase database and uploaded papers in a private Supabase folder."

    def __init__(self, url: str, secret_key: str, bucket: str) -> None:
        self._http = _client(url, secret_key, "/storage/v1")
        self.bucket = bucket

    def ensure_bucket(self) -> None:
        found = _send(self._http, "GET", f"/bucket/{self.bucket}")
        if found.is_success:
            if found.json().get("public"):
                raise RuntimeError(f"The Supabase bucket '{self.bucket}' is public. Make it private first.")
            return
        response = _send(self._http, "POST", "/bucket", json={"id": self.bucket, "name": self.bucket, "public": False})
        if not response.is_success:
            raise _fail(response)

    def keep(self, path: Path, mime: str) -> str:
        key = path.name  # already a random name
        try:
            with path.open("rb") as file:
                response = _send(self._http, "POST", f"/object/{self.bucket}/{key}", content=file,
                                 headers={"Content-Type": mime, "Content-Length": str(path.stat().st_size)})
        finally:
            path.unlink(missing_ok=True)
        if not response.is_success:
            raise _fail(response)
        return key

    def open(self, key: str) -> Path | Iterator[bytes]:
        if sample := sample_file(key):
            return sample
        try:
            response = self._http.send(self._http.build_request("GET", f"/object/authenticated/{self.bucket}/{key}"), stream=True)
        except httpx.HTTPError as exc:
            raise ServiceUnavailable from exc
        if response.is_success:
            return _stream(response)
        response.read()
        response.close()
        # Storage answers 400 with "not_found" inside for a missing file.
        if response.status_code == 404 or "not_found" in response.text.lower():
            raise FileMissing
        raise _fail(response)

    def delete(self, key: str) -> None:
        response = _send(self._http, "DELETE", f"/object/{self.bucket}/{key}")
        if not response.is_success:
            log.error("Could not remove a stored file: %s", response.status_code)


def _stream(response: httpx.Response) -> Iterator[bytes]:
    try:
        yield from response.iter_bytes(64 * 1024)
    finally:
        response.close()
