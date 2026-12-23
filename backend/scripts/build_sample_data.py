"""Generate the fictional sample files and export the seed for the frontend.

    python scripts/build_sample_data.py

Writes:
  backend/app/sample_data/files/*        sample PDFs, a .docx and a .xlsx
  frontend/public/sample-docs/*          the same files, for frontend-only demo mode
  frontend/src/data/seed.json            the seed with real file sizes filled in

Uses only the standard library. Every file is stamped as fictional sample data.
"""

from __future__ import annotations

import io
import json
import shutil
import sys
import textwrap
import zipfile
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
ROOT = BACKEND.parent
sys.path.insert(0, str(BACKEND))

from app.sample_data.seed import COUNCIL_NAME, MEETINGS, seed  # noqa: E402

FILES_DIR = BACKEND / "app" / "sample_data" / "files"
FRONT_DOCS = ROOT / "frontend" / "public" / "sample-docs"
FRONT_SEED = ROOT / "frontend" / "src" / "data" / "seed.json"

BANNER = "SAMPLE DOCUMENT - FICTIONAL DEMONSTRATION DATA - NOT AN OFFICIAL COUNCIL RECORD"


# ------------------------------------------------------------------ PDF


def _pdf_escape(text: str) -> str:
    return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def make_pdf(title: str, subtitle: str, paragraphs: list[str]) -> bytes:
    """A small, valid, multi-page PDF using the built-in Helvetica font."""
    lines: list[tuple[str, int, bool]] = []  # text, size, bold
    for paragraph in paragraphs:
        for wrapped in textwrap.wrap(paragraph, 88) or [""]:
            lines.append((wrapped, 11, False))
        lines.append(("", 11, False))

    per_page = 38  # leaves room for a three-line title on the first page
    pages = [lines[i : i + per_page] for i in range(0, max(len(lines), 1), per_page)] or [[]]

    objects: list[bytes] = []

    def add(obj: bytes) -> int:
        objects.append(obj)
        return len(objects)

    font = add(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    bold = add(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>")
    pages_id = len(objects) + 1 + 2 * len(pages)  # reserved after page/content pairs
    page_ids = []
    for number, page_lines in enumerate(pages, start=1):
        ops = ["BT", "/F2 8 Tf", "1 0 0 rg", "50 810 Td", f"({_pdf_escape(BANNER)}) Tj", "ET"]
        ops += ["0 0 0 rg", "BT", "/F2 10 Tf", "50 785 Td", f"({_pdf_escape(COUNCIL_NAME.upper())}) Tj", "ET"]
        y = 760
        if number == 1:
            for title_line in textwrap.wrap(title, 56):
                ops += ["BT", "/F2 16 Tf", f"50 {y} Td", f"({_pdf_escape(title_line)}) Tj", "ET"]
                y -= 20
            ops += ["BT", "/F1 11 Tf", f"50 {y} Td", f"({_pdf_escape(subtitle[:95])}) Tj", "ET"]
            y -= 30
        for text, size, is_bold in page_lines:
            ops += ["BT", f"/{'F2' if is_bold else 'F1'} {size} Tf", f"50 {y} Td", f"({_pdf_escape(text)}) Tj", "ET"]
            y -= 16
        ops += ["BT", "/F1 8 Tf", "50 30 Td", f"(Page {number} of {len(pages)}) Tj", "ET"]
        stream = "\n".join(ops).encode("latin-1", "replace")
        content = add(b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream")
        page_ids.append(
            add(
                b"<< /Type /Page /Parent %d 0 R /MediaBox [0 0 595 842] "
                b"/Resources << /Font << /F1 %d 0 R /F2 %d 0 R >> >> /Contents %d 0 R >>"
                % (pages_id, font, bold, content)
            )
        )
    kids = " ".join(f"{p} 0 R" for p in page_ids).encode()
    assert add(b"<< /Type /Pages /Kids [" + kids + b"] /Count %d >>" % len(page_ids)) == pages_id
    catalog = add(b"<< /Type /Catalog /Pages %d 0 R >>" % pages_id)

    out = io.BytesIO()
    out.write(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = []
    for index, obj in enumerate(objects, start=1):
        offsets.append(out.tell())
        out.write(b"%d 0 obj\n" % index + obj + b"\nendobj\n")
    xref = out.tell()
    out.write(b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1))
    for offset in offsets:
        out.write(b"%010d 00000 n \n" % offset)
    out.write(b"trailer\n<< /Size %d /Root %d 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objects) + 1, catalog, xref))
    return out.getvalue()


# ------------------------------------------------------------------ Office files


def make_docx(title: str, paragraphs: list[str]) -> bytes:
    def para(text: str) -> str:
        safe = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        return f'<w:p><w:r><w:t xml:space="preserve">{safe}</w:t></w:r></w:p>'

    body = "".join(para(t) for t in [BANNER, COUNCIL_NAME, title, *paragraphs])
    files = {
        "[Content_Types].xml": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
            "</Types>"
        ),
        "_rels/.rels": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
            "</Relationships>"
        ),
        "word/document.xml": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            f"<w:body>{body}</w:body></w:document>"
        ),
    }
    return _zip(files)


def make_xlsx(rows: list[list[str | int]]) -> bytes:
    def cell(value: str | int, ref: str) -> str:
        if isinstance(value, int):
            return f'<c r="{ref}"><v>{value}</v></c>'
        safe = str(value).replace("&", "&amp;").replace("<", "&lt;")
        return f'<c r="{ref}" t="inlineStr"><is><t>{safe}</t></is></c>'

    sheet_rows = "".join(
        f'<row r="{r}">' + "".join(cell(v, f"{chr(65 + c)}{r}") for c, v in enumerate(row)) + "</row>"
        for r, row in enumerate(rows, start=1)
    )
    files = {
        "[Content_Types].xml": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            "</Types>"
        ),
        "_rels/.rels": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            "</Relationships>"
        ),
        "xl/workbook.xml": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            '<sheets><sheet name="Sample" sheetId="1" r:id="rId1"/></sheets></workbook>'
        ),
        "xl/_rels/workbook.xml.rels": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
            "</Relationships>"
        ),
        "xl/worksheets/sheet1.xml": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            f"<sheetData>{sheet_rows}</sheetData></worksheet>"
        ),
    }
    return _zip(files)


def _zip(files: dict[str, str]) -> bytes:
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name, content in files.items():
            z.writestr(name, content)
    return out.getvalue()


# ------------------------------------------------------------------ content


def paragraphs_for(doc: dict) -> list[str]:
    meeting = next((m for m in MEETINGS if m["id"] == doc["meetingId"]), None)
    lines = [
        f"Category: {doc['category']}.  Version: {doc['version']}.  Department: {doc.get('department') or 'N/A'}.",
    ]
    if meeting:
        lines.append(f"Meeting: {meeting['title']} ({meeting['reference']}), {meeting['date']} at {meeting['startTime']} hours, {meeting['venue']}.")
    if doc.get("description"):
        lines.append(doc["description"])
    if doc.get("demoFigureZmw"):
        lines.append(f"Illustrative total (fictional demonstration figure): K {doc['demoFigureZmw']:,} (ZMW).")
    lines += [
        "1. PURPOSE",
        "This paper is placeholder content created to demonstrate how meeting papers are read on a tablet "
        "in CouncilConnect. It does not contain real council information.",
        "2. BACKGROUND",
        "In a live deployment this section would set out the background to the matter, previous decisions of "
        "Council and the legal or policy framework that applies.",
        "3. CONSIDERATIONS",
        "Financial, legal, social and environmental considerations would be summarised here by the responsible department.",
        "4. RECOMMENDATION",
        "That Council notes the contents of this sample paper. (Illustrative wording only; any decision of Council "
        "is recorded in the confirmed minutes and the resolutions register.)",
    ]
    if doc["version"] > 1:
        lines.insert(1, "REVISED VERSION: this paper replaces an earlier version, which remains visible in the version history.")
    return lines


def main() -> None:
    data = seed()
    FILES_DIR.mkdir(parents=True, exist_ok=True)
    built: dict[str, bytes] = {}
    for doc in data["documents"]:
        name = doc["fileName"]
        if name in built:
            continue
        paragraphs = paragraphs_for(doc)
        if doc["fileKind"] == "pdf":
            built[name] = make_pdf(doc["title"], f"{doc['category']} | version {doc['version']}", paragraphs)
        elif doc["fileKind"] == "docx":
            built[name] = make_docx(doc["title"], paragraphs)
        elif doc["fileKind"] == "xlsx":
            built[name] = make_xlsx([
                [BANNER], ["Department", "2026 approved (K)", "2027 draft (K)"],
                ["Office of the Town Clerk", 9_800_000, 10_400_000], ["Finance", 12_100_000, 12_900_000],
                ["Engineering Services", 54_600_000, 61_200_000], ["Public Health", 21_300_000, 23_000_000],
                ["Planning and Development", 8_900_000, 9_700_000],
            ])
        else:
            raise SystemExit(f"No generator for {name}")

    for name, content in built.items():
        (FILES_DIR / name).write_bytes(content)
    for doc in data["documents"]:
        doc["sizeBytes"] = len(built[doc["fileName"]])

    if FRONT_DOCS.parent.exists():
        FRONT_DOCS.mkdir(parents=True, exist_ok=True)
        for name in built:
            shutil.copyfile(FILES_DIR / name, FRONT_DOCS / name)
    FRONT_SEED.parent.mkdir(parents=True, exist_ok=True)
    FRONT_SEED.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Built {len(built)} sample files; seed written to {FRONT_SEED.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
