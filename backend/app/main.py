"""CouncilConnect API (MVP).

Run locally:   uvicorn app.main:app --reload
Production:    python -m app.prepare && uvicorn app.main:app   (see render.yaml)
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.api.v1 import accounts, auth, documents, meetings, records
from app.core.config import Settings, get_settings
from app.core.middleware import SecurityHeadersMiddleware, install_error_handlers
from app.core.website import add_website
from app.schemas.models import Health
from app.services.container import Services, build_services

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)  # it would log every call to Supabase


def create_app(settings: Settings | None = None, services: Services | None = None) -> FastAPI:
    settings = settings or get_settings()
    docs_on = not settings.is_production
    app = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        debug=False,
        docs_url="/docs" if docs_on else None,
        redoc_url=None,
        openapi_url="/openapi.json" if docs_on else None,
    )

    app.state.services = services or build_services(settings)

    # Order: the last added runs first. Host check -> CORS -> security headers -> routes.
    app.add_middleware(SecurityHeadersMiddleware, hsts=settings.cookie_secure)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Content-Type", "X-Requested-With"],
        max_age=600,
    )
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.allowed_hosts)
    install_error_handlers(app)

    def health() -> dict[str, str]:
        return {"status": "ok", "service": "councilconnect-api", "environment": settings.environment}

    app.add_api_route("/health", health, methods=["GET"], response_model=Health, tags=["health"])

    v1 = APIRouter(prefix="/api/v1")
    # Also under /api/v1 so a same-origin proxy (Vite) that only forwards /api/* can reach it.
    v1.add_api_route("/health", health, methods=["GET"], response_model=Health, tags=["health"])
    v1.include_router(auth.router)
    v1.include_router(accounts.router)
    v1.include_router(meetings.router)
    v1.include_router(documents.router)
    v1.include_router(records.router)
    app.include_router(v1)
    if settings.website_dir:
        add_website(app, settings.website_dir)
    return app


app = create_app()
