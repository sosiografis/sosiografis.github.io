#!/usr/bin/env python3
"""Orchestrator Job 1 — Pintu 1: produksi edisi baru & revisi PR.

Alur: Rina → Bima → Pak Hadi (maks 1 revisi) → Sari (render) → Dika (video)
→ tulis aset ke repo → buka/perbarui Pull Request.

Adaptasi penting untuk repo ini: situs Sosiografis **digenerate** oleh
`node build.js` dari `content/editions.json`, jadi edisi baru disisipkan ke
indeks itu (bukan membuat HTML yatim). Setelah build, `_site/feed.xml` dan
`_site/edisi/<slug>/` ikut terbentuk sendiri.

Variable lingkungan (semua input tak tepercaya lewat `env:`, tidak pernah
dinterpolasi di shell):
  TOPIC, RUBRIC, NOTE, SLUG_HINT, EXISTING_BRANCH, EXISTING_SLUG
  FORCE (-1 untuk melewati guard duplikasi), SITE_BASE_URL, GITHUB_OUTPUT
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from agents import (  # noqa: E402
    build_edition_payload,
    run_bima_writer,
    run_dika_voice,
    run_pak_hadi_qa,
    run_rina_research,
    run_sari_prompt,
    send_telegram,
    to_site_entry,
)
from common import (  # noqa: E402
    HANDLE,
    REPO_ROOT,
    SITE_URL,
    next_edition_number,
    now_iso,
    read_json,
    rubric_id,
    rubric_name,
    slugify,
    unique_slug,
    write_json,
)
from render import (  # noqa: E402
    build_video,
    edition_html,
    render_cover_asset,
    render_slides,
)

LOG: list[str] = []


def log(message: str) -> None:
    LOG.append(message)
    print(message, flush=True)


def emit(key: str, value: str) -> None:
    """Tulis output step GitHub Actions dengan aman (tanpa interpolasi shell)."""
    out = os.environ.get("GITHUB_OUTPUT")
    if not out:
        return
    with open(out, "a", encoding="utf-8") as fh:
        fh.write(f"{key}={value}\n")


def run_node_build() -> bool:
    try:
        subprocess.run(["node", "build.js"], cwd=REPO_ROOT, check=True, capture_output=True, timeout=300)
        log("Build situs: node build.js selesai.")
        return True
    except (OSError, subprocess.CalledProcessError, subprocess.TimeoutExpired) as err:
        detail = getattr(err, "stderr", b"")
        if isinstance(detail, bytes):
            detail = detail.decode("utf-8", "ignore")
        log(f"Build situs gagal: {str(detail)[:400] or err}")
        return False


def main() -> int:
    topic = (os.environ.get("TOPIC") or "").strip()
    rubric_raw = (os.environ.get("RUBRIC") or "Kamus Saku").strip()
    note = (os.environ.get("NOTE") or "").strip()
    existing_slug = (os.environ.get("EXISTING_SLUG") or "").strip()
    force = (os.environ.get("FORCE") or "").strip() == "1"

    if not topic:
        log("Topik kosong — tidak ada yang dikerjakan.")
        emit("skip", "1")
        return 0
    rid = rubric_id(rubric_raw)
    log(f"Topik: {topic} · rubrik: {rubric_name(rid)}")

    editions_file = REPO_ROOT / "content" / "editions.json"
    content = read_json(editions_file, {"editions": []}) or {"editions": []}
    editions = content.get("editions", [])

    # ---------------------------------------------------------- riset & naskah
    published = sum(1 for ed in editions if ed.get("status", "published") == "published")
    drafts = len(editions) - published
    if drafts:
        # Draf dashboard tidak ikut dihitung nomornya, tapi bagus dicatat.
        log(f"content/editions.json: {published} terbit + {drafts} draf dashboard (draf tidak dihitung).")

    research = run_rina_research(topic, rubric_name(rid), LOG)
    draft = run_bima_writer(topic, rubric_name(rid), research, next_edition_number(editions), LOG, note=note)
    qa = run_pak_hadi_qa(draft, LOG)
    if not qa["passed"]:
        log("Pak Hadi: skor di bawah 75, meminta satu revisi ke Bima.")
        draft = run_bima_writer(
            topic, rubric_name(rid), research, next_edition_number(editions), LOG, qa["warnings"], note=note
        )
        qa = run_pak_hadi_qa(draft, LOG)

    payload = build_edition_payload(topic, rubric_name(rid), draft, qa, research, editions)
    payload["slug"] = existing_slug or unique_slug(payload["slug"], editions)
    if existing_slug:
        # revisi: pertahankan nomor edisi & rubrik yang sudah ada
        for ed in editions:
            if ed.get("slug") == existing_slug:
                payload["edition_number"] = int(ed.get("edition", payload["edition_number"]))
                payload["edition_code"] = f"Edisi {payload['edition_number']:03d}"
                payload["number"] = ed.get("number", payload["number"])
                payload["rubric"] = ed.get("rubric", payload["rubric"])
                payload["rubric_label"] = rubric_name(payload["rubric"])
                payload["date"] = ed.get("date", payload["date"])
                break
    slug = payload["slug"]
    log(f"Slug: {slug} · {payload['edition_code']} · No. {payload['number']}")

    social_dir = REPO_ROOT / "assets" / "social" / slug
    if social_dir.exists() and not existing_slug:
        shutil.rmtree(social_dir)
    social_dir.mkdir(parents=True, exist_ok=True)

    # ---------------------------------------------------------- Sari: ilustrasi
    images = run_sari_prompt(draft, LOG)
    illustration = Path(images[0]) if images else None
    slide_files = render_slides(payload, social_dir, illustration)
    log(f"Sari: {len(slide_files)} slide PNG 1080×1350 dirender.")
    cover_asset = render_cover_asset(payload, social_dir, illustration)

    # gambar sampul untuk situs (assets/img/<slug>.webp → dikonversi build)
    site_img_dir = REPO_ROOT / "assets" / "img"
    site_img_dir.mkdir(parents=True, exist_ok=True)
    site_png = site_img_dir / f"{slug}.png"
    shutil.copyfile(cover_asset, site_png)

    # ---------------------------------------------------------- Dika: video
    mp3, srt, video_note = run_dika_voice(payload.get("tiktok_script") or "", social_dir, LOG)
    mp4 = social_dir / "tiktok_60s.mp4"
    has_video = False
    if mp3:
        has_video, video_msg = build_video(slide_files, mp3, mp4, social_dir / ".tmp")
        log(f"Dika: {video_msg}")
        shutil.rmtree(social_dir / ".tmp", ignore_errors=True)
    else:
        log(f"Dika: video tidak dibuat ({video_note}).")

    # ---------------------------------------------------------- simpan aset sosial
    social_payload = {
        "edition_number": payload["edition_number"],
        "topic": topic,
        "edition": {
            "edition_code": payload["edition_code"],
            "rubric": payload["rubric_label"],
            "slug": slug,
            "date": payload["date"],
            "title": payload["title"],
            "eyebrow": payload["eyebrow"],
            "subtitle": payload["subtitle"],
            "cover_caption": payload["cover_caption"],
            "cover_image_prompt": payload["cover_image_prompt"],
            "slides": payload["slides"],
            "caption_ig": payload["caption_ig"],
            "tiktok_script": payload["tiktok_script"],
            "x_thread": payload["x_thread"],
            "references": payload["references"],
        },
        "research": payload["research"],
        "design": {
            "slide_files": [p.name for p in slide_files],
            "cover_file": cover_asset.name,
        },
        "video": {
            "has_audio": bool(mp3),
            "has_video": has_video,
            "audio_file": mp3.name if mp3 else "",
            "video_file": mp4.name if has_video else "",
            "status_note": video_note if mp3 else "narasi tidak tersedia",
        },
        "qa": qa,
        "logs": LOG,
        "generated_at": now_iso(),
    }
    write_json(social_dir / "edition.json", social_payload)

    # ---------------------------------------------------------- sisipkan ke situs
    entry = to_site_entry(payload, f"img/{slug}.png")
    for other in editions:
        other["featured"] = False
    editions = [ed for ed in editions if ed.get("slug") != slug]
    editions.insert(0, entry)
    content["editions"] = editions
    write_json(editions_file, content)
    log("content/editions.json diperbarui (edisi baru paling depan).")

    built = run_node_build()
    if not built:
        # fallback: tulis halaman HTML mandiri agar edisi tetap tampil
        legacy = REPO_ROOT / "edisi" / slug / "index.html"
        legacy.parent.mkdir(parents=True, exist_ok=True)
        legacy.write_text(edition_html(payload, f"{SITE_URL}/assets/img/{slug}.png"), encoding="utf-8")
        log("Fallback: halaman HTML mandiri ditulis ke edisi/<slug>/index.html.")

    # ---------------------------------------------------------- PR body
    repo = os.environ.get("REPO") or "sosiografis/sosiografis.github.io"
    branch = os.environ.get("BRANCH") or "main"
    preview_base = f"https://github.com/{repo}/blob/{branch}/assets/social/{slug}"
    shots = "\n".join(
        f'<img src="{preview_base}/{p.name}?raw=true" width="300" alt="slide {i + 1}">'
        for i, p in enumerate(slide_files)
    )
    refs = "\n".join(f"- {r}" for r in payload["references"]) or "- (kosong)"
    warns = "\n".join(f"- ⚠️ {w}" for w in qa["warnings"]) or "- tidak ada"
    thread = "\n".join(f"> {t}" for t in payload["x_thread"])
    body = f"""## {payload['edition_code']} — {payload['title']}

**Rubrik:** {payload['rubric_label']} · **No.** {payload['number']} · **Tanggal:** {payload['date']}
**Topik:** {topic}
**QA Pak Hadi:** skor **{qa['score']}** ({'lolos' if qa['passed'] else 'perlu perhatian'})

{shots}

### Slide
{chr(10).join(f"{i + 2}. **{s['heading']}** — {s['kicker']}" for i, s in enumerate(payload['slides']))}

### Caption Instagram
```
{payload['caption_ig']}
```

### Utas X
{thread}

### Skrip TikTok
```
{payload['tiktok_script']}
```

### Rujukan
{refs}

### Catatan QA
{warns}

### Log produksi
{chr(10).join('- ' + line for line in LOG)}

---
_Dihasilkan otomatis oleh Kantor Virtual Sosiografis. Komentari `@revisi <catatan>` untuk memperbarui, atau merge untuk menerbitkan._
"""
    (REPO_ROOT / ".pr_body_tmp.md").write_text(body, encoding="utf-8")

    emit("slug", slug)
    emit("title", payload["title"])
    emit("score", str(qa["score"]))
    emit("edition", payload["edition_code"])

    send_telegram(
        f"*{payload['edition_code']}* siap ditinjau\n{payload['title']}\nQA: {qa['score']}\n"
        f"Slug: `{slug}`\nBuka PR di GitHub untuk melihat semua slide.",
        LOG,
        photo=slide_files[0] if slide_files else None,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
