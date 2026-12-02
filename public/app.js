const languageInput = document.getElementById('language');
const genderInput = document.getElementById('gender');
const emotionInput = document.getElementById('emotion');
const narrationInput = document.getElementById('narration');
const charCount = document.getElementById('charCount');
const generateBtn = document.getElementById('generateBtn');
const buttonText = document.getElementById('buttonText');
const statusText = document.getElementById('status');
const outputPanel = document.getElementById('outputPanel');
const audioPlayer = document.getElementById('audioPlayer');
const downloadBtn = document.getElementById('downloadBtn');

let currentAudioUrl = null;

narrationInput.addEventListener('input', () => {
  const count = narrationInput.value.length;
  charCount.textContent = `${count.toLocaleString('id-ID')} karakter`;
});

function setBusy(isBusy) {
  generateBtn.disabled = isBusy;
  buttonText.textContent = isBusy ? 'Sedang membuat audio…' : 'Generate Audio';
}

function showStatus(message, type = 'normal') {
  statusText.textContent = message;
  statusText.classList.toggle('error', type === 'error');
}

function getFileNameFromHeader(header) {
  const match = header?.match(/filename="?([^";]+)"?/i);
  return match?.[1] || 'narasi.wav';
}

generateBtn.addEventListener('click', async () => {
  const text = narrationInput.value.trim();
  if (!text) {
    showStatus('Masukkan narasi terlebih dahulu.', 'error');
    narrationInput.focus();
    return;
  }

  setBusy(true);
  showStatus('Mengolah narasi dan membuat file WAV. Untuk teks panjang, proses dapat memerlukan waktu lebih lama.');
  outputPanel.hidden = true;

  try {
    const response = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        language: languageInput.value,
        gender: genderInput.value,
        emotion: emotionInput.value
      })
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.error || `Permintaan gagal (${response.status}).`);
    }

    const blob = await response.blob();
    if (!blob.size) throw new Error('Server mengirim file audio kosong.');

    if (currentAudioUrl) URL.revokeObjectURL(currentAudioUrl);
    currentAudioUrl = URL.createObjectURL(blob);
    audioPlayer.src = currentAudioUrl;
    downloadBtn.href = currentAudioUrl;
    downloadBtn.download = getFileNameFromHeader(response.headers.get('content-disposition'));
    outputPanel.hidden = false;
    showStatus('Audio berhasil dibuat. Anda dapat memutarnya atau mengunduh file WAV.');
    outputPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (error) {
    showStatus(error.message || 'Terjadi kesalahan saat membuat audio.', 'error');
  } finally {
    setBusy(false);
  }
});

window.addEventListener('beforeunload', () => {
  if (currentAudioUrl) URL.revokeObjectURL(currentAudioUrl);
});