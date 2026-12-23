# Panduan Membuat Installer Windows (.EXE) — Asisten Skripsi

Arsitektur desktop ini sudah dipisahkan aman dari server:
- **TIDAK menyertakan** folder `server/`, `data/`, `.env`, `GEMINI_API_KEY`, `LICENSE_SECRET`, maupun secret webhook payment gateway ke dalam file `.EXE`.
- Pembeli memakai **API Key Gemini mandiri (BYOK)** di menu **Pasang API Key** dan aktivasi **Kode Lisensi** yang terikat Hardware ID (HWID) PC pembeli.
- Keamanan Electron aktif penuh: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, serta `DevTools` otomatis dinonaktifkan pada file `.EXE` produksi.

---

## Cara 1 — Build di PC Windows Anda (Offline / Lokal)

Pastikan Node.js 20+ sudah terpasang di Windows, lalu buka PowerShell / CMD di folder proyek ini:

```powershell
# 1. Install dependensi utama (cukup sekali)
npm install

# 2. Siapkan frontend khusus mode pembeli .EXE
# Ganti URL jika server lisensi Anda berbeda
$env:VITE_LICENSE_SERVER_URL="https://asistenskripsi.com"
npm run build:exe:web

# 3. Masuk folder electron & build installer Windows (.exe)
cd electron
npm install
npm run build:win
```

Setelah selesai, file siap jual berada di folder **`electron/release/`**:
- `Asisten Skripsi-Setup-1.0.0.exe` (Installer Windows lengkap + shortcut Desktop & Start Menu)
- `Asisten Skripsi-Portable-1.0.0.exe` (Langsung jalan tanpa install)

---

## Cara 2 — Build Otomatis via GitHub Actions (Tanpa Install di Laptop)

1. Push proyek ini ke repository GitHub pribadi Anda.
2. Buka tab **Actions** → pilih **Build Windows EXE Installer** → klik **Run workflow**.
3. Masukkan URL server lisensi cloud Anda (misalnya `https://asistenskripsi.com`), lalu klik **Run workflow**.
4. Tunggu ±3–5 menit, lalu unduh hasilnya di bagian **Artifacts → Asisten-Skripsi-Windows-EXE**.

---

## Checklist Wajib Sebelum Dijual

1. Pastikan server web/Cloud Run sudah aktif di `https://asistenskripsi.com` (atau URL Cloud Run Anda) agar verifikasi lisensi & HWID berjalan.
2. Jika Anda mengisi environment variable `ALLOWED_ORIGINS` di server, tambahkan **`app://asistenskripsi`** ke daftarnya (dipisah koma) agar request dari `.EXE` tidak terblokir CORS.
3. Buat kode lisensi pembeli lewat **Panel Admin → Registri** atau perintah `npm run keygen`.
