/**
 * Sosiografis — penerima log untuk Google Sheets
 * Dipasang sekali di Google Apps Script, lalu URL-nya disimpan sebagai
 * secret `GOOGLE_SHEETS_WEBHOOK` di repo GitHub.
 *
 * Cara pakai (sekali saja):
 *  1. Buka https://sheets.new → beri nama "Sosiografis — Log Edisi".
 *     Baris 1 (header) isi: tanggal | slug | judul | rubrik | skor_qa | distribusi | url
 *  2. Menu Extensions → Apps Script. Hapus isi default, tempel seluruh berkas ini.
 *  3. Ganti SHARED_TOKEN di bawah dengan kata sandi acak buatan Anda
 *     (mis. hasil dari https://www.uuidgenerator.net/ — 20+ karakter).
 *  4. Deploy → New deployment → pilih tipe "Web app".
 *       Description : Kantor Virtual Sosiografis
 *       Execute as  : Me
 *       Who has access : Anyone
 *     Klik Deploy → Authorize access → pilih akun → Advanced → "Go to … (unsafe)" →
 *     Allow. (Peringatan "unsafe" itu normal untuk skrip pribadi.)
 *  5. Salin "Web app URL" (bentuknya https://script.google.com/macros/s/AKfy…/exec).
 *  6. Di GitHub: Settings → Secrets and variables → Actions → New repository secret
 *       Name : GOOGLE_SHEETS_WEBHOOK   Value : (URL tadi)
 *       Name : GOOGLE_SHEETS_TOKEN     Value : (SHARED_TOKEN yang sama)
 *  7. Uji: jalankan `python kantor_cloud/sheets_test.py` dengan kedua nilai itu
 *     di environment, atau tunggu distribusi edisi berikutnya.
 *
 * Catatan: setiap kali Anda mengubah kode di sini, lakukan
 * Deploy → Manage deployments → Edit (ikon pensil) → Version: New version →
 * Deploy, supaya URL lama tetap berlaku.
 */

const SHARED_TOKEN = 'GANTI-DENGAN-KATA-SANDI-ACAK';
const SHEET_NAME = 'Log'; // ganti bila nama tab di spreadsheet berbeda

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (SHARED_TOKEN && body.token !== SHARED_TOKEN) {
      return respond({ ok: false, error: 'token salah' });
    }
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME)
      || SpreadsheetApp.getActiveSpreadsheet().insertSheet(SHEET_NAME);
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(['tanggal', 'slug', 'judul', 'rubrik', 'skor_qa', 'distribusi', 'url']);
    }
    sheet.appendRow([
      new Date(),
      body.slug || '',
      body.title || '',
      body.rubric || '',
      body.qa_score === undefined ? '' : body.qa_score,
      body.distribution_ok ? 'terkirim' : 'sebagian/gagal',
      body.url || '',
    ]);
    return respond({ ok: true, rows: sheet.getLastRow() - 1 });
  } catch (err) {
    return respond({ ok: false, error: String(err) });
  }
}

// Supaya URL bisa dicek di browser tanpa mengubah apa pun.
function doGet() {
  return respond({ ok: true, service: 'sosiografis-sheets', sheet: SHEET_NAME });
}

function respond(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
