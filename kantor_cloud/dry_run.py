#!/usr/bin/env python3
"""Uji kering Kantor Virtual — pemeriksaan §8.3 sebelum workflow dipakai.

Menjalankan seluruh rantai produksi di **salinan sementara** repo (bukan di
working tree asli), lalu memeriksa:
  1. YAML kedua workflow sah (`yaml.safe_load`).
  2. Slide PNG 1080×1350, tepi kertas bersih, tanpa bidang kosong besar.
  3. Caption sampul tidak terpotong di tepi kanan.
  4. `edisi/<slug>/index.html`, `edition.json`, `.pr_body_tmp.md`, `feed.xml`.
  5. Caption/X/TikTok tidak melewati batas platform.
  6. Tidak ada berkas sementara yang tertinggal.

Jalankan:  python kantor_cloud/dry_run.py [topik]
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common import RGB  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SKIP = {".git", "_site", "node_modules", "__pycache__", ".venv", "assets/social"}
PAPER = RGB["paper"]

failures: list[str] = []
checks = 0


def check(ok: bool, label: str, detail: str = "") -> None:
    global checks
    checks += 1
    mark = "OK  " if ok else "GAGAL"
    print(f"[{mark}] {label}{(' — ' + detail) if detail and not ok else ''}")
    if not ok:
        failures.append(f"{label}{(' — ' + detail) if detail else ''}")


def check_yaml() -> None:
    try:
        import yaml
    except ImportError:
        check(False, "PyYAML tersedia", "pip install -r kantor_cloud/requirements.txt")
        return
    for name in ("1-produksi-edisi.yml", "2-terbit-otomatis.yml"):
        path = ROOT / ".github" / "workflows" / name
        try:
            data = yaml.safe_load(path.read_text(encoding="utf-8"))
        except Exception as err:  # noqa: BLE001
            check(False, f"YAML valid: {name}", str(err))
            continue
        check(isinstance(data, dict) and "jobs" in data, f"YAML valid: {name}")
        job = next(iter(data["jobs"].values()))
        cond = json.dumps(job.get("if", ""))
        check("github.actor == github.repository_owner" in cond, f"Guard pemilik akun: {name}")
        # repo organisasi: pemilik repo bukan actor, jadi butuh daftar izin.
        # Ada dua jalur: daftar bawaan di dalam kode + repo variable KANTOR_OWNERS.
        check("fromJSON(" in cond, f"Daftar izin bawaan: {name}")
        check("vars.KANTOR_OWNERS" in cond, f"Daftar izin redaksi (KANTOR_OWNERS): {name}")


def copy_repo(dest: Path) -> None:
    dest.mkdir(parents=True, exist_ok=True)
    for item in ROOT.iterdir():
        if item.name in SKIP:
            continue
        if item.name == "assets":
            continue
        target = dest / item.name
        if item.is_dir():
            shutil.copytree(item, target, dirs_exist_ok=True)
        else:
            shutil.copy2(item, target)
    (dest / "assets" / "img").parent.mkdir(parents=True, exist_ok=True)
    for sub in ("img", "fonts", "logo"):
        src = ROOT / "assets" / sub
        if src.exists():
            shutil.copytree(src, dest / "assets" / sub, dirs_exist_ok=True)


def run_produce(workdir: Path, topic: str) -> bool:
    env = {k: v for k, v in os.environ.items() if k not in {"GEMINI_API_KEY", "CLOUDFLARE_API_TOKEN"}}
    env.update({"TOPIC": topic, "RUBRIC": "Bedah Gejala", "SITE_BASE_URL": "https://sosiografis.github.io"})
    res = subprocess.run(
        [sys.executable, str(workdir / "kantor_cloud" / "cloud_produce.py")],
        cwd=workdir,
        env=env,
        capture_output=True,
        text=True,
        timeout=900,
    )
    print(res.stdout.strip())
    if res.returncode != 0:
        print(res.stderr[-2000:])
    return res.returncode == 0


def check_slides(social: Path) -> None:
    from PIL import Image

    files = sorted(p for p in social.glob("slide_*.png"))
    check(len(files) >= 4, "Slide dirender", f"{len(files)} berkas")
    for path in files:
        img = Image.open(path).convert("RGB")
        check(img.size == (1080, 1350), f"{path.name} berukuran 1080×1350", str(img.size))
        px = img.load()
        # tepi 60 px harus kertas polos (padding 80)
        edge_ok = all(
            px[x, y] == PAPER
            for x, y in [(x, 10) for x in range(0, 1080, 12)]
            + [(10, y) for y in range(0, 1350, 12)]
            + [(x, 1340) for x in range(0, 1080, 12)]
            + [(1070, y) for y in range(0, 1350, 12)]
        )
        check(edge_ok, f"{path.name} tepi kertas bersih")
        # tidak ada bidang kosong besar: area bawah harus punya tinta (nomor slide)
        ink = 0
        for y in range(900, 1215, 6):
            for x in range(80, 1000, 6):
                if px[x, y] != PAPER:
                    ink += 1
        check(ink > 40, f"{path.name} tanpa bidang kosong besar", f"tinta={ink}")

    # palet resmi harus muncul
    palette = {RGB["paper"], RGB["ink"], RGB["red"]}
    img = Image.open(files[0]).convert("RGB")
    present = set(img.convert("RGB").getdata())
    for color in palette:
        check(color in present, f"Warna {color} pada sampul")


def check_caption(social: Path) -> None:
    from PIL import Image

    img = Image.open(social / "slide_01.png").convert("RGB")
    px = img.load()
    # baris caption berada di bawah ilustrasi; kanan 80 px harus bersih
    rows = range(1000, 1160)
    dirty = [(x, y) for y in rows for x in range(1000, 1080) if px[x, y] != PAPER]
    check(not dirty, "Caption sampul tidak terpotong di tepi kanan", f"{len(dirty)} piksel")


def check_site(workdir: Path, slug: str) -> None:
    page = workdir / "_site" / "edisi" / slug / "index.html"
    check(page.exists(), "Halaman edisi terbentuk", str(page))
    if page.exists():
        html = page.read_text(encoding="utf-8")
        check(html.count('class="slide') >= 5, "Halaman edisi berisi slide")
        check("**" not in html, "Tidak ada markdown mentah di halaman")
        body_html = "." .join(re.findall(r'<p class="slide__text">(.*?)</p>', html, re.S))
        check(re.search(r"<(strong|em)>", body_html) is not None, "Markdown tebal/miring jadi elemen HTML")
    feed = workdir / "_site" / "feed.xml"
    check(feed.exists() and slug in feed.read_text(encoding="utf-8"), "feed.xml memuat edisi baru")
    social_out = workdir / "_site" / "assets" / "social" / slug
    check((social_out / "slide_01.png").exists(), "Aset sosial ikut ter-build (URL publik)")


def check_distribution_files(workdir: Path, slug: str) -> None:
    edition = json.loads((workdir / "assets" / "social" / slug / "edition.json").read_text(encoding="utf-8"))
    ed = edition["edition"]
    check(len(ed.get("caption_ig", "")) <= 2100, "Caption Instagram ≤ 2100 karakter")
    check(all(len(t) <= 278 for t in ed.get("x_thread", [])), "Tiap utas X ≤ 278 karakter")
    check(len(ed.get("tiktok_script", "")) <= 3000, "Skrip TikTok ≤ 3000 karakter")
    check(bool(ed.get("references")), "Daftar rujukan terisi")
    pr_body = workdir / ".pr_body_tmp.md"
    check(pr_body.exists() and len(pr_body.read_text(encoding="utf-8")) > 400, "Badan PR terbentuk")
    entry = json.loads((workdir / "content" / "editions.json").read_text(encoding="utf-8"))["editions"][0]
    check(entry["slug"] == slug, "Edisi baru paling depan di content/editions.json")


def check_clean(workdir: Path, slug: str) -> None:
    leftovers = [
        str(p.relative_to(workdir))
        for p in workdir.rglob("*")
        if p.is_file() and (p.name.endswith((".tmp", ".wav", ".part")) or p.parent.name == ".tmp")
    ]
    check(not leftovers, "Tidak ada berkas sementara", ", ".join(leftovers[:5]))
    stray = [p for p in (workdir / "assets" / "social" / slug).glob("*.webm")]
    check(not stray, "Tidak ada video setengah jadi")


def main() -> int:
    topic = sys.argv[1] if len(sys.argv) > 1 else "Kerumunan di halte bus kota"
    check_yaml()
    tmp = Path(tempfile.mkdtemp(prefix="kantor-dry-"))
    try:
        workdir = tmp / "repo"
        copy_repo(workdir)
        check(True, "Salinan sementara siap")
        ok = run_produce(workdir, topic)
        check(ok, "Rantai produksi berjalan tanpa error")
        if not ok:
            return 1
        slug = re.sub(r"[^a-z0-9]+", "-", topic.lower()).strip("-")[:48]
        social = workdir / "assets" / "social" / slug
        check(social.is_dir(), "Folder aset sosial dibuat", str(social))
        check_slides(social)
        check_caption(social)
        check_site(workdir, slug)
        check_distribution_files(workdir, slug)
        check_clean(workdir, slug)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    print(f"\n{checks - len(failures)}/{checks} pemeriksaan lolos.")
    if failures:
        print("Yang perlu diperbaiki:")
        for item in failures:
            print(" -", item)
        return 1
    print("Uji kering bersih: Kantor Virtual siap dipakai.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
