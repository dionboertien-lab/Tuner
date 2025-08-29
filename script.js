let ctx;
let stream;
let analyser;
let dataArray;
let isListening = false;

const btn = document.getElementById('toggle');
const statusEl = document.getElementById('status');
const noteEl = document.getElementById('note');
const needleEl = document.getElementById('needle');
const meterEl = document.getElementById('meter');

btn.addEventListener('click', async () => {
  if (isListening) {
    stopListening();
  } else {
    startListening();
  }
});

async function startListening() {
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') await ctx.resume();

    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    analyser = ctx.createAnalyser();
    const source = ctx.createMediaStreamSource(stream);
    source.connect(analyser);

    analyser.fftSize = 2048;
    dataArray = new Float32Array(analyser.fftSize);

    isListening = true;
    statusEl.textContent = 'Luistert...';
    btn.textContent = 'Stoppen';

    detectPitch();
  } catch (err) {
    console.error('Microfoonfout:', err);
    statusEl.textContent = 'Toegang geweigerd of fout';
  }
}

function stopListening() {
  if (stream) {
    stream.getTracks().forEach(track => track.stop());
  }
  isListening = false;
  statusEl.textContent = 'Niet actief';
  btn.textContent = 'Luisteren';
  meterEl.style.background = '#ddd';
}

function detectPitch() {
  if (!isListening) return;

  analyser.getFloatTimeDomainData(dataArray);
  const pitch = autoCorrelate(dataArray, ctx.sampleRate);

  if (pitch !== -1) {
    const note = frequencyToNote(pitch);
    const noteName = noteStrings[note % 12];
    const cents = getCentsOff(pitch, note);
    noteEl.textContent = `${noteName} (${Math.round(pitch)} Hz, ${cents >= 0 ? '+' : ''}${cents} cent)`;

    // Update naald
    const maxCents = 50;
    const clamped = Math.max(-maxCents, Math.min(maxCents, cents));
    const angle = (clamped / maxCents) * 45; 
    needleEl.style.transform = `rotate(${angle}deg)`;

    // Kleurfeedback
    const absCents = Math.abs(cents);
    if (absCents <= 5) {
      meterEl.style.background = '#8BC34A'; // groen
    } else if (absCents <= 15) {
      meterEl.style.background = '#FFC107'; // oranje
    } else {
      meterEl.style.background = '#F44336'; // rood
    }
  } else {
    noteEl.textContent = '-';
    needleEl.style.transform = 'rotate(0deg)';
    meterEl.style.background = '#ddd';
  }

  requestAnimationFrame(detectPitch);
}

// Eenvoudige autocorrelatie
function autoCorrelate(buf, sampleRate) {
  let SIZE = buf.length;
  let rms = 0;

  for (let i = 0; i < SIZE; i++) {
    let val = buf[i];
    rms += val * val;
  }
  rms = Math.sqrt(rms / SIZE);
  if (rms < 0.01) return -1;

  let r1 = 0, r2 = SIZE - 1, thres = 0.2;
  for (let i = 0; i < SIZE / 2; i++) {
    if (Math.abs(buf[i]) < thres) { r1 = i; break; }
  }
  for (let i = 1; i < SIZE / 2; i++) {
    if (Math.abs(buf[SIZE - i]) < thres) { r2 = SIZE - i; break; }
  }

  buf = buf.slice(r1, r2);
  SIZE = buf.length;

  let c = new Array(SIZE).fill(0);
  for (let i = 0; i < SIZE; i++) {
    for (let j = 0; j < SIZE - i; j++) {
      c[i] = c[i] + buf[j] * buf[j + i];
    }
  }

  let d = 0; while (c[d] > c[d + 1]) d++;
  let maxval = -1, maxpos = -1;
  for (let i = d; i < SIZE; i++) {
    if (c[i] > maxval) { maxval = c[i]; maxpos = i; }
  }
  let T0 = maxpos;

  return sampleRate / T0;
}

// Nootnamen
const noteStrings = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

function frequencyToNote(freq) {
  return Math.round(12 * (Math.log(freq / 440) / Math.log(2)) + 69);
}

function getCentsOff(freq, note) {
  return Math.floor(1200 * Math.log(freq / noteToFrequency(note)) / Math.log(2));
}

function noteToFrequency(note) {
  return 440 * Math.pow(2, (note - 69) / 12);
}