import express from 'express';

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: process.env.REQUEST_LIMIT || '1mb' }));
app.use(express.static(new URL('./public', import.meta.url).pathname));

const VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Aoede', 'Leda', 'Orus', 'Zephyr']);
const STYLES = {
  neutral: 'Speak naturally and clearly, with a neutral conversational delivery.',
  cheerful: 'Speak cheerfully and warmly, with lively energy.',
  sad: 'Speak sadly and gently, with restrained melancholy.',
  poetic: 'Speak poetically and expressively, with deliberate pacing and subtle dramatic emphasis.',
  calm: 'Speak calmly, softly, and reassuringly.',
  assertive: 'Speak firmly and confidently, with clear emphasis.',
  formal: 'Speak in a polished, formal, professional manner.'
};

function splitText(input, max = 2200) {
  const chunks = [];
  let remaining = input.trim();
  while (remaining.length > max) {
    let cut = Math.max(
      remaining.lastIndexOf('. ', max),
      remaining.lastIndexOf('! ', max),
      remaining.lastIndexOf('? ', max),
      remaining.lastIndexOf('\n', max),
      remaining.lastIndexOf(', ', max)
    );
    if (cut < Math.floor(max * 0.55)) cut = max;
    else cut += 1;
    chunks.push(remaining.slice(0, cut).trim());
    remaining = remaining.slice(cut).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

function makeWav(pcm, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * channels * bitsPerSample / 8;
  const blockAlign = channels * bitsPerSample / 8;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

async function synthesize(text, voice, style, apiKey) {
  const response = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `[${style}] ${text}` }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } }
        }
      })
    }
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = data?.error?.message || `Gemini API error (${response.status})`;
    throw new Error(detail);
  }
  const audioPart = data?.candidates?.[0]?.content?.parts?.find(part => part.inlineData?.data);
  if (!audioPart) throw new Error('Gemini tidak mengembalikan data audio.');
  return Buffer.from(audioPart.inlineData.data, 'base64');
}

app.post('/api/tts', async (req, res) => {
  const { text, language = 'id-ID', voice = 'Kore', emotion = 'neutral' } = req.body ?? {};
  if (typeof text !== 'string' || !text.trim()) return res.status(400).json({ error: 'Narasi belum diisi.' });
  if (!['id-ID', 'en-US'].includes(language)) return res.status(400).json({ error: 'Bahasa belum didukung.' });
  if (!VOICES.has(voice)) return res.status(400).json({ error: 'Pilihan suara tidak valid.' });
  if (!STYLES[emotion]) return res.status(400).json({ error: 'Gaya bicara tidak valid.' });
  if (!process.env.GEMINI_API_KEY) return res.status(500).json({ error: 'GEMINI_API_KEY belum diatur di Vercel.' });

  try {
    const chunks = splitText(text);
    const pcmParts = [];
    for (const chunk of chunks) {
      const languageInstruction = language === 'id-ID' ? 'Indonesian language.' : 'English language, United States accent.';
      pcmParts.push(await synthesize(chunk, voice, `${languageInstruction} ${STYLES[emotion]}`, process.env.GEMINI_API_KEY));
    }
    const wav = makeWav(Buffer.concat(pcmParts));
    if (wav.length > 4.3 * 1024 * 1024) {
      return res.status(413).json({ error: 'Hasil audio terlalu besar untuk batas respons Vercel. Bagi narasi menjadi beberapa bagian yang lebih pendek.' });
    }
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Content-Disposition', `attachment; filename="narasi-${Date.now()}.wav"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.send(wav);
  } catch (error) {
    console.error('[Gemini TTS]', error);
    const message = error.message?.includes('API key') || error.message?.includes('PERMISSION_DENIED')
      ? 'API key Gemini tidak valid atau tidak memiliki akses TTS.'
      : error.message || 'Gagal membuat audio dengan Gemini TTS.';
    return res.status(502).json({ error: message });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'Indonesian Voice Studio', engine: 'Gemini TTS' });
});

app.listen(PORT, () => console.log(`Indonesian Voice Studio berjalan di port ${PORT}`));
