from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status

from app.api.deps import store_errors
from app.core.config import Settings, get_settings
from app.core.security import (
    clear_session,
    csrf_guard,
    failed_logins,
    get_current_user,
    issue_session,
    login_limiter,
    signed_in_even_with_temporary_password,
)
from app.schemas.models import DemoLoginIn, PasswordChangeIn, PasswordLoginIn, SessionUser, SignInOptions
from app.services.container import Services, get_services

router = APIRouter(prefix="/auth", tags=["auth"])

FAILED_LOGINS = 8  # wrong passwords for one account ...
FAILED_WINDOW = 15 * 60.0  # ... within this many seconds


def _demo_enabled(settings: Settings = Depends(get_settings)) -> None:
    if not settings.demo_login_enabled:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found.")


def _limit_by_address(request: Request, settings: Settings = Depends(get_settings)) -> None:
    client = request.client.host if request.client else "unknown"
    login_limiter.check(f"login:{client}", settings.login_rate_limit_per_minute)


def session_user(user: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in user.items() if k not in {"sessionVersion", "active"}}


@router.get("/options", response_model=SignInOptions)
def sign_in_options(settings: Settings = Depends(get_settings), services: Services = Depends(get_services)) -> dict[str, Any]:
    if services.accounts is None and settings.demo_login_enabled:
        return {"method": "demo", "demoUsers": services.records.read().demo_users}
    return {"method": "password"}


@router.post("/demo-login", response_model=SessionUser,
             dependencies=[Depends(_demo_enabled), Depends(csrf_guard), Depends(_limit_by_address)])
def demo_login(
    body: DemoLoginIn,
    response: Response,
    settings: Settings = Depends(get_settings),
    services: Services = Depends(get_services),
) -> dict[str, Any]:
    user = services.records.read().get_demo_user(body.user_id)
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sign-in failed.")
    issue_session(response, user, settings)
    return user


@router.post("/login", response_model=SessionUser, dependencies=[Depends(csrf_guard), Depends(_limit_by_address)])
def login(
    body: PasswordLoginIn,
    response: Response,
    settings: Settings = Depends(get_settings),
    services: Services = Depends(get_services),
) -> dict[str, Any]:
    if services.accounts is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found.")
    failed_logins.refuse_if_full(body.email, FAILED_LOGINS, FAILED_WINDOW)
    with store_errors():
        user = services.accounts.sign_in(body.email, body.password)
    if user is None:
        failed_logins.add(body.email)
        services.records.log({"actor_id": None, "actor_name": body.email, "action": "Failed sign-in", "target": ""})
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "The email address or password is not correct.")
    failed_logins.forget(body.email)
    services.records.log({"actor_id": user["id"], "actor_name": user["name"], "action": "Signed in", "target": ""})
    issue_session(response, user, settings)
    return session_user(user)


@router.post("/password", response_model=SessionUser, dependencies=[Depends(csrf_guard)])
def change_password(
    body: PasswordChangeIn,
    response: Response,
    user: dict[str, Any] = Depends(signed_in_even_with_temporary_password),
    settings: Settings = Depends(get_settings),
    services: Services = Depends(get_services),
) -> dict[str, Any]:
    if services.accounts is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found.")
    login_limiter.check(f"password:{user['id']}", 10)
    with store_errors():
        user = services.accounts.change_password(user["id"], body.current_password, body.new_password)
    services.records.log({"actor_id": user["id"], "actor_name": user["name"], "action": "Changed own password", "target": ""})
    issue_session(response, user, settings)  # every other session has just ended
    return session_user(user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(csrf_guard)])
def logout(response: Response, settings: Settings = Depends(get_settings)) -> Response:
    clear_session(response, settings)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.get("/me", response_model=SessionUser)
def me(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    return session_user(user)
