"""Where uploaded papers are kept: a private Supabase bucket, or a local folder for development.

Files are only ever handed out by the API after a role check. The sample papers
ship with the code and are read from there.
"""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path
from typing import Protocol

from app.sample_data import seed as seed_module

SAMPLE_FILES = Path(seed_module.__file__).resolve().parent / "files"
SAMPLE_PREFIX = "sample/"


class FileMissing(Exception):
    pass


class FileStorage(Protocol):
    note: str

    def keep(self, path: Path, mime: str) -> str:
        """Store a checked upload and return its key. The temporary file is used up."""

    def open(self, key: str) -> Path | Iterator[bytes]: ...

    def delete(self, key: str) -> None: ...


def sample_file(key: str) -> Path | None:
    if not key.startswith(SAMPLE_PREFIX):
        return None
    return SAMPLE_FILES / Path(key.removeprefix(SAMPLE_PREFIX)).name


class LocalStorage:
    note = ("Records are held in memory and reset when the server restarts. Uploaded files are kept in a local folder "
            "for development only and are lost on redeploy.")

    def __init__(self, folder: Path) -> None:
        self.folder = folder

    def keep(self, path: Path, mime: str) -> str:
        return path.name  # save_upload already put it in the folder

    def open(self, key: str) -> Path:
        path = sample_file(key) or self.folder / Path(key).name
        if not path.is_file():
            raise FileMissing
        return path

    def delete(self, key: str) -> None:
        (self.folder / Path(key).name).unlink(missing_ok=True)
