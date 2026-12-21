# HTML to Video Studio PRO

Aplikasi lokal untuk merender HTML menjadi MP4 menggunakan Playwright (Chromium) dan FFmpeg.

## Persyaratan
- Node.js 18 atau lebih baru
- FFmpeg terpasang dan perintah `ffmpeg` tersedia di PATH
- Internet saat instalasi dependency npm (tidak diperlukan untuk menjalankan setelah semuanya terpasang)

## Instalasi

### Windows
1. Install Node.js: https://nodejs.org/
2. Install FFmpeg dan tambahkan folder `bin` ke PATH: https://ffmpeg.org/download.html
3. Ekstrak folder project.
4. Buka terminal/CMD di folder project, jalankan:

```bash
npm install
npx playwright install chromium
npm start
```

5. Buka http://localhost:3000

### macOS
```bash
brew install ffmpeg
npm install
npx playwright install chromium
npm start
```

### Ubuntu/Debian
```bash
sudo apt update
sudo apt install -y ffmpeg
npm install
npx playwright install --with-deps chromium
npm start
```

## Menggunakan aplikasi
1. Paste kode HTML atau upload file `.html`.
2. Klik Refresh Preview.
3. Pilih resolusi, FPS, durasi, dan audio opsional.
4. Klik Render MP4.
5. Tunggu progress selesai, lalu klik Download MP4.

## Batasan dan catatan
- Durasi maksimum default 60 detik. Ubah batas di `server.js` bila diperlukan.
- Render 4K/60 FPS membutuhkan CPU, RAM, dan waktu lebih besar.
- HTML dan JavaScript berjalan di Chromium headless. Akses resource eksternal memerlukan koneksi internet.
- Animasi CSS biasa akan berjalan selama proses capture. JavaScript yang mengandalkan waktu aktual juga berjalan, tetapi hasil dapat bergantung pada performa mesin.
- Audio opsional di-loop untuk memenuhi durasi video.
- Aplikasi ini ditujukan untuk penggunaan lokal. Jangan publikasikan server ke internet tanpa autentikasi, pembatasan resource, dan sandboxing tambahan karena HTML yang dirender dapat menjalankan JavaScript.
- File hasil disimpan dalam folder `outputs/`.

## Struktur
- `server.js` - API dan mesin rendering
- `public/index.html` - antarmuka aplikasi
- `outputs/` - video MP4 hasil ekspor (dibuat otomatis)
