"""Token & helper bersama Kantor Virtual Sosiografis.

Semua warna/tipografi diambil dari identitas resmi situs (lihat
`src/styles/site.css` dan Bagian 2 spesifikasi teknis) supaya slide PNG,
halaman HTML edisi, dan situs tetap satu keluarga.
"""

from __future__ import annotations

import datetime as _dt
import json
import os
import re
import unicodedata
from pathlib import Path

# ---------------------------------------------------------------- palet & font

PAPER = "#f4eee1"
PAPER_HI = "#faf7f2"
PAPER_LO = "#e5dfd3"
INK = "#211c15"
INK_2 = "#4b463e"
INK_3 = "#6b665c"
RED = "#c43b2a"
CARBON = "#2e4b66"
RULE = "#d4cdbf"

RGB = {
    "paper": (244, 238, 225),
    "paper_hi": (250, 247, 242),
    "paper_lo": (229, 223, 211),
    "ink": (33, 28, 21),
    "ink_2": (75, 70, 62),
    "ink_3": (107, 102, 92),
    "red": (196, 59, 42),
    "carbon": (46, 75, 102),
    "rule": (212, 205, 191),
}

SITE_NAME = "Sosiografis"
SITE_TAGLINE = "Jurnal Visual Masyarakat"
SITE_URL = (os.environ.get("SITE_BASE_URL") or "https://sosiografis.github.io").rstrip("/")
HANDLE = "@sosiografis"

RUBRICS = [
    ("kamus-saku", "Kamus Saku"),
    ("bedah-gejala", "Bedah Gejala"),
    ("data-bicara", "Data Bicara"),
    ("jejak-pemikir", "Jejak Pemikir"),
    ("kutipan-redaksi", "Kutipan Redaksi"),
    ("pelajaran", "Pelajaran"),
    ("surat-pembaca", "Surat Pembaca"),
]
RUBRIC_NAMES = dict(RUBRICS)

def _normalise_model(value: str) -> str:
    """`models/gemini-x`, `gemini-x:generateContent`, spasi, atau kosong → id polos."""
    name = str(value or "").strip().strip("'\"")
    if name.startswith("models/"):
        name = name[len("models/") :]
    return name.split(":")[0].strip()


# Model Gemini: urutan percobaan bila satu nama tidak tersedia (503/404).
# Bisa diatur lewat repo variable GEMINI_MODEL — boleh berisi beberapa nama
# dipisah koma, mis. "gemini-2.5-flash,gemini-2.0-flash".
_MODEL_ENV = os.environ.get("GEMINI_MODEL") or ""
# Terbukti menjawab untuk kunci di repo ini (lihat issue "Cek model Gemini").
_DEFAULT_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3.8-flash",
    "gemini-3.7-flash",
]

# Variable GEMINI_MODEL didahulukan, tetapi TIDAK menggantikan cadangan:
# kalau nama di variable ternyata sudah tidak ada (404), rantai tetap berlanjut
# ke daftar bawaan alih-alih menyerah ke naskah lokal.
_env_models = [_normalise_model(m) for m in _MODEL_ENV.split(",") if _normalise_model(m)]
GEMINI_MODELS = list(dict.fromkeys(_env_models + _DEFAULT_MODELS))
GEMINI_MODEL = GEMINI_MODELS[0]  # nama utama (dipakai di log & pesan)

REPO_ROOT = Path(__file__).resolve().parent.parent

# ---------------------------------------------------------------- utilitas teks


def slugify(value: str, fallback: str = "edisi-baru") -> str:
    """kebab-case ASCII, maksimal 48 karakter (aturan skema edition.json)."""
    text = unicodedata.normalize("NFKD", str(value or ""))
    text = text.encode("ascii", "ignore").decode("ascii").lower()
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    return (text[:48].rstrip("-")) or fallback


def rubric_id(value: str) -> str:
    """Nama rubrik (Indonesia, bebas) → id rubrik resmi."""
    raw = str(value or "").strip()
    if raw in RUBRIC_NAMES:
        return raw
    slug = slugify(raw, "")
    if slug in RUBRIC_NAMES:
        return slug
    lowered = raw.lower()
    for rid, name in RUBRICS:
        if name.lower() == lowered:
            return rid
    return "kamus-saku"


def rubric_name(value: str) -> str:
    return RUBRIC_NAMES.get(rubric_id(value), "Kamus Saku")


def strip_markdown(text: str) -> str:
    """Buang penanda markdown ringan agar aman dipakai di PNG/IG/X."""
    out = re.sub(r"\*\*(.+?)\*\*", r"\1", str(text or ""))
    out = re.sub(r"(?<!\w)\*(?!\s)(.+?)(?<!\s)\*(?!\w)", r"\1", out)
    out = re.sub(r"_(?!\s)(.+?)(?<!\s)_", r"\1", out)
    return re.sub(r"\s+", " ", out).strip()


def word_count(text: str) -> int:
    return len([w for w in re.split(r"\s+", strip_markdown(text)) if w.strip()])


def now_iso() -> str:
    return _dt.datetime.now(_dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def today_iso() -> str:
    return _dt.date.today().isoformat()


def roman_edition(number: int) -> str:
    return f"{number:03d}"


# ---------------------------------------------------------------- berkas & JSON


def read_json(path: str | Path, default=None):
    try:
        with open(path, "r", encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, json.JSONDecodeError):
        return default


def write_json(path: str | Path, payload) -> None:
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    with open(target, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, indent=2)
        fh.write("\n")


def repo_path(*parts: str) -> Path:
    return REPO_ROOT.joinpath(*parts)


# ---------------------------------------------------------------- isi edisi


def next_edition_number(editions: list[dict]) -> int:
    """Hanya edisi `published` yang dihitung.

    15 draf lama di dashboard admin masih tersimpan di content/editions.json
    dengan nomor yang tidak berurutan; menghitungnya membuat edisi baru
    melompat ke nomor 005 padahal baru edisi ke-5.
    """
    biggest = 0
    for ed in (e for e in editions if e.get("status", "published") == "published"):
        try:
            biggest = max(biggest, int(str(ed.get("edition", "0")).strip()))
        except (TypeError, ValueError):
            continue
    return biggest + 1


def next_rubric_number(editions: list[dict], rid: str) -> int:
    """Nomor `number` dihitung per rubrik — sama seperti dashboard redaksi."""
    numbers = []
    for ed in editions:
        if ed.get("rubric") != rid or ed.get("status", "published") != "published":
            continue
        try:
            numbers.append(int(str(ed.get("number", "0")).strip()))
        except (TypeError, ValueError):
            continue
    return (max(numbers) + 1) if numbers else 1


def unique_slug(base: str, editions: list[dict]) -> str:
    taken = {str(ed.get("slug", "")) for ed in editions}
    slug = slugify(base)
    if slug not in taken:
        return slug
    stem = slug[:44].rstrip("-")
    i = 2
    while f"{stem}-{i}" in taken:
        i += 1
    return f"{stem}-{i}"
