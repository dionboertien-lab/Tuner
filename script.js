document.addEventListener('DOMContentLoaded', () => {
  let audioContext;
  let analyser;
  let dataArray;
  let needle;
  let noteDisplay;
  let meter;

  let lastNote = '';
  let lastNoteTime = 0;
  const holdTime = 500; // ms dat de noot blijft staan
  let smoothAngle = 0;
  const smoothing = 0.2; // 0 = geen smoothing, 1 = extreem traag

  // Elementen ophalen
  needle = document.querySelector('.needle');
  noteDisplay = document.getElementById('note');
  meter = document.querySelector('.meter');

  const startBtn = document.getElementById('startBtn');
  if (!startBtn) {
    console.error('Startknop niet gevonden!');
    return;
  }

  startBtn.addEventListener('click', startTuner);

  function startTuner() {
    console.log('Luisterknop geklikt');

    // AudioContext aanmaken of hervatten
    if (!audioContext) {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioContext.state === 'suspended') {
      audioContext.resume();
    }

    navigator.mediaDevices.getUserMedia({ audio: true })
      .then(stream => {
        analyser = audioContext.createAnalyser();
        const source = audioContext.createMediaStreamSource(stream);
        source.connect(analyser);
        analyser.fftSize = 2048;
        dataArray = new Float32Array(analyser.fftSize);
        update();
      })
      .catch(err => {
        console.error('Microfoon toegang geweigerd of fout:', err);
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

  // Hulpfuncties (moet je zelf invullen of hergebruiken uit je vorige code)
  function detectPitch(buffer, sampleRate) {
    // pitch detection algoritme (autocorrelatie of YIN)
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
});