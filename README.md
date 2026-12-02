# Indonesian Voice Studio

Starter web app untuk mengubah narasi menjadi suara dengan pilihan Bahasa Indonesia/English (US), suara pria/wanita, preset gaya bicara, preview audio, dan unduhan WAV PCM 16-bit.

## Fitur

- Kolom narasi tanpa atribut `maxlength`.
- Penghitung karakter otomatis.
- Pilihan bahasa, gender suara, dan gaya bicara.
- Preview audio di browser.
- Download hasil sebagai WAV PCM signed 16-bit, mono, 24 kHz.
- Teks panjang diproses oleh `edge-tts`, yang membagi teks menjadi bagian internal sesuai batas layanan.

## Kebutuhan

- Node.js 20 atau lebih baru.
- Python 3.10 atau lebih baru.
- FFmpeg tersedia di PATH.
- Koneksi internet untuk layanan Edge TTS.

## Instalasi Linux / macOS

```bash
npm install
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip edge-tts
```

Pasang FFmpeg jika belum tersedia. Contoh Ubuntu/Debian:

```bash
sudo apt update
sudo apt install ffmpeg
```

Jalankan server:

```bash
npm start
```

Buka `http://localhost:3000`.

## Instalasi Windows

```powershell
npm install
py -3 -m venv .venv
.venv\\Scripts\\activate
python -m pip install --upgrade pip edge-tts
```

Pasang FFmpeg dan pastikan `ffmpeg.exe` tersedia di PATH, lalu:

```powershell
$env:PYTHON_BIN = ".venv\\Scripts\\python.exe"
npm start
```

Buka `http://localhost:3000`.

## Konfigurasi

- `PORT`: port HTTP (default `3000`).
- `PYTHON_BIN`: executable Python (default `.venv/bin/python` pada Linux/macOS).
- `REQUEST_LIMIT`: batas ukuran payload JSON Express (default `100mb`).

Kolom UI memang tidak memiliki batas karakter. Namun tidak ada layanan atau server yang secara realistis benar-benar tanpa batas: ukuran request, memori browser, durasi proses, koneksi, dan kebijakan layanan TTS tetap menjadi batas operasional. `edge-tts` membagi teks menjadi potongan internal, tetapi narasi sangat panjang bisa memerlukan waktu lebih lama.

## Catatan emosi

Edge TTS pada starter ini menyediakan pengaturan tempo (`rate`) dan pitch (`pitch`), bukan kontrol ekspresi emosi penuh. Preset Ceria, Sedih, Puitis, Tenang, Tegas, dan Formal merupakan pendekatan prosodi sederhana. Untuk akting emosional yang lebih kuat, ganti worker dengan provider TTS yang secara eksplisit mendukung style/emotion tags.

## Endpoint

`POST /api/tts`

```json
{
  "text": "Halo, ini contoh narasi.",
  "language": "id-ID",
  "gender": "female",
  "emotion": "poetic"
}
```

Respons berupa file `audio/wav` yang dapat langsung dipreview dan diunduh browser.

## Catatan deployment

Starter ini dirancang untuk server Node.js yang berjalan terus-menerus dan memiliki akses ke Python serta FFmpeg. Jangan deploy endpoint generasi audio panjang sebagai fungsi serverless dengan batas waktu eksekusi pendek tanpa memindahkan proses ke job queue/worker terpisah.
