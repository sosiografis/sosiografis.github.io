"""Render visual Sosiografis: halftone aksen merah + slide PNG 4:5 + HTML edisi.

Dipakai oleh `cloud_produce.py` (Sari, desainer visual). Semua tata letak
mengikuti Bagian 2.3 spesifikasi: margin 80 px, header/footer mono, grid
halftone di atas kertas krem, dan tepat satu fokus merah.
"""

from __future__ import annotations

import math
import os
import re
import subprocess
import textwrap
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

from common import (
    CARBON,
    HANDLE,
    INK,
    INK_2,
    INK_3,
    PAPER,
    PAPER_HI,
    RED,
    RGB,
    RULE,
    SITE_URL,
    strip_markdown,
    word_count,
)

W, H = 1080, 1350
PAD = 80
MAX_W = W - 2 * PAD  # 920

FONT_DIRS = [
    "/usr/share/fonts/truetype/urw-base35",
    "/usr/share/fonts/opentype/urw-base35",
    "/usr/share/fonts/truetype/msttcorefonts",
    "/usr/share/fonts/truetype/dejavu",
    "/usr/share/fonts/truetype/liberation",
]

SERIF_CANDIDATES = ["P052-Bold.otf", "C059-Bold.otf", "DejaVuSerif-Bold.ttf", "LiberationSerif-Bold.ttf"]
SERIF_ITALIC_CANDIDATES = [
    "P052-BoldItalic.otf",
    "C059-BoldItalic.otf",
    "DejaVuSerif-BoldItalic.ttf",
    "DejaVuSerif-Italic.ttf",
    "DejaVuSerif-Bold.ttf",
    "LiberationSerif-BoldItalic.ttf",
]
SANS_CANDIDATES = ["NimbusSans-Regular.otf", "DejaVuSans.ttf", "LiberationSans-Regular.ttf"]
SANS_BOLD_CANDIDATES = ["NimbusSans-Bold.otf", "DejaVuSans-Bold.ttf", "LiberationSans-Bold.ttf"]
MONO_CANDIDATES = ["NimbusMonoPS-Regular.otf", "DejaVuSansMono.ttf", "LiberationMono-Regular.ttf"]
MONO_BOLD_CANDIDATES = ["NimbusMonoPS-Bold.otf", "DejaVuSansMono-Bold.ttf", "LiberationMono-Bold.ttf"]

_font_cache: dict[tuple[str, int], ImageFont.FreeTypeFont] = {}


def find_font(candidates: list[str]) -> str | None:
    for directory in FONT_DIRS:
        for name in candidates:
            path = os.path.join(directory, name)
            if os.path.exists(path):
                return path
    return None


def font(kind: str, size: int) -> ImageFont.FreeTypeFont:
    key = (kind, size)
    if key in _font_cache:
        return _font_cache[key]
    table = {
        "serif": SERIF_CANDIDATES,
        "serif-italic": SERIF_ITALIC_CANDIDATES,
        "sans": SANS_CANDIDATES,
        "sans-bold": SANS_BOLD_CANDIDATES,
        "mono": MONO_CANDIDATES,
        "mono-bold": MONO_BOLD_CANDIDATES,
    }
    candidates = table.get(kind, SANS_CANDIDATES)
    path = find_font(candidates) or find_font(SANS_CANDIDATES)
    if path is None:
        # Tidak ada font sistem sama sekali: huruf default PIL tidak punya
        # banyak glyph (—, ·, …), jadi kita hentikan lebih awal dengan pesan jelas.
        raise RuntimeError(
            "Tidak ada font sistem yang bisa dipakai. Pasang fonts-dejavu-core "
            "(Debian/Ubuntu) sebelum menjalankan render."
        )
    loaded = ImageFont.truetype(path, size)
    _font_cache[key] = loaded
    return loaded


# ---------------------------------------------------------------- primitif


def _canvas() -> Image.Image:
    return Image.new("RGB", (W, H), RGB["paper"])


def _text_width(draw: ImageDraw.ImageDraw, text: str, fnt) -> int:
    box = draw.textbbox((0, 0), text, font=fnt)
    return box[2] - box[0]


def wrap(draw, text: str, fnt, max_width: int) -> list[str]:
    """Wrap kata-per-kata berdasarkan lebar piksel sebenarnya."""
    words = strip_markdown(text).split()
    lines, current = [], ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if _text_width(draw, candidate, fnt) <= max_width or not current:
            current = candidate
        else:
            lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def fit_lines(draw, text: str, kind: str, size: int, max_width: int, max_lines: int, min_size: int = 22):
    """Perkecil font sampai teks masuk `max_lines` baris, lalu potong dengan elipsis."""
    current = size
    while current >= min_size:
        fnt = font(kind, current)
        lines = wrap(draw, text, fnt, max_width)
        if len(lines) <= max_lines:
            return lines, fnt
        current -= 2
    fnt = font(kind, min_size)
    lines = wrap(draw, text, fnt, max_width)
    if len(lines) > max_lines:
        lines = lines[:max_lines]
        tail = lines[-1]
        while tail and _text_width(draw, tail + "…", fnt) > max_width:
            tail = tail[:-1]
        lines[-1] = tail.rstrip() + "…"
    return lines, fnt


def draw_paragraphs(draw, lines_by_para, x, y, fnt, line_h, color, max_lines=None) -> int:
    count = 0
    for para in lines_by_para:
        for line in para:
            if max_lines is not None and count >= max_lines:
                return y
            draw.text((x, y), line, font=fnt, fill=color)
            y += line_h
            count += 1
        y += int(line_h * 0.35)
    return y


def parse_body(body: str):
    """Pecah `body` ala dashboard jadi paragraf, poin, kutipan, catatan."""
    paragraphs, items, note, closing = [], [], "", ""
    for block in re.split(r"\n\s*\n", str(body or "")):
        block = block.strip()
        if not block:
            continue
        lines = [ln.strip() for ln in block.split("\n") if ln.strip()]
        numbered = [re.match(r"^(\d{1,2})[.)]\s+(.+)$", ln) for ln in lines]
        terms = [re.match(r"^[-–—]\s+(.+)$", ln) for ln in lines]
        if lines and all(numbered):
            for m in numbered:
                items.append(m.group(2))
            continue
        if lines and all(terms):
            for m in terms:
                items.append(m.group(1))
            continue
        if block.startswith("!"):
            note = strip_markdown(block[1:].strip())
            continue
        if block.startswith("_"):
            closing = strip_markdown(block[1:].strip())
            continue
        if block.startswith(">"):
            closing = strip_markdown(block.lstrip(">").strip())
            continue
        paragraphs.append(strip_markdown(block.replace("\n", " ")))
    return paragraphs, items, note, closing


# ---------------------------------------------------------------- halftone


def apply_halftone_red_accent(source: Path | None, size: tuple[int, int] = (MAX_W, 470)) -> Image.Image:
    """Kertas krem + grid titik tinta + maksimal satu area fokus merah.

    Bila ada ilustrasi AI, pikselnya diturunkan jadi grid halftone (luminance),
    lalu zona kemerahan asli dipertahankan sebagai satu-satunya aksen merah.
    Tanpa ilustrasi, siluet editorial digambar langsung.
    """
    tw, th = size
    canvas = Image.new("RGB", (tw, th), RGB["paper_hi"])
    if source is None or not Path(source).exists():
        return _fallback_illustration(canvas)

    img = Image.open(source).convert("RGB")
    img = ImageOps.fit(img, (tw, th), method=Image.LANCZOS)
    pixels = img.load()

    step = 6
    dot_max = 3.1
    draw = ImageDraw.Draw(canvas)
    red_xs: list[float] = []
    for y in range(0, th, step):
        for x in range(0, tw, step):
            r, g, b = pixels[x, y]
            lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
            reddish = r > 110 and r > g * 1.45 and r > b * 1.45
            if reddish:
                red_xs.append(x)
                continue
            radius = (1 - lum) * dot_max
            if radius < 0.6:
                continue
            draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=RGB["ink"])

    focus_x = sum(red_xs) / len(red_xs) if red_xs else None
    _draw_red_focus(canvas, focus_x)
    return canvas


def _draw_red_focus(canvas: Image.Image, focus_x: float | None) -> None:
    draw = ImageDraw.Draw(canvas)
    cx = int(focus_x) if focus_x is not None else int(canvas.width * 0.72)
    cy = int(canvas.height * 0.5)
    draw.ellipse((cx - 46, cy - 46, cx + 46, cy + 46), fill=RGB["red"])
    draw.ellipse((cx - 62, cy - 62, cx + 62, cy + 62), outline=RGB["red"], width=4)


def _fallback_illustration(canvas: Image.Image) -> Image.Image:
    """Siluet editorial: kerumunan + satu figur fokus merah berlingkar stempel."""
    draw = ImageDraw.Draw(canvas)
    w, h = canvas.size
    base_y = int(h * 0.95)
    people = [
        (0.10, 0.88, 0.11), (0.20, 0.74, 0.13), (0.30, 0.84, 0.12),
        (0.40, 0.70, 0.14), (0.50, 0.80, 0.12), (0.60, 0.68, 0.13),
        (0.70, 0.86, 0.12), (0.80, 0.72, 0.13), (0.90, 0.84, 0.12),
    ]
    for cx, cy, scale in people:
        px, py = int(w * cx), int(h * cy)
        radius = int(h * scale * 0.5)
        draw.ellipse((px - radius, py - radius, px + radius, py + radius), fill=RGB["ink"])
        top = py + int(radius * 0.6)
        draw.rectangle(
            (px - int(radius * 1.25), min(top, base_y - 2), px + int(radius * 1.25), base_y),
            fill=RGB["ink"],
        )
    focus_px, focus_py = int(w * 0.62), int(h * 0.70)
    focus_r = int(h * 0.10)
    draw.ellipse((focus_px - focus_r, focus_py - focus_r, focus_px + focus_r, focus_py + focus_r), fill=RGB["red"])
    draw.rectangle(
        (
            focus_px - int(focus_r * 1.3),
            min(focus_py + int(focus_r * 0.6), base_y - 2),
            focus_px + int(focus_r * 1.3),
            base_y,
        ),
        fill=RGB["red"],
    )
    draw.ellipse(
        (focus_px - focus_r - 16, focus_py - focus_r - 16, focus_px + focus_r + 16, focus_py + focus_r + 16),
        outline=RGB["red"],
        width=4,
    )
    draw.line((PAD, base_y, w - PAD, base_y), fill=RGB["ink"], width=3)
    return canvas


# ---------------------------------------------------------------- kerangka slide


def double_rule(draw, y: int, x0: int = PAD, x1: int = W - PAD) -> int:
    draw.rectangle((x0, y, x1, y + 6), fill=RGB["ink"])
    draw.rectangle((x0, y + 10, x1, y + 12), fill=RGB["ink"])
    return y + 18


def slide_frame(rubric: str, edition_code: str, index: int, total: int) -> tuple[Image.Image, ImageDraw.ImageDraw]:
    canvas = _canvas()
    draw = ImageDraw.Draw(canvas)
    mono = font("mono-bold", 20)
    draw.text((PAD, 64), f"{'SOSIOGRAFIS.'}   {edition_code.upper()}", font=mono, fill=RGB["ink"])
    label = rubric.upper()
    draw.text((W - PAD - _text_width(draw, label, mono), 64), label, font=mono, fill=RGB["red"])
    double_rule(draw, 104)
    draw.line((PAD, 1234, W - PAD, 1234), fill=RGB["rule"], width=2)
    foot = font("mono", 19)
    draw.text((PAD, 1252), f"{HANDLE}  ·  sosiografis.github.io", font=foot, fill=RGB["ink_3"])
    counter = f"SLIDE {index:02d} / {total:02d}"
    draw.text((W - PAD - _text_width(draw, counter, foot), 1252), counter, font=foot, fill=RGB["ink_3"])
    return canvas, draw


def kicker(draw, text: str, y: int) -> int:
    mono = font("mono-bold", 22)
    for line in wrap(draw, f"◆ {text.upper()}", mono, MAX_W)[:2]:
        draw.text((PAD, y), line, font=mono, fill=RGB["red"])
        y += 30
    return y + 14


def heading(draw, text: str, y: int, size: int = 62, max_lines: int = 2) -> int:
    lines, fnt = fit_lines(draw, text, "serif", size, MAX_W, max_lines, min_size=34)
    for line in lines:
        draw.text((PAD, y), line, font=fnt, fill=RGB["ink"])
        y += int(fnt.size * 1.12)
    draw.rectangle((PAD, y + 10, PAD + 120, y + 15), fill=RGB["red"])
    return y + 34


def body_block(draw, body: str, y: int, max_words: int = 65, size: int = 38) -> int:
    paragraphs, items, note, closing = parse_body(body)
    sans = font("sans", size)
    line_h = int(size * 1.42)
    budget = max_words
    for para in paragraphs:
        if budget <= 0:
            break
        words = para.split()
        text = " ".join(words[:budget])
        budget -= len(text.split())
        lines = wrap(draw, text, sans, MAX_W)
        for line in lines:
            draw.text((PAD, y), line, font=sans, fill=RGB["ink_2"])
            y += line_h
        y += 12
    if items:
        mono = font("mono-bold", 22)
        for item in items[:3]:
            if y > 1090:
                break
            lines, fnt = fit_lines(draw, item, "sans", 32, MAX_W - 24, 2, min_size=24)
            draw.rectangle((PAD, y + 6, PAD + 8, y + 6 + len(lines) * 44), fill=RGB["red"])
            ty = y
            for line in lines:
                draw.text((PAD + 24, ty), line, font=fnt, fill=RGB["ink_2"])
                ty += 44
            y = ty + 10
        del mono
    if note:
        lines, fnt = fit_lines(draw, note, "sans-bold", 26, MAX_W, 2, min_size=20)
        for line in lines:
            draw.text((PAD, y), line, font=fnt, fill=RGB["red"])
            y += 34
        y += 10
    if closing:
        y = callout(draw, "Catatan", closing, y)
    return y


def callout_height(draw, text: str) -> int:
    lines, _ = fit_lines(draw, text, "serif-italic", 36, MAX_W - 64, 3, min_size=24)
    return 62 + len(lines) * int(36 * 1.35) + 34


def watermark_numeral(canvas: Image.Image, index: int, top: int, bottom: int) -> None:
    """Angka slide raksasa bertinta samar untuk mengisi ruang kosong dengan sengaja.

    Bukan hiasan asal-asalan: nomor besar ini memberi mata tempat berhenti dan
    menjaga bidang kertas tetap terasa disusun, bukan sisa kosong.
    """
    height = bottom - top
    if height < 190:
        return
    draw = ImageDraw.Draw(canvas)
    size = min(230, max(140, int(height * 0.82)))
    fnt = font("serif", size)
    label = f"{index:02d}"
    tw = _text_width(draw, label, fnt)
    x = W - PAD - tw
    y = top + (height - int(size * 0.78)) // 2
    draw.text((x, y), label, font=fnt, fill=RGB["paper_lo"])
    draw.line((PAD, bottom - 14, PAD + 220, bottom - 14), fill=RGB["rule"], width=2)


def callout(draw, label: str, text: str, y: int) -> int:
    lines, fnt = fit_lines(draw, text, "serif-italic", 36, MAX_W - 64, 3, min_size=24)
    box_h = 62 + len(lines) * int(36 * 1.35) + 34
    y = min(y + 16, 1234 - box_h - 16)
    draw.rectangle((PAD, y, W - PAD, y + box_h), fill=RGB["paper_hi"], outline=RGB["ink"], width=2)
    draw.rectangle((PAD, y, PAD + 10, y + box_h), fill=RGB["red"])
    mono = font("mono-bold", 20)
    draw.text((PAD + 30, y + 18), label.upper(), font=mono, fill=RGB["red"])
    ty = y + 56
    for line in lines:
        draw.text((PAD + 30, ty), line, font=fnt, fill=RGB["ink"])
        ty += int(36 * 1.35)
    return y + box_h


# ---------------------------------------------------------------- slide


def render_cover(edition: dict, total: int, illustration: Path | None) -> Image.Image:
    canvas, draw = slide_frame(edition["rubric"], edition["edition_code"], 1, total)
    y = 160
    eyebrow = f"{edition['eyebrow']}"
    y = kicker(draw, eyebrow, y)
    y = heading(draw, edition["title"], y, size=76, max_lines=3)
    sub_size = 38
    sub_lines, sub_font = fit_lines(draw, edition["subtitle"], "sans", sub_size, MAX_W, 3, min_size=24)
    for line in sub_lines:
        draw.text((PAD, y), line, font=sub_font, fill=RGB["ink_2"])
        y += int(sub_size * 1.38)
    y += 22
    art = apply_halftone_red_accent(illustration, (MAX_W, 470))
    canvas.paste(art, (PAD, y))
    draw.rectangle((PAD, y, PAD + MAX_W - 1, y + 469), outline=RGB["ink"], width=3)
    y += 500
    caption = strip_markdown(edition.get("cover_caption") or "")
    if caption:
        cap_font = font("serif-italic", 26)
        lines = wrap(draw, caption, cap_font, MAX_W)
        if len(lines) > 2:
            # pastikan tidak terpotong di tepi kanan: sisa baris dipendekkan dengan elipsis
            kept = lines[:2]
            tail = kept[-1]
            while tail and _text_width(draw, tail + "…", cap_font) > MAX_W:
                tail = tail[:-1]
            kept[-1] = tail.rstrip() + "…"
            lines = kept
        for line in lines:
            draw.text((PAD, y), line, font=cap_font, fill=RGB["ink_3"])
            y += 34
    return canvas


def render_content(edition: dict, slide: dict, index: int, total: int) -> Image.Image:
    canvas, draw = slide_frame(edition["rubric"], edition["edition_code"], index, total)
    callout_text = slide.get("callout")
    box_h = callout_height(draw, callout_text) if callout_text else 0
    bottom = min(1234 - box_h - 16, 1234) if callout_text else 1234
    # isi teks dibatasi 65 kata (aturan QA), jadi sisa ruang sengaja diberi napas
    y = 150
    y = kicker(draw, f"{index - 1:02d} · {slide.get('kicker', '')}", y)
    y = heading(draw, slide.get("heading", ""), y, size=62, max_lines=2)
    y = body_block(draw, slide.get("body", ""), y)
    if callout_text:
        end = callout(draw, "Analogi", callout_text, y)
        if 1218 - end > 210:
            # ruang di bawah kotak catatan diisi nomor slide raksasa
            watermark_numeral(canvas, index, end + 10, 1218)
    elif y < 1150:
        watermark_numeral(canvas, index, y + 10, 1218)
    return canvas


def render_closing(edition: dict, index: int, total: int) -> Image.Image:
    canvas, draw = slide_frame(edition["rubric"], edition["edition_code"], index, total)
    y = 170
    y = kicker(draw, edition["rubric"], y)
    y = heading(draw, "Tahu istilahnya, berani bertanya.", y, size=64, max_lines=2)
    sans = font("sans", 34)
    y += 8
    for line in wrap(draw, "Simpan edisi ini. Bagikan ke teman diskusimu.", sans, MAX_W):
        draw.text((PAD, y), line, font=sans, fill=RGB["ink_2"])
        y += 48
    y += 30
    mono = font("mono-bold", 22)
    draw.text((PAD, y), "DAFTAR PUSTAKA", font=mono, fill=RGB["red"])
    y += 40
    ref_font = font("sans", 24)
    for i, ref in enumerate(edition.get("references", [])[:6], start=1):
        if y > 1160:
            break
        lines = wrap(draw, f"{i:02d}. {ref}", ref_font, MAX_W)
        for line in lines[:2]:
            draw.text((PAD, y), line, font=ref_font, fill=RGB["ink_2"])
            y += 32
        y += 6
    if 1040 - y > 220:
        # sedikit rujukan menyisakan bidang kosong besar — isi dengan nomor penutup
        watermark_numeral(canvas, total, y + 10, 1040)
    draw.text((PAD, 1120), f"IKUTI {HANDLE.upper()}", font=mono, fill=RGB["red"])
    follow = font("sans", 26)
    draw.text((PAD, 1152), "Istilah berikutnya? Usulkan lewat Surat Pembaca.", font=follow, fill=RGB["ink_2"])
    return canvas


def render_slides(edition: dict, out_dir: Path, illustration: Path | None = None) -> list[Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    total = len(edition.get("slides", [])) + 2  # sampul + isi + penutup
    files: list[Path] = []
    cover = render_cover(edition, total, illustration)
    cover_path = out_dir / "slide_01.png"
    cover.save(cover_path, "PNG")
    files.append(cover_path)
    for i, slide in enumerate(edition.get("slides", []), start=1):
        image = render_content(edition, slide, i + 1, total)
        path = out_dir / f"slide_{i + 1:02d}.png"
        image.save(path, "PNG")
        files.append(path)
    closing = render_closing(edition, total, total)
    path = out_dir / f"slide_{total:02d}.png"
    closing.save(path, "PNG")
    files.append(path)
    return files


def render_cover_asset(edition: dict, out_dir: Path, illustration: Path | None) -> Path:
    """Gambar sampul untuk situs: panorama lebar bergaya halftone."""
    out_dir.mkdir(parents=True, exist_ok=True)
    wide = apply_halftone_red_accent(illustration, (1400, 437))
    path = out_dir / f"{edition['slug']}.png"
    wide.save(path, "PNG", optimize=True)
    return path


# ---------------------------------------------------------------- video (Dika)


def build_video(slide_files: list[Path], audio: Path | None, out_file: Path, tmp_dir: Path) -> tuple[bool, str]:
    """Gabungkan slide + narasi jadi MP4 vertikal 1080×1920."""
    tmp_dir.mkdir(parents=True, exist_ok=True)
    concat = tmp_dir / "slides.txt"
    with open(concat, "w", encoding="utf-8") as fh:
        for path in slide_files:
            fh.write(f"file '{path.resolve()}'\n")
            fh.write("duration 6.5\n")
        fh.write(f"file '{slide_files[-1].resolve()}'\n")
    cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "concat", "-safe", "0", "-i", str(concat),
    ]
    if audio and Path(audio).exists():
        cmd += ["-i", str(audio)]
    cmd += [
        "-vf", "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=#f4eee1",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-pix_fmt", "yuv420p",
    ]
    if audio and Path(audio).exists():
        cmd += ["-c:a", "aac", "-b:a", "128k", "-shortest"]
    cmd += [str(out_file)]
    try:
        subprocess.run(cmd, check=True, capture_output=True, timeout=900)
        return True, "video tersusun"
    except (OSError, subprocess.CalledProcessError, subprocess.TimeoutExpired) as err:
        detail = getattr(err, "stderr", b"")
        if isinstance(detail, bytes):
            detail = detail.decode("utf-8", "ignore")
        return False, f"ffmpeg gagal: {str(detail)[:300] or err}"


# ---------------------------------------------------------------- HTML halaman


def _esc(value: str) -> str:
    return (
        str(value or "")
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def _inline(value: str) -> str:
    text = _esc(value)
    text = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", text)
    text = re.sub(r"\*(?!\s)(.+?)(?<!\s)\*", r"<em>\1</em>", text)
    return text


def _blocks_html(body: str) -> str:
    paragraphs, items, note, closing = parse_body(body)
    out = []
    for para in paragraphs:
        out.append(f'<p class="slide__text">{_inline(para)}</p>')
    if items:
        lis = "".join(f"<li>{_inline(item)}</li>" for item in items)
        out.append(f'<ul class="slide__terms">{lis}</ul>')
    if note:
        out.append(f'<p class="slide__note">{_inline(note)}</p>')
    if closing:
        out.append(
            '<p class="slide__band"><span class="slide__band-label">Catatan</span>'
            f'<span class="slide__band-text">{_inline(closing)}</span></p>'
        )
    return "".join(out)


def _glyph(letter: str) -> str:
    return f'<span class="monogram" aria-hidden="true">{_esc(letter)}</span>'


def _head(edition: dict, rubric_label: str, total: int, page_title: str) -> str:
    return f"""<header class="masthead">
  <div class="masthead__brand"><span class="slide__brand">Sosiografis<span class="slide__brand-dot">.</span></span>
  <span class="slide__edition">{_esc(edition['edition_code'])}</span></div>
</header>"""


def edition_html(edition: dict, image_url: str) -> str:
    """HTML mandiri untuk `_site/edisi/<slug>/index.html` (dipakai bila build Node tak tersedia)."""
    total = len(edition.get("slides", [])) + 2
    rubric_label = edition["rubric"]
    slides = []
    slides.append(
        f"""<article class="slide slide--cover" data-slide="1">
  <div class="slide__body">
    <p class="slide__kicker">{_esc(rubric_label)} · {_esc(edition['edition_code'])}</p>
    <p class="marginalia">{_esc(edition['eyebrow'])}</p>
    <h1 class="slide__title">{_inline(edition['title'])}</h1>
    <p class="slide__summary">{_inline(edition['subtitle'])}</p>
    <figure class="figure figure--wide"><img src="{_esc(image_url)}" alt="{_esc(edition['title'])}" loading="eager">
    <figcaption><span class="fig-num">Gbr. 1</span> — {_inline(edition.get('cover_caption', ''))}</figcaption></figure>
  </div>
  <footer class="slide__foot"><span>01 / {total:02d}</span><span>@sosiografis</span><span>GESER →</span></footer>
</article>"""
    )
    for i, slide in enumerate(edition.get("slides", []), start=2):
        slides.append(
            f"""<article class="slide" data-slide="{i}">
  <div class="slide__body">
    <p class="slide__kicker">{i - 1:02d} · {_esc(slide.get('kicker', ''))}</p>
    <h2 class="slide__heading">{_inline(slide.get('heading', ''))}</h2>
    {_blocks_html(slide.get('body', ''))}
  </div>
  <footer class="slide__foot"><span>{i:02d} / {total:02d}</span><span>@sosiografis</span><span>GESER →</span></footer>
</article>"""
        )
    refs = "".join(f"<li>{_inline(ref)}</li>" for ref in edition.get("references", []))
    tags = "".join(
        f'<li><a href="/arsip/?q={_esc(tag)}">#{_esc(tag)}</a></li>' for tag in edition.get("tags", [])
    )
    return f"""<!doctype html>
<html lang="id" class="no-js">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{_esc(edition['title'])} — Sosiografis</title>
  <meta name="description" content="{_esc(edition['subtitle'])}">
  <link rel="canonical" href="{SITE_URL}/edisi/{_esc(edition['slug'])}/">
  <meta property="og:title" content="{_esc(edition['title'])}">
  <meta property="og:description" content="{_esc(edition['subtitle'])}">
  <meta property="og:image" content="{_esc(image_url)}">
  <link rel="stylesheet" href="/css/site.css">
</head>
<body class="page-edisi">
  <a class="skip" href="#isi">Lompat ke isi</a>
  <main id="isi">
    <article class="edisi">
      <nav class="crumb"><a href="/arsip/">Arsip</a><span aria-hidden="true">/</span><span>{_esc(rubric_label)}</span>
      <span class="crumb__date">{_esc(edition['edition_code'])} · {_esc(edition['date'])}</span></nav>
      <section class="deck deck--static" data-deck>
        {''.join(slides)}
      </section>
      <div class="edisi__actions"><a class="btn btn--ghost" href="/arsip/">Semua edisi</a></div>
      <section class="edisi__refs">
        <header class="edisi__refs-head"><p class="eyebrow">Rujukan</p><h2>Selalu bersumber</h2></header>
        <ol class="refs">{refs}</ol>
        <ul class="tags">{tags}</ul>
      </section>
    </article>
  </main>
</body>
</html>
"""
