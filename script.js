const startBtn = document.getElementById("startBtn");
const noteDisplay = document.getElementById("noteDisplay");
const frequencyDisplay = document.getElementById("frequencyDisplay");
const tuningIndicator = document.getElementById("tuningIndicator");

let audioContext;
let analyser;
let bufferLength;
let dataArray;

const noteStrings = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

function autoCorrelate(buf, sampleRate) {
    let SIZE = buf.length;
    let rms = 0;
    for (let i = 0; i < SIZE; i++) {
        let val = buf[i] / 128 - 1;
        rms += val * val;
    }
    rms = Math.sqrt(rms / SIZE);
    if (rms < 0.01) return -1;

    let r1 = 0, r2 = SIZE - 1, thres = 0.2;
    for (let i = 0; i < SIZE / 2; i++) {
        if (Math.abs(buf[i] - 128) > thres) { r1 = i; break; }
    }
    for (let i = 1; i < SIZE / 2; i++) {
        if (Math.abs(buf[SIZE - i] - 128) > thres) { r2 = SIZE - i; break; }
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

function noteFromPitch(frequency) {
    let noteNum = 12 * (Math.log(frequency / 440) / Math.log(2));
    return Math.round(noteNum) + 69;
}

function updateTuner() {
    requestAnimationFrame(updateTuner);
    analyser.getByteTimeDomainData(dataArray);
    let pitch = autoCorrelate(dataArray, audioContext.sampleRate);
    if (pitch !== -1) {
        frequencyDisplay.textContent = pitch.toFixed(1) + " Hz";
        let note = noteFromPitch(pitch);
        let noteName = noteStrings[note % 12];
        noteDisplay.textContent = noteName;

        let targetFreq = 440 * Math.pow(2, (note - 69) / 12);
        let diff = pitch - targetFreq;
        let percent = Math.min(Math.abs(diff) / targetFreq * 100, 100);
        tuningIndicator.style.width = (100 - percent) + "%";
        tuningIndicator.style.background = Math.abs(diff) < 1 ? "limegreen" : "red";
    }
}

startBtn.addEventListener("click", async () => {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const source = audioContext.createMediaStreamSource(stream);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 2048;
    bufferLength = analyser.fftSize;
    dataArray = new Uint8Array(bufferLength);
    source.connect(analyser);
    updateTuner();
});