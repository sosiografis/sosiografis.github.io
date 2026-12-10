# Kantor Virtual Sosiografis

Enam "karyawan" otomatis yang memproduksi dan menerbitkan satu edisi Sosiografis
tanpa biaya (GitHub Actions + free tier). Rujukan lengkap: `SPEC-TEKNIS-KANTOR-VIRTUAL-SOSIOGRAFIS.md`.

```
Pintu 1 — .github/workflows/1-produksi-edisi.yml
  Rina (riset) → Bima (nulis) → Pak Hadi (QA) → Sari (render slide) → Dika (video) → PR draft
Pintu 2 — .github/workflows/2-terbit-otomatis.yml
  tunggu GitHub Pages → Buffer (IG carousel, utas X, TikTok) → Telegram + Google Sheets
```

## Cara memakai

Tiga pintu, pilih yang paling nyaman:

1. **Lewat issue (cara paling andal):** buat issue baru, beri label `ide-konten`.
   Judul = topik; baris pertama badan = nama rubrik (mis. `Bedah Gejala`),
   sisanya catatan untuk Bima. Cara ini tidak bergantung pada tombol
   "Run workflow" yang bisa disembunyikan oleh setelan org.
2. **Lewat tombol:** Actions → *Kantor Virtual — mulai produksi* → Run workflow.
   Workflow tipis ini memanggil *1 · Produksi edisi*; dipakai kalau tombol
   "Run workflow" pada workflow 1 sendiri tidak muncul.
3. **Revisi:** komentari `@revisi tambah rujukan BPS` pada PR draf. Workflow
   memakai ulang cabang `draft/<slug>`, memperbarui naskah + slide + badan PR.

Setelah PR di-merge (label `draft/<slug>`), Pintu 2 menunggu
`https://sosiografis.github.io/assets/social/<slug>/slide_01.png` balas 200,
baru mengirim ke Buffer. Kalau Pages belum siap, distribusi ditunda dan
notifikasi Telegram dikirim — jalankan ulang workflow *2 · Terbit otomatis*.

## Berkas

| Berkas | Isi |
| --- | --- |
| `common.py` | palet & tipografi situs, rubrik resmi, helper slug/nomor/JSON |
| `agents.py` | Rina (OpenAlex + Wikipedia), Bima (Gemini), Pak Hadi (QA), Sari (FLUX.1), Dika (edge-tts), Tari (Buffer) |
| `render.py` | mesin visual: halftone, kerangka slide, PNG 1080×1350, sampul 1400×437, MP4, HTML fallback |
| `cloud_produce.py` | orkestrator Pintu 1 (menulis `content/editions.json`, `assets/social/<slug>/`, `.pr_body_tmp.md`) |
| `cloud_publish.py` | orkestrator Pintu 2 (polling Pages, distribusi, notifikasi) |
| `intent.py` | menerjemahkan dispatch / issue / komentar `@revisi` jadi variabel kerja |
| `local.py` | jalur lokal: produksi + (opsional) PR draft lewat `gh` |
| `dry_run.py` | uji kering §8.3: jalankan seluruh rantai di salinan sementara lalu periksa hasilnya |
| `../.github/workflows/0-mulai-produksi.yml` | pemicu tipis (workflow_dispatch → workflow 1) untuk org yang mengunci tombol Run workflow |

## Jalur lokal (cadangan, tanpa Actions)

Kalau izin Actions organisasi belum terbuka, produksi bisa dijalankan dari
komputer sendiri:

```bash
python kantor_cloud/local.py "Uang rokok dan solidaritas warung" --rubrik "Bedah Gejala"
# tinjau assets/social/<slug>/slide_*.png dan .pr_body_tmp.md
python kantor_cloud/local.py "Uang rokok dan solidaritas warung" --rubrik "Bedah Gejala" --ship
```

Tanpa `--ship` tidak ada yang di-commit. Dengan `--ship`, skrip membuat cabang
`draft/<slug>`, commit, push, dan membuka PR draft lewat `gh` — jalur yang sama
dengan Pintu 1, hanya pemicunya tangan Anda, bukan runner GitHub.

## Uji lokal

```bash
python -m venv .venv && . .venv/bin/activate
pip install -r kantor_cloud/requirements.txt
sudo apt-get install -y ffmpeg fonts-dejavu-core fonts-urw-base35
python kantor_cloud/dry_run.py "Kerumunan di halte bus kota"
```

Tanpa kunci API, seluruh rantai tetap berjalan (mode lokal): naskah darurat
bertanda `[CEK SUMBER]`, ilustrasi siluet halftone, dan video dilewati.

## Keamanan

Repo ini milik **organisasi** `sosiografis`, jadi `github.actor` tidak pernah sama
dengan `github.repository_owner`. Guard-nya:

```
github.actor == github.repository_owner
  || contains(format(',{0},', vars.KANTOR_OWNERS), format(',{0},', github.actor))
```

`KANTOR_OWNERS` adalah repo **variable** berisi daftar username yang boleh memicu,
dipisah koma (mis. `syaifuddinsholehts,teman-redaksi`). Kosongkan untuk mengunci
total. Setiap job juga mensyaratkan bentuk event yang sah (label `ide-konten`,
komentar diawali `@revisi`, merge dari cabang `draft/*`). Seluruh input dari
issue/komentar masuk lewat `env:` dan `GITHUB_OUTPUT`, tidak pernah dinterpolasi
ke shell.

## Yang tidak disentuh

`index.html`, `arsip/`, `pelajaran/`, `tentang/`, `surat-pembaca/`, `css/site.css`,
`js/site.js`, `fonts/*` tetap buatan tangan. Kantor Virtual hanya menambah data
(`content/editions.json`) dan aset (`assets/img/<slug>.png`, `assets/social/<slug>/`),
lalu menyerahkan sisanya ke `node build.js` (feed, sitemap, halaman arsip).
