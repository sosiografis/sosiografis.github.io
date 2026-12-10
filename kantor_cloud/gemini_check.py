#!/usr/bin/env python3
"""Cek kunci Gemini & daftar model yang benar-benar bisa dipakai.

Pakai:
    export GEMINI_API_KEY='...'
    python kantor_cloud/gemini_check.py            # uji model bawaan
    python kantor_cloud/gemini_check.py gemini-2.5-flash gemini-2.0-flash

Skrip ini memanggil endpoint daftar model (GET /v1beta/models) lalu mencoba
satu permintaan kecil ke setiap kandidat. Hasilnya: nama model yang menjawab,
plus pesan jelas untuk yang gagal (404 nama salah, 429 kuota, 503 sibuk,
403 kunci ditolak). Isi repo variable `GEMINI_MODEL` dengan nama yang lolos.
"""

from __future__ import annotations

import os
import sys

import requests

from common import GEMINI_MODELS

BASE = "https://generativelanguage.googleapis.com/v1beta"


def list_models(key: str) -> list[str]:
    try:
        resp = requests.get(f"{BASE}/models", headers={"x-goog-api-key": key}, timeout=45)
    except requests.RequestException as err:
        print(f"Daftar model tidak bisa diambil: {err}")
        return []
    if resp.status_code != 200:
        print(f"Daftar model ditolak (HTTP {resp.status_code}): {resp.text[:300]}")
        return []
    out = []
    for item in resp.json().get("models", []):
        methods = item.get("supportedGenerationMethods") or []
        if "generateContent" not in methods:
            continue
        out.append(item.get("name", "").removeprefix("models/"))
    return sorted(out)


def probe(key: str, model: str) -> tuple[bool, str]:
    payload = {
        "contents": [{"role": "user", "parts": [{"text": "Balas satu kata: siap"}]}],
        "generationConfig": {"maxOutputTokens": 16, "temperature": 0},
    }
    try:
        resp = requests.post(
            f"{BASE}/models/{model}:generateContent",
            headers={"x-goog-api-key": key, "Content-Type": "application/json"},
            json=payload,
            timeout=90,
        )
    except requests.RequestException as err:
        return False, f"tidak terjangkau: {err}"
    if resp.status_code == 200:
        try:
            text = resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
        except (KeyError, IndexError):
            text = "(balasan kosong)"
        return True, text[:40]
    if resp.status_code == 404:
        return False, "404 — nama model tidak ada / tidak untuk kunci ini"
    if resp.status_code == 429:
        return False, "429 — kuota habis atau rate limit"
    if resp.status_code == 403:
        return False, "403 — kunci ditolak atau API belum diaktifkan"
    if resp.status_code == 503:
        return False, "503 — model sedang sibuk, coba lagi nanti"
    return False, f"HTTP {resp.status_code}: {resp.text[:160]}"


def main() -> int:
    key = (os.environ.get("GEMINI_API_KEY") or "").strip()
    if not key:
        print("GEMINI_API_KEY kosong atau belum terpasang.")
        print("Di GitHub: Settings → Secrets and variables → Actions → Secrets → New repository secret")
        print("  Name: GEMINI_API_KEY   Value: kunci dari https://aistudio.google.com/apikey")
        return 2

    candidates = sys.argv[1:] or GEMINI_MODELS
    print(f"Kandidat: {', '.join(candidates)}\n")

    available = list_models(key)
    if available:
        print("Model yang tersedia untuk kunci ini:")
        for name in available:
            print(f"  - {name}")
        print()

    working = []
    for model in candidates:
        ok, detail = probe(key, model)
        print(f"[{'SIAP' if ok else 'GAGAL'}] {model} — {detail}")
        if ok:
            working.append(model)

    print()
    if working:
        print("Isi repo variable GEMINI_MODEL dengan salah satu (urutan = prioritas):")
        print("  " + ",".join(working))
        return 0
    print("Tidak ada kandidat yang menjawab. Pilih dari daftar model di atas, lalu jalankan ulang:")
    print("  python kantor_cloud/gemini_check.py <nama-model>")
    return 1


if __name__ == "__main__":
    sys.exit(main())
