"""Upload validation and storage.

- Type is decided from the file's real content (magic bytes), and must also
  match the extension the user gave, so "report.pdf.exe" or a renamed script fails.
- Size is enforced while reading, so an oversized upload is never held in full.
- Files are saved under a random name in UPLOAD_DIR, which is outside any
  web root and never served directly. Downloads go through the API.
"""

from __future__ import annotations

import re
import unicodedata
import uuid
from dataclasses import dataclass
from pathlib import Path

import filetype
from fastapi import UploadFile

CHUNK = 1024 * 1024


@dataclass(frozen=True)
class FileRule:
    kind: str  # pdf | docx | xlsx | pptx | image
    extensions: tuple[str, ...]
    mime: str


ALLOWED: dict[str, FileRule] = {
    "application/pdf": FileRule("pdf", ("pdf",), "application/pdf"),
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": FileRule(
        "docx", ("docx",), "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": FileRule(
        "xlsx", ("xlsx",), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": FileRule(
        "pptx", ("pptx",), "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
    "image/png": FileRule("image", ("png",), "image/png"),
    "image/jpeg": FileRule("image", ("jpg", "jpeg"), "image/jpeg"),
}

MIME_BY_KIND_EXT = {ext: rule.mime for rule in ALLOWED.values() for ext in rule.extensions}


class UploadRejected(Exception):
    def __init__(self, status_code: int, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.message = message


def safe_display_name(name: str | None) -> str:
    """A tidy name for showing and for Content-Disposition. Never used as a path."""
    name = unicodedata.normalize("NFKD", name or "document").encode("ascii", "ignore").decode()
    name = Path(name.replace("\\", "/")).name  # drop any directory part
    stem, dot, ext = name.rpartition(".")
    if not dot:
        stem, ext = name, ""
    stem = re.sub(r"[^A-Za-z0-9._-]+", "-", stem).strip(".-")[:80] or "document"
    ext = re.sub(r"[^A-Za-z0-9]", "", ext)[:5].lower()
    return f"{stem}.{ext}" if ext else stem


async def save_upload(upload: UploadFile, upload_dir: Path, max_bytes: int) -> tuple[Path, FileRule, str, int]:
    display = safe_display_name(upload.filename)
    ext = display.rsplit(".", 1)[-1].lower() if "." in display else ""
    if ext not in MIME_BY_KIND_EXT:
        raise UploadRejected(415, "This file type is not accepted. Use PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), PNG or JPG.")

    upload_dir.mkdir(parents=True, exist_ok=True)
    tmp = upload_dir / f".incoming-{uuid.uuid4().hex}"
    size = 0
    try:
        with tmp.open("wb") as out:
            while chunk := await upload.read(CHUNK):
                size += len(chunk)
                if size > max_bytes:
                    raise UploadRejected(413, f"The file is larger than the {max_bytes // (1024 * 1024)} MB limit.")
                out.write(chunk)
        if size == 0:
            raise UploadRejected(400, "The file is empty.")

        detected = filetype.guess(str(tmp))
        rule = ALLOWED.get(detected.mime) if detected else None
        if rule is None:
            raise UploadRejected(415, "The file's content is not an accepted document type.")
        if ext not in rule.extensions:
            raise UploadRejected(415, f"The file name says .{ext}, but the content is a {rule.kind.upper()} file. Please check the file.")

        final = upload_dir / f"{uuid.uuid4().hex}.{rule.extensions[0]}"
        tmp.replace(final)
        return final, rule, display, size
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise
