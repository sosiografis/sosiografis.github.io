#!/usr/bin/env python3
"""Orchestrator Job 2 — Pintu 2: distribusi otomatis setelah PR di-merge.

Langkah: baca `assets/social/<slug>/edition.json` yang baru masuk ke branch
utama → tunggu GitHub Pages sampai aset gambar benar-benar 200 → posting ke
Buffer (IG carousel, utas X, TikTok) → notifikasi Telegram & webhook Sheets.
"""

from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))

from agents import notify_sheets, run_tari_publish, send_telegram  # noqa: E402
from common import REPO_ROOT, SITE_URL, read_json, write_json  # noqa: E402

LOG: list[str] = []


def log(message: str) -> None:
    LOG.append(message)
    print(message, flush=True)


def changed_slugs() -> list[str]:
    """Slug yang `assets/social/<slug>/edition.json`-nya baru masuk lewat merge."""
    try:
        res = subprocess.run(
            ["git", "diff-tree", "--no-commit-id", "--name-only", "-r", "-m", "HEAD"],
            cwd=REPO_ROOT,
            check=True,
            capture_output=True,
            text=True,
            timeout=120,
        )
    except (OSError, subprocess.CalledProcessError) as err:
        log(f"git diff-tree gagal: {err}")
        return []
    slugs = set()
    for line in res.stdout.splitlines():
        parts = Path(line.strip()).parts
        if len(parts) == 4 and parts[0] == "assets" and parts[1] == "social" and parts[3] == "edition.json":
            slugs.add(parts[2])
    return sorted(slugs)


def wait_for_pages(slug: str, timeout: int = 300, interval: int = 15) -> bool:
    url = f"{SITE_URL}/assets/social/{slug}/slide_01.png"
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            resp = requests.head(url, timeout=20, allow_redirects=True)
            if resp.status_code == 200:
                log(f"Pages siap: {url} → 200.")
                return True
            log(f"Menunggu Pages ({resp.status_code}): {url}")
        except requests.RequestException as err:
            log(f"Menunggu Pages (galat koneksi: {err})")
        time.sleep(interval)
    log(f"Pages belum siap setelah {timeout} detik: {url}")
    return False


def main() -> int:
    slugs = changed_slugs()
    if not slugs:
        log("Tidak ada edition.json baru pada merge ini — tidak ada yang didistribusikan.")
        return 0
    log(f"Slug terdeteksi: {', '.join(slugs)}")

    for slug in slugs:
        data_path = REPO_ROOT / "assets" / "social" / slug / "edition.json"
        payload = read_json(data_path)
        if not payload:
            log(f"{slug}: edition.json tidak terbaca, dilewati.")
            continue
        edition = payload.get("edition", {})
        if not wait_for_pages(slug):
            send_telegram(
                f"⚠️ Distribusi *{edition.get('title', slug)}* ditunda: aset belum aktif di GitHub Pages.\n"
                "Jalankan ulang workflow *2-terbit-otomatis* setelah beberapa menit.",
                LOG,
            )
            continue

        result = run_tari_publish(edition, LOG)
        payload.setdefault("distribution", {})
        payload["distribution"] = {
            "ok": result.get("ok", False),
            "results": result.get("results", {}),
            "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        }
        write_json(data_path, payload)

        status = "✅ terdistribusi" if result.get("ok") else "⚠️ sebagian gagal / kunci belum diatur"
        send_telegram(
            f"*{edition.get('edition_code', 'Edisi')}* — {edition.get('title', slug)}\n"
            f"Distribusi: {status}\n{SITE_URL}/edisi/{slug}/",
            LOG,
        )
        notify_sheets(
            {
                "slug": slug,
                "title": edition.get("title", ""),
                "rubric": edition.get("rubric", ""),
                "date": edition.get("date", ""),
                "qa_score": payload.get("qa", {}).get("score"),
                "distribution_ok": result.get("ok", False),
                "url": f"{SITE_URL}/edisi/{slug}/",
            },
            LOG,
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
