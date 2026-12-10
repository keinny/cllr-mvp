from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status

from app.core.config import Settings, get_settings
from app.core.security import clear_session, csrf_guard, get_current_user, issue_session, login_limiter
from app.schemas.models import DemoLoginIn, DemoUser
from app.services.store import Store, get_store

router = APIRouter(prefix="/auth", tags=["auth"])


def _demo_enabled(settings: Settings = Depends(get_settings)) -> None:
    if not settings.demo_login_enabled:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found.")


@router.get("/demo-users", response_model=list[DemoUser], dependencies=[Depends(_demo_enabled)])
def demo_users(store: Store = Depends(get_store)) -> list[dict[str, Any]]:
    return store.demo_users


@router.post("/demo-login", response_model=DemoUser, dependencies=[Depends(_demo_enabled), Depends(csrf_guard)])
def demo_login(
    body: DemoLoginIn,
    request: Request,
    response: Response,
    settings: Settings = Depends(get_settings),
    store: Store = Depends(get_store),
) -> dict[str, Any]:
    client = request.client.host if request.client else "unknown"
    login_limiter.check(f"login:{client}", settings.login_rate_limit_per_minute)
    user = store.get_demo_user(body.user_id)
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sign-in failed.")
    issue_session(response, user, settings)
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(csrf_guard)])
def logout(response: Response, settings: Settings = Depends(get_settings)) -> Response:
    clear_session(response, settings)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.get("/me", response_model=DemoUser)
def me(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    return user
