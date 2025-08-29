let audioContext;
let analyser;
let dataArray;
let needle = document.querySelector('.needle');
let noteDisplay = document.getElementById('note');
let meter = document.querySelector('.meter');

let lastNote = '';
let lastNoteTime = 0;
const holdTime = 500; // ms dat de noot blijft staan
let smoothAngle = 0;
const smoothing = 0.2; // 0 = geen smoothing, 1 = extreem traag

function startTuner() {
  navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    analyser = audioContext.createAnalyser();
    const source = audioContext.createMediaStreamSource(stream);
    source.connect(analyser);
    analyser.fftSize = 2048;
    dataArray = new Float32Array(analyser.fftSize);
    update();
  });
}

function update() {
  requestAnimationFrame(update);
  analyser.getFloatTimeDomainData(dataArray);
  const pitch = detectPitch(dataArray, audioContext.sampleRate);
  if (pitch) {
    const note = frequencyToNoteName(pitch);
    const cents = centsOffFromPitch(pitch, note);

    // smoothing van de naald
    const targetAngle = centsToAngle(cents);
    smoothAngle += (targetAngle - smoothAngle) * smoothing;
    needle.style.transform = `rotate(${smoothAngle}deg)`;

    // kleurfeedback
    if (Math.abs(cents) < 5) {
      meter.className = 'meter good';
    } else if (Math.abs(cents) < 15) {
      meter.className = 'meter warn';
    } else {
      meter.className = 'meter bad';
    }

    // toon vasthouden
    if (note !== lastNote) {
      lastNote = note;
      lastNoteTime = performance.now();
      noteDisplay.textContent = note;
    } else {
      // als dezelfde toon, reset timer
      lastNoteTime = performance.now();
    }
  } else {
    // geen pitch gedetecteerd → check of hold time nog loopt
    if (performance.now() - lastNoteTime > holdTime) {
      noteDisplay.textContent = '';
      lastNote = '';
    }
  }
}

// hulpfuncties (voorbeeldimplementaties)
function detectPitch(buffer, sampleRate) {
  // hier komt je pitch detection algoritme (autocorrelatie of YIN)
}

function frequencyToNoteName(freq) {
  // freq → nootnaam (bijv. A4, C#3)
}

function centsOffFromPitch(freq, note) {
  // verschil in cents t.o.v. ideale frequentie van noot
}

function centsToAngle(cents) {
  // bijv. -50 cents = -45°, +50 cents = +45°
  return (cents / 50) * 45;
}

document.getElementById('startBtn').addEventListener('click', startTuner);