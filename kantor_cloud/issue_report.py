#!/usr/bin/env python3
"""Tempel hasil cek ke issue laporan, memakai REST API langsung.

Dipakai workflow `3 · Cek model Gemini`. Kenapa tidak `gh issue create`?
Langkah shell sebelumnya gagal tanpa jejak yang bisa dibaca, jadi jalur ini
dibuat sesederhana mungkin: satu permintaan PATCH/POST, tiap kegagalan dicetak
lengkap dengan kode status dan badan balasan.

Urutan pencarian issue tujuan:
  1. `ISSUE_NOMOR` (repo variable `KANTOR_HASIL_ISSUE`) — paling andal.
  2. Issue terbuka berjudul `JUDUL_ISSUE`.
  3. Bila tidak ada, buat issue baru.

Selalu keluar dengan kode 0 supaya kegagalan pelaporan tidak memerahkan run.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import requests

API = "https://api.github.com"


def main() -> int:
    token = (os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN") or "").strip()
    repo = os.environ.get("REPO", "").strip()
    judul = os.environ.get("JUDUL_ISSUE", "Cek model Gemini (hasil otomatis)").strip()
    nomor = os.environ.get("ISSUE_NOMOR", "").strip()
    run_url = os.environ.get("RUN_URL", "").strip()
    hasil_file = Path("/tmp/hasil.txt")

    if not token or not repo:
        print("GITHUB_TOKEN/REPO kosong — pelaporan dilewati.")
        return 0

    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    hasil = hasil_file.read_text(encoding="utf-8") if hasil_file.exists() else "(tidak ada keluaran)"

    # 1. cari nomor issue bila belum diberikan
    if not nomor:
        try:
            resp = requests.get(
                f"{API}/repos/{repo}/issues",
                headers=headers,
                params={"state": "all", "per_page": 100},
                timeout=45,
            )
            if resp.status_code == 200:
                for item in resp.json():
                    if item.get("title") == judul and "pull_request" not in item:
                        nomor = str(item["number"])
                        break
            else:
                print(f"GET issues → HTTP {resp.status_code}: {resp.text[:200]}")
        except requests.RequestException as err:
            print(f"GET issues gagal: {err}")

    # 2. buat bila belum ada
    if not nomor:
        try:
            resp = requests.post(
                f"{API}/repos/{repo}/issues",
                headers=headers,
                json={"title": judul, "body": "Issue ini diisi otomatis oleh workflow **3 · Cek model Gemini**."},
                timeout=45,
            )
            if resp.status_code in (200, 201):
                nomor = str(resp.json()["number"])
                print(f"Issue hasil dibuat: #{nomor}")
            else:
                print(f"POST issue → HTTP {resp.status_code}: {resp.text[:300]}")
        except (requests.RequestException, KeyError) as err:
            print(f"POST issue gagal: {err}")

    if not nomor:
        print("Tidak ada issue tujuan; hasil tetap tersimpan sebagai artefak.")
        return 0

    # 3. tempel komentar
    isi = f"```\n{hasil}\n```\n\n_Run: {run_url}_" if run_url else f"```\n{hasil}\n```"
    try:
        resp = requests.post(
            f"{API}/repos/{repo}/issues/{nomor}/comments",
            headers=headers,
            json={"body": isi},
            timeout=45,
        )
    except requests.RequestException as err:
        print(f"POST komentar gagal: {err}")
        return 0
    if resp.status_code in (200, 201):
        print(f"Hasil ditempel ke issue #{nomor}.")
    else:
        print(f"POST komentar → HTTP {resp.status_code}: {resp.text[:300]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
