# Sosiografis

Jurnal visual masyarakat: membaca gejala sehari-hari dengan kacamata sosiologi, lalu mencetaknya kembali sebagai grafis.

- **Situs:** <https://syaifuddinsholehts.github.io/sosiografis.github.io/>
- **Dashboard redaksi:** <https://syaifuddinsholehts.github.io/sosiografis.github.io/admin/>

Situs ini statis dan dihosting gratis di GitHub Pages. Seluruh konten lives in `content/*.json`; dashboard redaksi menyimpan perubahan langsung ke repositori ini lewat GitHub API, lalu GitHub Actions membangun ulang situs dan menerbitkannya.

## Dashboard redaksi

Buka `/admin/`, lalu hubungkan dengan token GitHub:

1. Buka [pengaturan token GitHub](https://github.com/settings/personal-access-tokens/new) (fine-grained).
2. **Repository access:** *Only select repositories* → pilih `sosiografis.github.io`.
3. **Permissions → Repository permissions → Contents:** *Read and write*.
4. Buat token, salin, lalu tempel di dashboard. Token hanya disimpan di browser perangkat itu dan dikirim langsung ke `api.github.com`.

Di dashboard tersedia:

| Halaman | Isi |
| --- | --- |
| **Ringkasan** | Jumlah konten, edisi terbaru, status commit dan deploy. |
| **Edisi** | Daftar, pencarian, filter rubrik dan status; editor slide, Data Bicara (grafik), dan Kutipan Redaksi lengkap dengan pratinjau langsung. |
| **Surat Pembaca** | Daftar surat, status draf atau terbit, jawaban redaksi. |
| **Rubrik** | Nama, monogram, dan deskripsi rubrik. |
| **Situs** | Teks masthead, beranda, halaman Tentang, halaman Surat Pembaca, dan footer. |
| **Media** | Unggah gambar (diperkecil dan dikonversi ke WebP di browser), salin path, hapus. |

Setiap tombol simpan membuat satu commit di branch `main`. Deploy berjalan otomatis ±1–2 menit kemudian.

### Format teks

- Paragraf dipisahkan dengan baris kosong.
- `**tebal**` dan `*miring*` didukung di judul slide, isi slide, ringkasan, dan jawaban surat.
- Setiap edisi sebaiknya memiliki rujukan: nama, tahun, judul, dan tautan sumber.

## Menjalankan secara lokal

Perlu Node.js 18 atau lebih baru. Tidak ada dependensi yang harus dipasang.

```bash
npm run dev     # membangun situs ke _site/ lalu menjalankan server di http://localhost:3000
npm run build   # hanya membangun
npm run serve   # hanya menjalankan server
```

Dashboard lokal: <http://localhost:3000/admin/>. Karena memakai modul ES, situs harus dibuka lewat server HTTP, bukan berkas `file://`.

Untuk menguji hasil build di bawah basis path lain (seperti GitHub Pages proyek), tentukan `SITE_BASE` dan `SITE_URL`:

```bash
SITE_BASE=/nama-repo/ SITE_URL=https://pengguna.github.io/nama-repo SITE_OUT=/tmp/uji/nama-repo npm run build
```

## Struktur

```
content/           sumber kebenaran: site, rubrics, editions, letters (JSON)
assets/img/        gambar (WebP) → disalin ke /img/
assets/fonts/      Fraunces, Plus Jakarta Sans, IBM Plex Mono (woff2)
src/shared/        modul bersama: model, teks, kartu, grafik, utilitas DOM
src/templates/     halaman: layout, beranda, arsip, edisi, surat, tentang
src/styles/        css/site.css
src/scripts/       js/site.js (interaksi situs)
src/admin/         dashboard redaksi (statis, tanpa server)
src/lib/           pemuat konten, berkas, dan SEO untuk build
build.js           generator: content/*.json → _site/
tools/serve.js     server statis untuk pratinjau lokal
.github/workflows/ deploy ke GitHub Pages dan pemeriksaan konten
```

## Deploy

Workflow `Deploy ke GitHub Pages` berjalan setiap kali ada push ke `main` dan dapat dijalankan manual dari tab Actions. Hasil build di `_site/` diunggah sebagai artifact Pages.

Aktivasi pertama (sekali saja): **Settings → Pages → Build and deployment → Source: GitHub Actions**, lalu jalankan ulang workflow dari tab Actions.
