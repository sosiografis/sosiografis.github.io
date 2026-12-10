#!/usr/bin/env python3
"""Penerjemah "pintu masuk" → variabel produksi (langkah `intent`).

Tiga sumber ide:
  • workflow_dispatch     → input `topik`, `rubrik`, `catatan`
  • issue berlabel        → judul issue + body (maks 4000 karakter)
  • komentar `@revisi …`  → memperbarui draf PR yang sudah ada

Semua nilai keluar lewat `GITHUB_OUTPUT` (bukan interpolasi shell) supaya isi
issue/komentar — yang bisa siapa pun tulis — tidak pernah menjadi kode.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common import rubric_id, slugify  # noqa: E402


def emit(key: str, value: str) -> None:
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a", encoding="utf-8") as fh:
            fh.write(f"{key}={value}\n")


def _is_rubric(value: str) -> bool:
    from common import RUBRIC_NAMES, slugify

    return value in RUBRIC_NAMES or slugify(value, "") in RUBRIC_NAMES


def clean(value: str, limit: int = 4000) -> str:
    return " ".join((value or "").split())[:limit]


def main() -> int:
    event = os.environ.get("EVENT", "")
    topic = ""
    note = ""
    rubric = "Kamus Saku"
    existing_slug = ""
    pr_number = ""

    if event == "workflow_dispatch":
        topic = clean(os.environ.get("INPUT_TOPIK", ""), 200)
        rubric = os.environ.get("INPUT_RUBRIK") or "Kamus Saku"
        note = clean(os.environ.get("INPUT_CATATAN", ""), 2000)
    elif event == "issues":
        topic = clean(os.environ.get("ISSUE_TITLE", ""), 200)
        raw_body = (os.environ.get("ISSUE_BODY") or "").strip()
        first_line = raw_body.splitlines()[0].strip() if raw_body else ""
        # Baris pertama body boleh berisi nama rubrik ("Bedah Gejala"), sisanya catatan.
        if first_line and len(first_line) <= 40 and _is_rubric(first_line):
            rubric = first_line
            raw_body = "\n".join(raw_body.splitlines()[1:]).strip()
        note = clean(raw_body, 3000)
    elif event == "issue_comment":
        comment = clean(os.environ.get("COMMENT_BODY", ""), 3000)
        note = comment.split("@revisi", 1)[-1].strip(" :—-")[:2000]
        pr_number = os.environ.get("PR_NUMBER", "")
        branch = os.environ.get("PR_BRANCH", "")
        if branch.startswith("draft/"):
            existing_slug = branch[len("draft/") :]
        topic = existing_slug.replace("-", " ")

    if not topic:
        print("Tidak ada topik yang bisa diproses.")
        emit("skip", "1")
        return 0

    slug = existing_slug or slugify(topic, "edisi-baru")
    branch = f"draft/{slug}"
    emit("skip", "0")
    emit("topic", topic)
    emit("rubric", rubric)
    emit("note", note)
    emit("slug", slug)
    emit("branch", branch)
    emit("existing_slug", existing_slug)
    emit("pr_number", pr_number)
    print(f"Topik: {topic} · rubrik: {rubric} · cabang: {branch}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
