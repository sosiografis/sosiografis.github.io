#!/usr/bin/env python3
"""Uji cepat GOOGLE_SHEETS_WEBHOOK (Apps Script) tanpa menunggu edisi baru.

Pakai:
    export GOOGLE_SHEETS_WEBHOOK='https://script.google.com/macros/s/.../exec'
    export GOOGLE_SHEETS_TOKEN='kata-sandi-yang-sama-dengan-SHARED_TOKEN'
    python kantor_cloud/sheets_test.py

Skrip ini mengirim satu baris uji bertanda "uji" ke spreadsheet, lalu
memastikan balasannya JSON `{"ok": true}`. Kalau berhasil, satu baris contoh
akan muncul di sheet — hapus saja baris itu setelahnya.
"""

from __future__ import annotations

import json
import os
import sys

import requests


def main() -> int:
    hook = os.environ.get("GOOGLE_SHEETS_WEBHOOK", "").strip()
    token = os.environ.get("GOOGLE_SHEETS_TOKEN", "").strip()
    if not hook:
        print("GOOGLE_SHEETS_WEBHOOK belum diisi.")
        return 2
    if "/exec" not in hook:
        print("URL harus berakhiran /exec (bukan /dev). Salin ulang dari Deploy → Manage deployments.")
        return 2

    payload = {
        "slug": "uji-koneksi",
        "title": "Baris uji dari kantor_cloud/sheets_test.py",
        "rubric": "Uji",
        "date": "—",
        "qa_score": 100,
        "distribution_ok": True,
        "url": "https://sosiografis.github.io",
        "token": token,
    }
    try:
        resp = requests.post(hook, json=payload, timeout=45, allow_redirects=True)
    except requests.RequestException as err:
        print(f"Gagal menghubungi webhook: {err}")
        return 1
    print(f"HTTP {resp.status_code}")
    try:
        data = resp.json()
    except ValueError:
        print("Balasan bukan JSON. Biasanya berarti Apps Script error — cek Executions di editor.")
        print(resp.text[:400])
        return 1
    print(json.dumps(data, ensure_ascii=False))
    if data.get("ok"):
        print("Berhasil: baris uji masuk ke spreadsheet. Hapus barisnya setelah dicek.")
        return 0
    print("Ditolak. Penyebab tersering: SHARED_TOKEN di Apps Script beda dengan GOOGLE_SHEETS_TOKEN.")
    return 1


if __name__ == "__main__":
    sys.exit(main())
