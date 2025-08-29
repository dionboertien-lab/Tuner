const startBtn = document.getElementById('startBtn');
const noteElem = document.getElementById('note');
const centsElem = document.getElementById('cents');
const meter = document.querySelector('.meter');
const needle = document.querySelector('.needle');

let audioContext, analyser, buffer, source;
let smoothing = 0.2; // voor rustige naaldbeweging
let lastAngle = 0;

const noteStrings = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

startBtn.addEventListener('click', async () => {
  audioContext = new (window.AudioContext || window.webkitAudioContext)();
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  source = audioContext.createMediaStreamSource(stream);
  analyser = audioContext.createAnalyser();
  analyser.fftSize = 2048;
  buffer = new Float32Array(analyser.fftSize);
  source.connect(analyser);
  updatePitch();
});

function updatePitch() {
  analyser.getFloatTimeDomainData(buffer);
  const pitch = autoCorrelate(buffer, audioContext.sampleRate);
  if (pitch !== -1) {
    const note = Math.round(12 * (Math.log(pitch / 440) / Math.log(2)) + 69);
    const noteName = noteStrings[note % 12];
    const cents = Math.floor(1200 * Math.log(pitch / freqFromNoteNumber(note)) / Math.log(2));

    noteElem.textContent = noteName;
    centsElem.textContent = cents;

    let angle = (cents / 50) * 45;
    angle = lastAngle + (angle - lastAngle) * smoothing;
    lastAngle = angle;
    needle.style.transform = `rotate(${angle}deg)`;

    meter.classList.remove('good', 'warn', 'bad');
    if (Math.abs(cents) < 5) meter.classList.add('good');
    else if (Math.abs(cents) < 15) meter.classList.add('warn');
    else meter.classList.add('bad');
  }
  requestAnimationFrame(updatePitch);
}

function freqFromNoteNumber(note) {
  return 440 * Math.pow(2, (note - 69) / 12);
}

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
