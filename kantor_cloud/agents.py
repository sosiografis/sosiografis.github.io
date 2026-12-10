"""Enam karyawan AI Kantor Virtual Sosiografis.

Rina (riset) → Bima (tulis) → Pak Hadi (QA) → Sari (visual, di render.py)
→ Dika (video) → Tari (distribusi, di cloud_publish.py).

Semua panggilan eksternal mengikuti kontrak di Bagian 6 spesifikasi. Bila
kunci API tidak tersedia, setiap agen punya jalur fallback supaya produksi
tetap berjalan tanpa error (mode lokal).
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import tempfile
from pathlib import Path

import requests

from common import (
    GEMINI_MODEL,
    GEMINI_MODELS,
    HANDLE,
    SITE_URL,
    today_iso,
    next_edition_number,
    next_rubric_number,
    now_iso,
    rubric_id,
    rubric_name,
    slugify,
    strip_markdown,
    word_count,
)

UA = f"SosiografisCloudBot/1.0 ({SITE_URL})"

# Model yang sudah terbukti tidak ada untuk kunci ini (404) — tidak dicoba lagi.
_DEAD_MODELS: set[str] = set()


# ------------------------------------------------------------------ 1. Rina


def run_rina_research(topic: str, rubric: str, log) -> dict:
    """Literatur nyata: OpenAlex + ringkasan Wikipedia Indonesia."""
    research = {
        "topic": topic,
        "rubric": rubric,
        "academic_refs": [],
        "wiki_summary": "",
        "warnings": [],
    }
    query = f"{topic} sociology".strip()
    try:
        params = {
            "search": query,
            "per-page": 4,
            "select": "id,title,publication_year,authorships,doi,abstract_inverted_index",
        }
        if os.environ.get("OPENALEX_API_KEY"):
            params["api_key"] = os.environ["OPENALEX_API_KEY"]
        resp = requests.get("https://api.openalex.org/works", params=params, headers={"User-Agent": UA}, timeout=30)
        resp.raise_for_status()
        for work in resp.json().get("results", []):
            research["academic_refs"].append(
                {
                    "title": work.get("title") or "(tanpa judul)",
                    "year": str(work.get("publication_year") or ""),
                    "authors": ", ".join(
                        a.get("author", {}).get("display_name", "")
                        for a in (work.get("authorships") or [])[:3]
                        if a.get("author")
                    ),
                    "doi": (work.get("doi") or "").replace("https://doi.org/", ""),
                    "snippet": _reconstruct_abstract(work.get("abstract_inverted_index"))[:420],
                }
            )
        log.append(f"Rina: {len(research['academic_refs'])} literatur dari OpenAlex.")
    except (requests.RequestException, ValueError) as err:
        research["warnings"].append(f"OpenAlex tidak tersedia: {err}")
        log.append("Rina: OpenAlex gagal, lanjut tanpa literatur daring.")

    try:
        resp = requests.get(
            "https://id.wikipedia.org/w/api.php",
            params={"action": "query", "list": "search", "srsearch": topic, "format": "json", "srlimit": 2},
            headers={"User-Agent": UA},
            timeout=30,
        )
        resp.raise_for_status()
        hits = resp.json().get("query", {}).get("search", [])
        if hits:
            snippet = re.sub(r"<[^>]+>", "", hits[0].get("snippet", ""))
            research["wiki_summary"] = f"{hits[0].get('title')}: {snippet}".strip()
            log.append(f"Rina: ringkasan Wikipedia dari “{hits[0].get('title')}”.")
    except (requests.RequestException, ValueError) as err:
        research["warnings"].append(f"Wikipedia tidak tersedia: {err}")
        log.append("Rina: Wikipedia gagal, lanjut tanpa ringkasan.")
    return research


def _reconstruct_abstract(inverted) -> str:
    if not isinstance(inverted, dict):
        return ""
    positions: list[tuple[int, str]] = []
    for word, idxs in inverted.items():
        for idx in idxs or []:
            positions.append((int(idx), word))
    return " ".join(word for _, word in sorted(positions))


# ------------------------------------------------------------------ 2. Bima

WRITER_PROMPT = """Kamu adalah Bima, penulis Sosiografis — jurnal visual masyarakat berbahasa Indonesia.
Nada suara: menjelaskan kepada teman cerdas yang belum pernah belajar sosiologi. Bukan dosen menggurui, bukan bahasa anak kecil.

Aturan wajib:
1. Mulai dari kejadian sehari-hari di Indonesia (antre, angkringan, kos-kosan, grup WA keluarga).
2. Satu edisi, satu ide utama. Terjemahkan setiap jargon dengan analogi konkret.
3. Berimbang: tampilkan minimal dua sudut pandang. Dilarang memvonis pembaca.
4. Jangan mengarang tahun terbit, judul buku, atau angka statistik. Semua fakta dari riset di bawah; bila ragu tulis [CEK SUMBER].
5. Tiap slide isi maksimal 55 kata untuk `body`.
6. Tulis judul maksimal 6 kata dan akhiri dengan titik.

Balas HANYA dengan JSON valid berstruktur:
{
  "title": "...", "subtitle": "...", "eyebrow": "Rubrik · Subtopik",
  "cover_caption": "Gbr. 1 — ...", "cover_image_prompt": "English prompt ...",
  "slides": [{"kicker": "...", "heading": "...", "body": "...", "callout": "..."}],
  "caption_ig": "...", "tiktok_script": "...", "x_thread": ["1/N ...", "2/N ..."],
  "references": ["Nama (Tahun). Judul. Sumber — Slide ke-X"]
}
Buat 5 sampai 7 slide isi."""


def run_bima_writer(
    topic: str,
    rubric: str,
    research: dict,
    edition_number: int,
    log,
    feedback: list[str] | None = None,
    note: str = "",
) -> dict:
    key = os.environ.get("GEMINI_API_KEY")
    prompt = _writer_brief(topic, rubric, research, feedback, note)
    if key:
        payload = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "systemInstruction": {"parts": [{"text": WRITER_PROMPT}]},
            "generationConfig": {"temperature": 0.65, "responseMimeType": "application/json"},
        }
        # Coba berurutan: nama model bisa salah, 503 karena sibuk, 429 kuota.
        # Model yang tidak tersedia (404) dilewati untuk sisa run ini.
        for model in GEMINI_MODELS:
            if model in _DEAD_MODELS:
                continue
            try:
                resp = requests.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
                    headers={"x-goog-api-key": key, "Content-Type": "application/json"},
                    json=payload,
                    timeout=120,
                )
            except requests.RequestException as err:
                log.append(f"Bima: {model} tidak terjangkau ({err}).")
                continue
            if resp.status_code == 404:
                _DEAD_MODELS.add(model)
                log.append(f"Bima: model “{model}” tidak ada untuk kunci ini — dilewati.")
                continue
            if resp.status_code in (429, 503):
                log.append(f"Bima: {model} sibuk (HTTP {resp.status_code}), mencoba model berikutnya.")
                continue
            try:
                resp.raise_for_status()
                text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                draft = json.loads(_extract_json(text))
                log.append(f"Bima: naskah dari Gemini ({model}).")
                return _normalise_draft(draft, topic, rubric, research, edition_number)
            except (requests.RequestException, KeyError, IndexError, ValueError) as err:
                log.append(f"Bima: balasan {model} tidak bisa dipakai ({err}).")
                continue
        log.append(
            "Bima: semua model Gemini pada daftar gagal — memakai naskah lokal. "
            f"Daftar yang dicoba: {', '.join(GEMINI_MODELS)}."
        )
    else:
        log.append("Bima: tanpa GEMINI_API_KEY, menulis naskah lokal dari riset.")
    return _local_draft(topic, rubric, research, edition_number)


def _writer_brief(topic, rubric, research, feedback, note: str = "") -> str:
    refs = "\n".join(
        f"- {r['authors']} ({r['year']}). {r['title']}. doi:{r['doi'] or '—'}. {r['snippet'][:220]}"
        for r in research.get("academic_refs", [])
    ) or "- (belum ada literatur daring — tandai [CEK SUMBER])"
    wiki = research.get("wiki_summary") or "(tidak ada ringkasan)"
    extra = ""
    if feedback:
        extra = "\n\nCatatan audit Pak Hadi yang WAJIB diperbaiki:\n" + "\n".join(f"- {w}" for w in feedback)
    brief_note = f"\n\nArahan redaksi: {note}" if note else ""
    return (
        f"Topik: {topic}\nRubrik: {rubric}\n\nRiset Rina (OpenAlex):\n{refs}\n\nRingkasan Wikipedia Indonesia:\n{wiki}\n\n"
        f"Tulis satu edisi Sosiografis untuk rubrik {rubric}.{brief_note}{extra}"
    )


def _extract_json(text: str) -> str:
    text = text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```[a-zA-Z]*\n", "", text)
        text = re.sub(r"\n```$", "", text)
    start, end = text.find("{"), text.rfind("}")
    return text[start : end + 1] if start >= 0 and end > start else text


def _normalise_draft(draft: dict, topic: str, rubric: str, research: dict, edition_number: int) -> dict:
    slides = []
    for slide in (draft.get("slides") or [])[:7]:
        slides.append(
            {
                "kicker": strip_markdown(slide.get("kicker") or ""),
                "heading": strip_markdown(slide.get("heading") or ""),
                "body": str(slide.get("body") or "").strip(),
                "callout": strip_markdown(slide.get("callout") or ""),
            }
        )
    refs = [str(r).strip() for r in (draft.get("references") or []) if str(r).strip()]
    if not refs:
        refs = [_ref_line(r) for r in research.get("academic_refs", [])[:4]]
    return {
        "title": draft.get("title") or f"{topic.title()}.",
        "subtitle": draft.get("subtitle") or "",
        "eyebrow": draft.get("eyebrow") or f"{rubric_name(rubric)} · {topic}",
        "cover_caption": draft.get("cover_caption") or "",
        "cover_image_prompt": draft.get("cover_image_prompt")
        or f"editorial vintage newspaper halftone illustration about {topic}, one red focal object, no text",
        "slides": slides,
        "caption_ig": draft.get("caption_ig") or "",
        "tiktok_script": draft.get("tiktok_script") or "",
        "x_thread": [str(x) for x in (draft.get("x_thread") or [])],
        "references": refs,
    }


def _ref_line(ref: dict) -> str:
    authors = ref.get("authors") or "Tim Redaksi"
    year = ref.get("year") or "n.d."
    doi = f" doi:{ref['doi']}" if ref.get("doi") else ""
    return f"{authors} ({year}). {ref['title']}.{doi}"


def _local_draft(topic: str, rubric: str, research: dict, edition_number: int) -> dict:
    """Naskah darurat tanpa API: tetap jujur, bersumber, dan bertanda [CEK SUMBER]."""
    refs = [_ref_line(r) for r in research.get("academic_refs", [])[:4]] or ["[CEK SUMBER] Literatur belum terverifikasi."]
    wiki = research.get("wiki_summary") or "[CEK SUMBER] Ringkasan referensi belum tersedia."
    name = rubric_name(rubric)
    slides = [
        {
            "kicker": "Fenomena harian",
            "heading": "Mulai dari yang kita lakukan tiap hari.",
            "body": (
                f"Topik **{topic}** sering kita jalani tanpa nama. Sosiologi memberi nama pada pola itu, "
                "supaya kita bisa membicarakannya tanpa saling menyalahkan.\n\n"
                "Coba ingat satu kebiasaan kecil di rumah atau di jalan — di situlah pola mulai terlihat."
            ),
            "callout": "Yang terasa pribadi sering ternyata pola bersama.",
        },
        {
            "kicker": "Konsep",
            "heading": "Satu istilah, satu analogi.",
            "body": (
                f"Catatan riset: {wiki}\n\n"
                "Analogi: seperti antre di warung. Tidak ada papan aturannya, tapi semua tahu siapa yang lebih dulu. "
                "Aturan tak tertulis itulah yang dibaca sosiologi."
            ),
            "callout": "Norma bekerja paling kuat saat tak terlihat.",
        },
        {
            "kicker": "Dua sudut pandang",
            "heading": "Tidak ada satu cerita.",
            "body": (
                "Sudut pertama melihat pola ini sebagai hasil kebiasaan bersama. "
                "Sudut kedua melihatnya sebagai akibat struktur: siapa punya waktu, uang, dan ruang untuk memilih.\n\n"
                "Dua-duanya perlu, dan keduanya bisa kita uji dengan data."
            ),
            "callout": "Berimbang bukan berarti tanpa pendirian.",
        },
        {
            "kicker": "Latihan",
            "heading": "Bawa pulang satu pertanyaan.",
            "body": (
                "Sebelum menilai, tanyakan dulu: siapa yang diuntungkan oleh aturan ini, dan siapa yang menanggung bebannya?\n\n"
                "Pertanyaan itu lebih berguna daripada vonis."
            ),
            "callout": "Pertanyaan bagus bertahan lebih lama dari jawaban cepat.",
        },
    ]
    title = f"{topic.title().rstrip('.')}."
    if len(title) > 48:
        title = f"{topic.title().rstrip('.')[:44].rstrip()}."
    return {
        "title": title,
        "subtitle": f"Satu bacaan ringkas tentang {topic} — dari kebiasaan sehari-hari ke konsepnya.",
        "eyebrow": f"{name} · {topic}",
        "cover_caption": f"Gbr. 1 — {topic}: pola yang kita jalani bersama.",
        "cover_image_prompt": f"editorial vintage newspaper halftone illustration about {topic}, one red focal object, no text",
        "slides": slides,
        "caption_ig": (
            f"{title}\n\n{name} edisi baru: {topic}.\n\n"
            "Ringan di permukaan, dalam di substansi. Geser sampai habis, lalu simpan.\n\n"
            f"#{name.replace(' ', '')} #Sosiografi #Sosiologi"
        ),
        "tiktok_script": (
            f"Pernah nggak, kamu merasa sesuatu itu wajar banget, tapi orang lain menganggapnya aneh? "
            f"Itu karena {topic} bukan soal benar-salah pribadi, tapi soal kesepakatan bersama. "
            "Sosiologi membantunya jadi jelas. Simak edisi lengkapnya di sosiografis."
        ),
        "x_thread": [
            f"1/N {title} — satu ide, satu edisi. Utas singkat:",
            f"2/N {topic} terasa pribadi, tapi polanya bersama. Sosiologi memberi nama pada pola itu.",
            "3/N Berimbang: ada sisi kebiasaan, ada sisi struktur. Dua-duanya bisa diuji.",
            "4/N Edisi lengkap (gratis, tanpa iklan): " + SITE_URL,
        ],
        "references": refs,
    }


# ------------------------------------------------------------------ 3. Pak Hadi QA

JUDGEMENTAL = [
    r"\byang tidak sadar\b",
    r"\byang nggak sadar\b",
    r"\bmasyarakat kita makin\b",
    r"\bbodoh\b",
    r"\bmalas berpikir\b",
    r"\bgenerasi pemalas\b",
    r"\bsemua orang tahu\b",
]


def run_pak_hadi_qa(draft: dict, log) -> dict:
    score = 100
    warnings: list[str] = []
    blob = " ".join(
        [draft.get("title", ""), draft.get("subtitle", "")]
        + [f"{s.get('heading','')} {s.get('body','')} {s.get('callout','')}" for s in draft.get("slides", [])]
    ).lower()
    for pattern in JUDGEMENTAL:
        if re.search(pattern, blob):
            score -= 15
            warnings.append(f"Frasa menghakimi terdeteksi: /{pattern.strip(chr(92)+'b')}/")
    for i, slide in enumerate(draft.get("slides", []), start=1):
        words = word_count(strip_markdown(f"{slide.get('heading','')} {slide.get('body','')}"))
        if words > 65:
            score -= 8
            warnings.append(f"Slide {i + 1} terlalu panjang: {words} kata (maks 65).")
    if not draft.get("references"):
        score -= 25
        warnings.append("Daftar rujukan kosong.")
    if "[CEK SUMBER]" in json.dumps(draft, ensure_ascii=False):
        score -= 10
        warnings.append("Ada penanda [CEK SUMBER] — periksa manual sebelum terbit.")
    passed = score >= 75
    log.append(f"Pak Hadi: skor QA {score} ({'lolos' if passed else 'perlu revisi'}).")
    return {"score": score, "passed": passed, "warnings": warnings}


# ------------------------------------------------------------------ 4. Sari (prompt)


def run_sari_prompt(draft: dict, log) -> list[str]:
    """Sari meminta ilustrasi ke Cloudflare Workers AI (FLUX.1 Schnell)."""
    prompt = draft.get("cover_image_prompt") or "editorial vintage newspaper halftone, one red focal object, no text"
    account = os.environ.get("CLOUDFLARE_ACCOUNT_ID")
    token = os.environ.get("CLOUDFLARE_API_TOKEN")
    if not (account and token):
        log.append("Sari: tanpa kunci Cloudflare, memakai ilustrasi fallback halftone.")
        return []
    try:
        resp = requests.post(
            f"https://api.cloudflare.com/client/v4/accounts/{account}/ai/run/@cf/black-forest-labs/flux-1-schnell",
            headers={"Authorization": f"Bearer {token}"},
            json={"prompt": prompt, "steps": 4},
            timeout=180,
        )
        resp.raise_for_status()
        if resp.headers.get("Content-Type", "").startswith("application/json"):
            import base64

            data = resp.json().get("result", {}).get("image")
            if not data:
                raise ValueError("respons JSON tanpa result.image")
            raw = base64.b64decode(data)
        else:
            raw = resp.content
        tmp = Path(tempfile.mkdtemp(prefix="sari-")) / "ilustrasi.png"
        tmp.write_bytes(raw)
        log.append("Sari: ilustrasi FLUX.1 diterima.")
        return [str(tmp)]
    except (requests.RequestException, ValueError, KeyError) as err:
        log.append(f"Sari: Cloudflare AI gagal ({err}); memakai fallback halftone.")
        return []


# ------------------------------------------------------------------ 5. Dika (suara)


def run_dika_voice(script: str, out_dir: Path, log) -> tuple[Path | None, Path | None, str]:
    """Narasi Indonesia via edge-tts. Kembalikan (mp3, srt, catatan)."""
    voice = os.environ.get("TIKTOK_VOICE") or "id-ID-ArdiNeural"
    out_dir.mkdir(parents=True, exist_ok=True)
    mp3 = out_dir / "narasi_tiktok.mp3"
    srt = out_dir / "narasi_tiktok.srt"
    try:
        subprocess.run(
            [
                "edge-tts", "--voice", voice, "--text", script[:3000],
                "--write-media", str(mp3), "--write-subtitles", str(srt),
            ],
            check=True,
            capture_output=True,
            timeout=240,
        )
        log.append(f"Dika: narasi {voice} + subtitle siap.")
        return mp3, srt, "narasi siap"
    except (OSError, subprocess.CalledProcessError, subprocess.TimeoutExpired) as err:
        detail = getattr(err, "stderr", b"")
        if isinstance(detail, bytes):
            detail = detail.decode("utf-8", "ignore")
        note = f"edge-tts gagal: {str(detail)[:200] or err}"
        log.append(f"Dika: {note}")
        return None, None, note


# ------------------------------------------------------------------ rakitan edisi


def build_edition_payload(topic: str, rubric: str, draft: dict, qa: dict, research: dict, editions: list[dict]) -> dict:
    rid = rubric_id(rubric)
    edition_number = next_edition_number(editions)
    number = next_rubric_number(editions, rid)
    return {
        "topic": topic,
        "slug": slugify(topic, "edisi-baru"),
        "rubric": rid,
        "rubric_label": rubric_name(rid),
        "edition_number": edition_number,
        "edition_code": f"Edisi {edition_number:03d}",
        "number": f"{number:02d}",
        "date": today_iso(),
        "title": draft.get("title", topic),
        "eyebrow": draft.get("eyebrow", ""),
        "subtitle": draft.get("subtitle", ""),
        "cover_caption": draft.get("cover_caption", ""),
        "cover_image_prompt": draft.get("cover_image_prompt", ""),
        "slides": draft.get("slides", []),
        "caption_ig": draft.get("caption_ig", ""),
        "tiktok_script": draft.get("tiktok_script", ""),
        "x_thread": draft.get("x_thread", []),
        "references": draft.get("references", []),
        "tags": _tags(topic, rid),
        "qa": qa,
        "research": research,
        "generated_at": now_iso(),
    }


def _tags(topic: str, rid: str) -> list[str]:
    base = [rubric_name(rid).replace(" ", ""), "Sosiografi"]
    for word in re.findall(r"[A-Za-zÀ-ÿ]{4,}", topic):
        tag = word.title().replace(" ", "")
        if tag not in base:
            base.append(tag)
    return base[:5]


def to_site_entry(edition: dict, image_path: str) -> dict:
    """Konversi payload → entri `content/editions.json` (skema repo ini)."""
    return {
        "slug": edition["slug"],
        "type": "slides",
        "rubric": edition["rubric"],
        "edition": f"{edition['edition_number']:03d}",
        "number": edition["number"],
        "date": edition["date"],
        "title": edition["title"],
        "kicker": edition.get("eyebrow", ""),
        "summary": edition.get("subtitle", ""),
        "status": "published",
        "featured": True,
        "cover": {
            "image": image_path,
            "alt": edition.get("cover_caption", "").replace("Gbr. 1 — ", "") or edition["title"],
            "caption": edition.get("cover_caption", "").replace("Gbr. 1 — ", ""),
            "wide": True,
        },
        "slides": [
            {
                "label": s.get("kicker", ""),
                "heading": s.get("heading", ""),
                "body": (s.get("body", "") + (f"\n\n> **Catatan** {s['callout']}" if s.get("callout") else "")).strip(),
            }
            for s in edition.get("slides", [])
        ],
        "references": [{"text": ref, "url": ""} for ref in edition.get("references", [])],
        "tags": edition.get("tags", []),
    }


# ------------------------------------------------------------------ 6. Tari (Buffer)


def run_tari_publish(edition: dict, log) -> dict:
    """Posting Buffer GraphQL untuk IG carousel, utas X, dan video TikTok."""
    key = os.environ.get("BUFFER_API_KEY")
    if not key:
        log.append("Tari: tanpa BUFFER_API_KEY, distribusi dilewati.")
        return {"ok": False, "note": "BUFFER_API_KEY belum diatur"}
    base = SITE_URL
    slug = edition["slug"]
    results = {}

    def gql(query: str, variables: dict) -> dict:
        resp = requests.post(
            "https://api.buffer.com",
            headers={
                "Authorization": f"Bearer {key}",
                "Content-Type": "application/json",
                "User-Agent": "Mozilla/5.0",
            },
            json={"query": query, "variables": variables},
            timeout=90,
        )
        resp.raise_for_status()
        return resp.json()

    mutation = """
    mutation CreatePost($input: CreatePostInput!) {
      createPost(input: $input) { __typename ... on PostActionSuccess { post { id } } }
    }"""

    ig_channel = os.environ.get("BUFFER_IG_CHANNEL_ID")
    if ig_channel:
        assets = [
            {"image": {"url": f"{base}/assets/social/{slug}/slide_{i:02d}.png"}}
            for i in range(1, len(edition.get("slides", [])) + 3)
        ]
        try:
            data = gql(
                mutation,
                {
                    "input": {
                        "channelId": ig_channel,
                        "text": edition.get("caption_ig", "")[:2100],
                        "assets": assets,
                        "metadata": {"instagram": {"type": "post", "shouldShareToFeed": True}},
                        "schedulingType": "automatic",
                        "mode": "shareNow",
                    }
                },
            )
            results["instagram"] = data
            log.append("Tari: carousel Instagram dikirim ke Buffer.")
        except (requests.RequestException, ValueError) as err:
            results["instagram"] = {"error": str(err)}
            log.append(f"Tari: Instagram gagal ({err}).")

    x_channel = os.environ.get("BUFFER_X_CHANNEL_ID")
    if x_channel:
        thread = [t[:278] for t in edition.get("x_thread", [])[:8]]
        if thread:
            try:
                data = gql(
                    mutation,
                    {
                        "input": {
                            "channelId": x_channel,
                            "text": thread[0],
                            "metadata": {"twitter": {"thread": [{"text": t} for t in thread]}},
                            "schedulingType": "automatic",
                            "mode": "shareNow",
                        }
                    },
                )
                results["x"] = data
                log.append("Tari: utas X dikirim ke Buffer.")
            except (requests.RequestException, ValueError) as err:
                results["x"] = {"error": str(err)}
                log.append(f"Tari: X gagal ({err}).")

    tt_channel = os.environ.get("BUFFER_TIKTOK_CHANNEL_ID")
    if tt_channel:
        try:
            data = gql(
                mutation,
                {
                    "input": {
                        "channelId": tt_channel,
                        "text": edition.get("caption_ig", "")[:2100],
                        "assets": [
                            {"video": {"url": f"{base}/assets/social/{slug}/tiktok_60s.mp4",
                                       "metadata": {"thumbnailOffset": 1500}}}
                        ],
                        "metadata": {"tiktok": {"title": edition.get("title", "")}},
                        "schedulingType": "automatic",
                        "mode": "shareNow",
                    }
                },
            )
            results["tiktok"] = data
            log.append("Tari: video TikTok dikirim ke Buffer.")
        except (requests.RequestException, ValueError) as err:
            results["tiktok"] = {"error": str(err)}
            log.append(f"Tari: TikTok gagal ({err}).")

    return {"ok": any("error" not in v for v in results.values() if isinstance(v, dict)), "results": results}


def send_telegram(text: str, log, photo: Path | None = None) -> None:
    token = os.environ.get("TELEGRAM_BOT_TOKEN")
    chat = os.environ.get("TELEGRAM_CHAT_ID")
    if not (token and chat):
        log.append("Telegram: kunci belum diatur, notifikasi dilewati.")
        return
    try:
        if photo and Path(photo).exists():
            with open(photo, "rb") as fh:
                requests.post(
                    f"https://api.telegram.org/bot{token}/sendPhoto",
                    data={"chat_id": chat, "caption": text[:1000], "parse_mode": "Markdown"},
                    files={"photo": fh},
                    timeout=60,
                ).raise_for_status()
        else:
            requests.post(
                f"https://api.telegram.org/bot{token}/sendMessage",
                data={"chat_id": chat, "text": text[:4000], "parse_mode": "Markdown"},
                timeout=60,
            ).raise_for_status()
        log.append("Telegram: notifikasi terkirim.")
    except requests.RequestException as err:
        log.append(f"Telegram gagal: {err}")


def notify_sheets(payload: dict, log) -> None:
    """Kirim satu baris log ke Google Sheets lewat Apps Script web app.

    Web app Apps Script selalu membalas 302 ke googleusercontent, jadi status
    akhir yang dinilai adalah status setelah pengalihan. Token opsional:
    kalau `GOOGLE_SHEETS_TOKEN` diisi, harus sama dengan SHARED_TOKEN di skrip.
    """
    hook = os.environ.get("GOOGLE_SHEETS_WEBHOOK")
    if not hook:
        log.append("Google Sheets: GOOGLE_SHEETS_WEBHOOK belum diatur, log dilewati.")
        return
    token = os.environ.get("GOOGLE_SHEETS_TOKEN") or ""
    body = {**payload, "token": token}
    try:
        resp = requests.post(hook, json=body, timeout=45, allow_redirects=True)
        if resp.status_code >= 400:
            log.append(f"Google Sheets: HTTP {resp.status_code} — periksa deployment web app.")
            return
        try:
            data = resp.json()
        except ValueError:
            data = {}
        if data.get("ok") is False:
            log.append(f"Google Sheets ditolak: {data.get('error', 'tanpa alasan')}")
        else:
            log.append("Google Sheets: baris log dikirim.")
    except requests.RequestException as err:
        log.append(f"Google Sheets gagal: {err}")
