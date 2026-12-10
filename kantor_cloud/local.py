#!/usr/bin/env python3
"""Kantor Virtual — jalur lokal (tanpa GitHub Actions).

Dipakai bila setelan izin Actions organisasi belum terbuka, atau saat ingin
melihat hasil produksi sebelum apa pun masuk ke GitHub.

Contoh:
    python kantor_cloud/local.py "Uang rokok dan solidaritas warung" \
        --rubrik "Bedah Gejala" --ship

Tanpa `--ship`, semuanya hanya ditulis ke folder kerja (tidak di-commit).
Dengan `--ship`, hasilnya di-commit ke cabang `draft/<slug>`, di-push, lalu
dibukakan Pull Request draft lewat `gh` — sama seperti Pintu 1.
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common import REPO_ROOT, rubric_id, rubric_name, slugify  # noqa: E402


def sh(cmd: list[str], check: bool = True) -> subprocess.CompletedProcess:
    res = subprocess.run(cmd, cwd=REPO_ROOT, capture_output=True, text=True)
    if check and res.returncode != 0:
        raise SystemExit(f"gagal: {' '.join(cmd)}\n{res.stderr.strip()}")
    return res


def main() -> int:
    ap = argparse.ArgumentParser(description="Produksi satu edisi Sosiografis di komputer lokal.")
    ap.add_argument("topik", help="topik edisi, mis. \"Uang rokok dan solidaritas warung\"")
    ap.add_argument("--rubrik", default="Kamus Saku", help="nama atau id rubrik")
    ap.add_argument("--catatan", default="", help="arahan tambahan untuk Bima")
    ap.add_argument("--ship", action="store_true", help="commit ke cabang draft/<slug>, push, buka PR draft")
    ap.add_argument("--skip-video", action="store_true", help="lewati narasi TikTok (lebih cepat)")
    args = ap.parse_args()

    topik = " ".join(args.topik.split())
    if not topik:
        raise SystemExit("Topik kosong.")
    slug = slugify(topik)
    rid = rubric_id(args.rubrik)
    branch = f"draft/{slug}"

    if args.ship:
        dirty = sh(["git", "status", "--porcelain"]).stdout.strip()
        if dirty:
            raise SystemExit("Folder kerja belum bersih. Commit atau `git stash` dulu, lalu jalankan ulang.")

    os.environ.update(
        {
            "TOPIC": topik,
            "RUBRIC": rubric_name(rid),
            "NOTE": args.catatan,
        }
    )
    if args.skip_video:
        os.environ["TIKTOK_VOICE"] = ""

    print(f"→ Produksi: {topik} · {rubric_name(rid)}")
    from cloud_produce import main as produce_main

    code = produce_main()
    if code != 0:
        return code

    social = REPO_ROOT / "assets" / "social" / slug
    print(f"\nHasil ada di: {social}")
    print(f"Slide      : {len(list(social.glob('slide_*.png')))} PNG 1080×1350")
    print(f"Sampul     : assets/img/{slug}.png")
    print(f"Badan PR   : .pr_body_tmp.md")
    print(f"Halaman    : _site/edisi/{slug}/index.html (hasil `node build.js`)")

    if not args.ship:
        print("\nBelum di-commit. Tinjau dulu, lalu jalankan lagi dengan --ship bila setuju.")
        return 0

    print("\n→ Menerbitkan ke GitHub…")
    sh(["git", "checkout", "-B", branch])
    body = (REPO_ROOT / ".pr_body_tmp.md").read_text(encoding="utf-8")
    sh(["git", "add", "-A"])
    sh(["git", "commit", "-m", f"Draf edisi: {topik}"])
    sh(["git", "push", "-u", "origin", branch])
    Path("/tmp/kantor_pr_body.md").write_text(body, encoding="utf-8")
    res = sh(
        [
            "gh", "pr", "create", "--draft", "--base", "main", "--head", branch,
            "--title", f"Draf edisi · {topik}",
            "--body-file", "/tmp/kantor_pr_body.md",
        ]
    )
    print(res.stdout.strip())
    print("\nTinjau PR-nya di GitHub. Merge = terbit (Pages), lalu distribusi jalan otomatis.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
