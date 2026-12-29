"""Serves the built website (frontend/dist), so the pages and the API share one address."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, HTTPException, status
from fastapi.responses import FileResponse

PAGE_POLICY = (
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
    "frame-src 'self' blob:; connect-src 'self'; object-src 'none'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'"
)


def add_website(app: FastAPI, folder: Path) -> None:
    """Add this last: it answers every address the API does not."""
    root = folder.resolve()
    index = root / "index.html"
    if not index.is_file():
        raise RuntimeError(f"No website in {root}. Build it first: npm run build in frontend/")

    @app.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
    def website(path: str) -> FileResponse:
        file = (root / path).resolve()
        found = file.is_relative_to(root) and file.is_file()
        if not found and path.startswith(("api/", "assets/")):
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found.")
        # Built assets have a new name whenever they change; everything else is checked for a newer copy.
        cache = "public, max-age=31536000, immutable" if path.startswith("assets/") else "no-cache"
        # Any other address, such as /meetings/123, is a page of the app itself.
        return FileResponse(file if found else index, headers={"Content-Security-Policy": PAGE_POLICY, "Cache-Control": cache})
