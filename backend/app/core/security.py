"""Demo sessions and server-side role checks.

There are no passwords in this MVP: the demo sign-in picks one of four sample
users. What *is* real is the enforcement. The server issues a short-lived,
signed token (HS256, fixed algorithm) in an HttpOnly cookie, and every route
declares which roles may use it through FastAPI dependencies. Anything not
explicitly allowed is denied.

Production must replace demo sign-in with real accounts (Argon2id password
hashing, MFA for staff) before go-live: see docs/architecture.md.
"""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from typing import Any, Callable

import jwt
from fastapi import Depends, HTTPException, Request, Response, status

from app.core.config import Settings, get_settings
from app.services.store import Store, get_store

ALGORITHM = "HS256"
CSRF_HEADER = "X-Requested-With"
CSRF_VALUE = "CouncilConnect"
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


def issue_session(response: Response, user: dict[str, Any], settings: Settings) -> None:
    now = datetime.now(timezone.utc)
    token = jwt.encode(
        {"sub": user["id"], "role": user["role"], "iat": now, "exp": now + timedelta(minutes=settings.session_minutes)},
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
    store: Store = Depends(get_store),
) -> dict[str, Any]:
    unauthorized = HTTPException(status.HTTP_401_UNAUTHORIZED, "Please sign in.")
    token = request.cookies.get(settings.cookie_name)
    if not token:
        raise unauthorized
    try:
        claims = jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM], options={"require": ["exp", "sub"]})
    except jwt.InvalidTokenError:
        raise unauthorized from None
    user = store.get_demo_user(str(claims["sub"]))
    if user is None:  # fail closed: the role always comes from the server's own record
        raise unauthorized
    return user


def require_roles(*roles: str) -> Callable[..., dict[str, Any]]:
    allowed = set(roles)

    def checker(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
        if user["role"] not in allowed:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Your role does not allow this action.")
        return user

    return checker


any_signed_in = require_roles("councillor", "secretary", "management", "admin")
editors = require_roles("secretary", "admin")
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
    """Small in-memory sliding-window limiter (one process). Behind a proxy with
    several workers, also rate-limit at Nginx/Caddy: see docs/deployment.md."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, key: str, limit: int, window: float = 60.0) -> None:
        now = time.monotonic()
        with self._lock:
            hits = self._hits[key]
            while hits and now - hits[0] > window:
                hits.popleft()
            if len(hits) >= limit:
                retry = int(window - (now - hits[0])) + 1
                raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Too many sign-in attempts. Please wait a minute.",
                                    headers={"Retry-After": str(retry)})
            hits.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


login_limiter = RateLimiter()
