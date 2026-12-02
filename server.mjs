import express from 'express';
import { spawn } from 'node:child_process';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 3000);
const PYTHON_BIN = process.env.PYTHON_BIN || (process.platform === 'win32' ? 'python' : 'python3');
const TTS_WORKER = resolve(__dirname, 'tts', 'worker.py');

// The browser textarea has no character cap. This is an adjustable HTTP payload
// safety limit; set REQUEST_LIMIT to a larger value on a server with sufficient RAM.
const allowedOrigins = new Set((process.env.ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean));
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && (allowedOrigins.has(origin) || origin === 'http://localhost:3000' || origin === 'http://127.0.0.1:3000')) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(express.json({ limit: process.env.REQUEST_LIMIT || '100mb' }));
app.use(express.static(join(__dirname, 'public')));

const VOICES = {
  'id-ID': {
    male: 'id-ID-ArdiNeural',
    female: 'id-ID-GadisNeural'
  },
  'en-US': {
    male: 'en-US-GuyNeural',
    female: 'en-US-JennyNeural'
  }
};

// Edge TTS exposes rate and pitch controls. These presets approximate delivery
// styles; they are not native emotional acting controls.
const EMOTIONS = {
  neutral:   { rate: '+0%',  pitch: '+0Hz' },
  cheerful:  { rate: '+9%',  pitch: '+2Hz' },
  sad:       { rate: '-12%', pitch: '-2Hz' },
  poetic:    { rate: '-7%',  pitch: '+0Hz' },
  calm:      { rate: '-8%',  pitch: '-1Hz' },
  assertive: { rate: '+3%',  pitch: '+1Hz' },
  formal:    { rate: '-2%',  pitch: '+0Hz' }
};

function runPython(payload) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(PYTHON_BIN, [TTS_WORKER], { stdio: ['pipe', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('error', error => rejectPromise(error));
    child.on('close', code => {
      if (code === 0) resolvePromise();
      else rejectPromise(new Error(stderr.trim() || `TTS worker berhenti dengan kode ${code}`));
    });
    child.stdin.on('error', error => rejectPromise(error));
    child.stdin.end(JSON.stringify(payload));
  });
}

app.post('/api/tts', async (req, res) => {
  const { text, language = 'id-ID', gender = 'female', emotion = 'neutral' } = req.body ?? {};

  if (typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: 'Narasi belum diisi.' });
  }
  if (!VOICES[language]) {
    return res.status(400).json({ error: 'Bahasa yang dipilih belum didukung.' });
  }
  if (!['male', 'female'].includes(gender)) {
    return res.status(400).json({ error: 'Karakter suara tidak valid.' });
  }
  if (!EMOTIONS[emotion]) {
    return res.status(400).json({ error: 'Preset emosi tidak valid.' });
  }

  const voice = VOICES[language][gender];
  const preset = EMOTIONS[emotion];
  let jobDir;

  try {
    jobDir = await mkdtemp(join(tmpdir(), 'voice-studio-'));
    const mp3Path = join(jobDir, 'generated.mp3');
    const wavPath = join(jobDir, 'generated.wav');

    await runPython({
      text: text.trim(),
      voice,
      rate: preset.rate,
      pitch: preset.pitch,
      output: mp3Path
    });

    // Convert to standard PCM WAV so the downloaded file is genuinely WAV,
    // rather than an MP3 file that has only been renamed.
    await execFileAsync('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-i', mp3Path,
      '-vn', '-ac', '1', '-ar', '24000',
      '-c:a', 'pcm_s16le',
      wavPath
    ], { maxBuffer: 10 * 1024 * 1024 });

    const safeName = `narasi-${new Date().toISOString().replaceAll(':', '-')}.wav`;
    res.setHeader('Content-Type', 'audio/wav');
    res.download(wavPath, safeName, async error => {
      await rm(jobDir, { recursive: true, force: true }).catch(() => {});
      if (error && !res.headersSent) {
        res.status(500).json({ error: 'Gagal mengirim file WAV.' });
      }
    });
  } catch (error) {
    if (jobDir) await rm(jobDir, { recursive: true, force: true }).catch(() => {});
    console.error('[TTS ERROR]', error);
    const message = error?.message?.includes('ENOENT')
      ? 'Python atau FFmpeg belum terpasang / belum masuk PATH.'
      : 'Audio gagal dibuat. Periksa koneksi internet dan konfigurasi Edge TTS.';
    if (!res.headersSent) res.status(500).json({ error: message });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'Indonesian Voice Studio' });
});

app.listen(PORT, () => {
  console.log(`Indonesian Voice Studio berjalan di http://localhost:${PORT}`);
});
