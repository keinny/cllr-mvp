"""Sessions and server-side role checks.

Signing in (api/v1/auth.py) gives the browser a short-lived, signed token (HS256,
fixed algorithm) in an HttpOnly cookie. The token only says who the person is:
their role, and whether the account is still on, are read from the server's own
record on every request. Every route declares which roles may use it, and anything
not explicitly allowed is denied.
"""

from __future__ import annotations

import threading
import time
from collections import deque
from datetime import datetime, timedelta, timezone
from typing import Any, Callable

import jwt
from fastapi import Depends, HTTPException, Request, Response, status

from app.core.config import Settings, get_settings
from app.services.container import Services, get_services
from app.services.records import RecordsSession

ALGORITHM = "HS256"
CSRF_HEADER = "X-Requested-With"
CSRF_VALUE = "CouncilConnect"
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


def issue_session(response: Response, user: dict[str, Any], settings: Settings) -> None:
    now = datetime.now(timezone.utc)
    token = jwt.encode(
        {"sub": user["id"], "ver": user.get("sessionVersion", 0), "iat": now, "exp": now + timedelta(minutes=settings.session_minutes)},
        settings.secret_key,
        algorithm=ALGORITHM,
    )
    response.set_cookie(
        settings.cookie_name,
        token,
        max_age=settings.session_minutes * 60,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        path="/",
    )


def clear_session(response: Response, settings: Settings) -> None:
    response.delete_cookie(settings.cookie_name, path="/", secure=settings.cookie_secure,
                           httponly=True, samesite=settings.cookie_samesite)


def get_current_user(
    request: Request,
    settings: Settings = Depends(get_settings),
    services: Services = Depends(get_services),
) -> dict[str, Any]:
    unauthorized = HTTPException(status.HTTP_401_UNAUTHORIZED, "Please sign in.")
    token = request.cookies.get(settings.cookie_name)
    if not token:
        raise unauthorized
    try:
        claims = jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM], options={"require": ["exp", "sub"]})
    except jwt.InvalidTokenError:
        raise unauthorized from None
    user_id = str(claims["sub"])
    if services.accounts is not None:
        user = services.accounts.find(user_id)
        # Switched-off accounts, and sessions from before a password change, end here.
        if user is None or not user["active"] or user["sessionVersion"] != claims.get("ver"):
            raise unauthorized
    else:
        user = services.records.read().get_demo_user(user_id) if settings.demo_login_enabled else None
        if user is None:
            raise unauthorized
    request.state.user = user
    return user


signed_in_even_with_temporary_password = get_current_user


def get_store(request: Request, services: Services = Depends(get_services)) -> RecordsSession:
    return RecordsSession(services.records, actor=lambda: request.state.user)


def require_roles(*roles: str) -> Callable[..., dict[str, Any]]:
    allowed = set(roles)

    def checker(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
        if user.get("mustChangePassword"):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Choose your own password first.")
        if user["role"] not in allowed:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Your role does not allow this action.")
        return user

    return checker


any_signed_in = require_roles("councillor", "clerk", "secretary", "management", "admin")
editors = require_roles("secretary", "admin")
minute_takers = require_roles("clerk", "secretary", "admin")  # a clerk for committee meetings only: see Store.check_clerk
schedulers = require_roles("clerk", "admin")  # set up meetings and events in the Council Calendar
admins = require_roles("admin")


async def csrf_guard(request: Request) -> None:
    """State-changing requests must carry a custom header.

    Browsers cannot add a custom header to a cross-site request without a CORS
    preflight, and CORS only allows our own front end, so a forged form post
    from another site fails here even though the session cookie is sent.
    """
    if request.method not in SAFE_METHODS and request.headers.get(CSRF_HEADER) != CSRF_VALUE:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Missing request header.")


class RateLimiter:
    """Small in-memory sliding-window limiter. It counts per process, so run one worker
    (render.yaml does) or also limit at the proxy."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def check(self, key: str, limit: int, window: float = 60.0) -> None:
        """Count this attempt, or refuse it when there have been too many."""
        self.refuse_if_full(key, limit, window)
        self.add(key)

    def refuse_if_full(self, key: str, limit: int, window: float) -> None:
        now = time.monotonic()
        with self._lock:
            hits = self._hits.get(key)
            while hits and now - hits[0] > window:
                hits.popleft()
            if hits and len(hits) >= limit:
                retry = int(window - (now - hits[0])) + 1
                wait = "a minute" if retry <= 60 else f"{retry // 60 + 1} minutes"
                raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, f"Too many sign-in attempts. Please wait {wait}.",
                                    headers={"Retry-After": str(retry)})

    def add(self, key: str) -> None:
        with self._lock:
            if len(self._hits) >= 10_000:  # made-up addresses must not fill the memory
                self._hits = {k: v for k, v in self._hits.items() if v and time.monotonic() - v[-1] < 900}
            self._hits.setdefault(key, deque(maxlen=1000)).append(time.monotonic())

    def forget(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


login_limiter = RateLimiter()
failed_logins = RateLimiter()
