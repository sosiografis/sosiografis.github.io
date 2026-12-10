# Sosiografis

Jurnal visual masyarakat: membaca gejala sehari-hari dengan kacamata sosiologi, lalu mencetaknya kembali sebagai grafis.

- **Situs:** <https://sosiografis.github.io/>
- **Dashboard redaksi:** <https://sosiografis.github.io/admin/>

Situs ini statis dan dihosting gratis di GitHub Pages. Seluruh konten lives in `content/*.json`; dashboard redaksi menyimpan perubahan langsung ke repositori ini lewat GitHub API, lalu GitHub Actions membangun ulang situs dan menerbitkannya.

## Dashboard redaksi

Buka `/admin/`, lalu hubungkan dengan token GitHub:

1. Buka [pengaturan token GitHub](https://github.com/settings/personal-access-tokens/new) (fine-grained).
2. **Repository access:** *Only select repositories* → pilih `sosiografis.github.io`.
3. **Permissions → Repository permissions → Contents:** *Read and write* (tambahkan **Issues:** *Read-only* bila repositori privat, supaya Kotak Masuk dapat membaca issue).
4. Buat token, salin, lalu tempel di dashboard. Token hanya disimpan di browser perangkat itu dan dikirim langsung ke `api.github.com`.

Di dashboard tersedia:

| Halaman | Isi |
| --- | --- |
| **Ringkasan** | Jumlah konten, edisi terbaru, status commit dan deploy. |
| **Edisi** | Daftar, pencarian, filter rubrik dan status; editor slide, Data Bicara (grafik), dan Kutipan Redaksi lengkap dengan pratinjau langsung. |
| **Pelajaran** | Daftar materi per kategori; editor tujuan belajar, bagian materi, istilah kunci, kuis pilihan ganda, dan rujukan, lengkap dengan pratinjau langsung. |
| **Surat Pembaca** | Daftar surat, status draf atau terbit, jawaban redaksi. |
| **Kotak Masuk** | Issue GitHub dari formulir Surat Pembaca (label `surat-pembaca`) yang belum ditutup; satu klik “Jadikan draf surat” membuka editor surat yang sudah terisi nama, asal, dan pertanyaan. |
| **Rubrik** | Nama, monogram, dan deskripsi rubrik. |
| **Situs** | Teks masthead, beranda, halaman Tentang, halaman Surat Pembaca, dan footer. |
| **Media** | Unggah gambar (diperkecil dan dikonversi ke WebP di browser), salin path, hapus. |

Setiap tombol simpan membuat satu commit di branch `main`. Deploy berjalan otomatis ±1–2 menit kemudian.

### Format teks

- Paragraf dipisahkan dengan baris kosong.
- `**tebal**` dan `*miring*` didukung di judul slide, isi slide, ringkasan, jawaban surat, dan isi bagian materi.
- Setiap edisi sebaiknya memiliki rujukan: nama, tahun, judul, dan tautan sumber.

### Blok slide

Selain paragraf biasa, isi slide bisa memuat tiga blok khusus:

| Tulis | Tampil |
| --- | --- |
| `01. **Fenomena** Kita antre walau tak ada yang menyuruh.` (satu blok, satu baris per poin) | Daftar bernomor: angka di kotak tinta, label mono merah, teks di sebelahnya. |
| `01. **Sosiologi dasar** \| Basic (Pure) Sociology \| Riset dan uji teori.` | Poin bernomor dengan istilah asli: miring abu di bawah label. |
| `> **Punya pertanyaan?** Kirim lewat Surat Pembaca.` | Kotak tinta penutup, label mono merah di atas teks Fraunces. |
| `> C. Wright Mills, *The Sociological Imagination* (1959).` | Kotak tinta tanpa label, untuk kutipan atau sumber. |
| `- **Tempat** sepatu di rumah: biasa di London, janggal di Tokyo` (satu blok, satu baris per istilah) | Baris istilah: label mono merah di kiri, teks di kanan. |
| `! Catatan redaksi: istilah netral, bukan vonis moral.` | Catatan merah satu baris — peringatan atau penegasan redaksi. |
| `_ Gbr. 2 — Yang datang terlambat: tak keliru, hanya jadi perhatian.` | Catatan kaki miring (mono abu) — sumber, keterangan gambar, atau catatan kecil. |

Field tambahan per slide (opsional): `label` (kicker “01 · Label”, mengganti “Rubrik · No.”), `pronounce` (baris cara baca di bawah judul, mis. “pe·ri·la·ku me·nyim·pang / nomina”), `tag` + `tagEn` (baris label tujuan, mis. “Tujuan 01 dari 04” dan “Cultural sensitivity”), `marginalia` (catatan miring di atas judul), dan `pairs` (kartu pendamping `{ label, title, text }` — dua kartu tampil berdampingan dengan tanda +, tiga kartu atau lebih menjadi kisi dua kolom). Sampul bisa memakai `cover.wide: true` untuk gambar panorama (rasio 16:5, bukan 3:2).

### Edisi dari rubrik Pelajaran

Rubrik **Pelajaran** punya dua jenis isi: materi (`content/lessons.json`, halaman `/pelajaran/<slug>/`) dan **edisi bergambar** (`content/editions.json` dengan `rubric: "pelajaran"`, halaman `/edisi/<slug>/`). Edisi semacam ini tampil di beranda dan arsip berlabel “Pelajaran”, serta dikumpulkan di blok “Edisi Pelajaran” pada halaman `/pelajaran/` — pengantar bergambar sebelum materi. Penomoran `number` dihitung per rubrik, jadi edisi pertama Pelajaran memakai `01`.

### Aksesibilitas & perilaku halaman

- **Tanpa JavaScript**, `<html>` tetap memakai kelas `no-js` dan navigasi mobile tampil terbuka (tombol Menu disembunyikan). Skrip kecil di `<head>` menukar kelas itu menjadi `js` sebelum CSS selesai dimuat, jadi saat JS aktif menu bekerja seperti biasa.
- **Target sentuh** minimal 44 px: tombol Menu, tautan navigasi, chip filter, tautan footer, tagar, dan tombol simpan kartu.
- **Rubrik di ponsel**: kisi dua kolom dengan deskripsi dipangkas dua baris; deskripsi lengkap ada di halaman rubriknya.
- **Rubrik tanpa isi** tidak menampilkan hitungan nol, melainkan “Segera hadir”. Rubrik Pelajaran menghitung materi **dan** edisi bergambarnya.
- **Footer ponsel** meringkas daftar rubrik menjadi satu tautan “Semua rubrik”.
- **Retensi**: setelah bagian Tentang, beranda menampilkan band “Terus membaca” — daftar edisi selain sorotan, tautan kanal sosial, dan RSS. Judulnya memakai `home.archiveTitle`, kalimatnya `home.keepLead`.
- **Titik masuk** ada di hero: tombol kedua “Mulai dari edisi perdana” muncul selama edisi yang disorot bukan edisi perdana.

### Rubrik khusus

Rubrik tetap (Kamus Saku, Bedah Gejala, Data Bicara, Jejak Pemikir, Kutipan Redaksi) punya halaman arsip sendiri; Pelajaran dan Surat Pembaca punya halaman tersendiri. Di luar itu ada **rubrik khusus** yang tidak masuk kisi “tujuh rubrik tetap” di beranda dan Tentang, tetapi edisinya tetap tampil di beranda dan arsip: saat ini `perkenalan` (*Perkenalan*, edisi pengantar). Daftarnya ada di `SPECIAL_RUBRICS` (`src/shared/model.js`).

## Rubrik Pelajaran

Rubrik **Pelajaran** berisi materi sosiologi yang disusun sistematis sesuai kurikulum. Materinya disimpan di `content/lessons.json` (berbeda dari `content/editions.json`) dan diterbitkan sebagai halaman `/pelajaran/`, `/pelajaran/kategori/<id>/`, dan `/pelajaran/<slug>/`.

Setiap materi memiliki:

| Field | Isi |
| --- | --- |
| `slug`, `title`, `summary` | Alamat halaman, judul, dan ringkasan. |
| `category`, `order`, `level`, `date` | Kategori (tag materi), urutan dalam kategori, jenjang, dan tanggal. |
| `objectives[]` | Tujuan belajar. |
| `sections[]` | Bagian materi: `{ heading, body }`. |
| `keyTerms[]` | Istilah kunci: `{ term, definition }`. |
| `quiz[]` | Kuis ringan: `{ question, options[], answer, explanation }`; `answer` adalah indeks pilihan yang benar. |
| `references[]`, `tags[]` | Rujukan dan tagar. |

Kategori bawaan, mengikuti urutan kurikulum: **Pengantar**, **Konsep Dasar**, **Sosiologi Tematik**, dan **Sosiologi Agama**. Kategori lain boleh ditambahkan (ketik langsung di kolom kategori); kategori baru tampil setelah kategori bawaan.

Penyajiannya sama dengan rubrik lain: daftar memakai tata letak arsip (chip kategori, pencarian, hitungan, kartu), dan halaman materi memakai kerangka halaman edisi (remah roti, aksi simpan dan bagikan, rujukan dan tagar, "Baca juga"). Yang berbeda hanya fitur tambahannya: progres baca, tag kategori, dan kuis.

Pembaca bisa:

- melihat **progres membaca** per materi (pita di atas halaman materi dan meter pada kartu di daftar);
- memberi **tanda selesai baca** dan mencabutnya kapan saja;
- mengerjakan **kuis ringan** di akhir bacaan, melihat penjelasan tiap soal, dan mengulanginya;
- menyaring daftar dengan chip kategori, pencarian, filter "Belum selesai", dan filter "Tersimpan".

Progres, tanda selesai, dan hasil kuis disimpan di `localStorage` perangkat pembaca dengan kunci `sosiografis:pelajaran`. Tombol simpan memakai kunci `sosiografis:tersimpan` yang sama dengan edisi, dengan awalan `pelajaran:<slug>` untuk materi. Tidak ada data yang dikirim ke server.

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
content/           sumber kebenaran: site, rubrics, editions, letters, lessons (JSON)
assets/img/        gambar (WebP) → disalin ke /img/
assets/fonts/      Fraunces, Space Grotesk, Space Mono (woff2) dari kit merek
assets/logo/       logo SVG (wordmark, stempel, lockup, masthead) dan sampul rubrik → disalin ke /logo/
src/shared/        modul bersama: model, teks, kartu, grafik, materi pelajaran, progres, merek (brand.js), ikon (icons.js)
src/templates/     halaman: layout, beranda, arsip, edisi, surat, pelajaran, tentang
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
