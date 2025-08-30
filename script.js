(() => {
  // DOM
  const btn = document.getElementById('toggleBtn');
  const noteEl = document.getElementById('note');
  const octaveEl = document.getElementById('octave');
  const freqEl = document.getElementById('freq');
  const centsEl = document.getElementById('cents');
  const meterEl = document.getElementById('meter');
  const needleEl = document.getElementById('needle');
  const statusEl = document.getElementById('status');

  // Audio state
  let ctx = null, analyser = null, source = null, stream = null, rafId = null;
  let timeBuf = null;
  let running = false;

  // UI smoothing and hold
  let smoothAngle = 0;          // degrees
  const angleSmoothing = 0.08;  // EMA factor for needle
  const centerReturn = 0.10;    // when no signal, ease to center
  const holdTime = 900;         // ms keep last note text visible
  let lastNoteAt = 0;
  // Smoothing voor frequentie en cents
  let smoothFreq = 0;
  let smoothCents = 0;
  const freqSmoothing = 0.2;
  const centsSmoothing = 0.2;
  const freqThreshold = 0.5;   // Hz
  const centsThreshold = 1.0;  // ¢
  // Detection thresholds and limits
  const MIN_HZ = 60;
  const MAX_HZ = 1000;
  const MIN_RMS = 0.008;        // below this: treat as no signal
  const MIN_CORR = 0.9;        // normalized autocorr threshold

  const NOTE_NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];

  btn.addEventListener('click', () => running ? stop() : start());

  async function start() {
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') await ctx.resume();

      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
      });
      source = ctx.createMediaStreamSource(stream);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.minDecibels = -90;
      analyser.maxDecibels = -10;
      analyser.smoothingTimeConstant = 0.0;

      source.connect(analyser);
      timeBuf = new Float32Array(analyser.fftSize);

      running = true;
      btn.textContent = 'Stoppen';
      btn.classList.add('stop');
      statusEl.textContent = 'Luisteren…';

      loop();
    } catch (err) {
      statusEl.textContent = 'Microfoon niet beschikbaar: ' + err.message;
      stop(true);
    }
  }

  function stop(error = false) {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;

    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    if (ctx && ctx.state !== 'closed') { /* keep ctx for resume */ }
    source = analyser = null;

    btn.textContent = 'Luisteren';
    btn.classList.remove('stop');
    statusEl.textContent = error ? 'Gestopt met fout.' : 'Gestopt.';

    // Reset visuals
    meterEl.classList.remove('good', 'warn', 'bad');
    centsEl.textContent = '—';
    freqEl.textContent = '0.0 Hz';
    // ease needle to center
    smoothAngle = 0;
    needleEl.style.transform = 'rotate(0deg)';
  }

  function loop() {
    rafId = requestAnimationFrame(loop);
    if (!analyser) return;

    analyser.getFloatTimeDomainData(timeBuf);

    const det = detectPitch(timeBuf, ctx.sampleRate, MIN_HZ, MAX_HZ);
    if (det) {
      const { freq, corr } = det;

      // Compute nearest note and cents
      const midi = Math.round(69 + 12 * Math.log2(freq / 440));
      const name = NOTE_NAMES[(midi % 12 + 12) % 12];
      const octave = Math.floor(midi / 12) - 1;
      const targetFreq = 440 * Math.pow(2, (midi - 69) / 12);
      const cents = 1200 * Math.log2(freq / targetFreq);

      // Readouts
      noteEl.textContent = name;
      octaveEl.textContent = octave;
      // Smoothing + threshold voor frequentie
    if (Math.abs(freq - smoothFreq) > freqThreshold) {
      smoothFreq += (freq - smoothFreq) * freqSmoothing;
    }
    
    // Smoothing + threshold voor cents
    if (Math.abs(cents - smoothCents) > centsThreshold) {
      smoothCents += (cents - smoothCents) * centsSmoothing;
    }
    
    // Geüpdatete readouts
    freqEl.textContent = `${smoothFreq.toFixed(1)} Hz`;
    centsEl.textContent = `${smoothCents >= 0 ? '+' : ''}${smoothCents.toFixed(1)}¢`;
      lastNoteAt = performance.now();

      // Meter classes
      meterEl.classList.remove('good', 'warn', 'bad');
      const abs = Math.abs(cents);
      if (abs <= 5) meterEl.classList.add('good');
      else if (abs <= 15) meterEl.classList.add('warn');
      else meterEl.classList.add('bad');

      // Needle smoothing
      const limited = Math.max(-50, Math.min(50, cents));
      const targetAngle = (limited / 50) * 45;
      smoothAngle += (targetAngle - smoothAngle) * angleSmoothing;
      needleEl.style.transform = `rotate(${smoothAngle.toFixed(2)}deg)`;

      statusEl.textContent = corr >= 0.94 ? 'Stabiel signaal' :
                             corr >= 0.90 ? 'Redelijk stabiel' :
                                            'Zoek stabielere toon…';
    } else {
      // No reliable pitch → keep last note briefly, then fade
      if (performance.now() - lastNoteAt > holdTime) {
        noteEl.textContent = '—';
        octaveEl.textContent = '';
        centsEl.textContent = '—';
        freqEl.textContent = '0.0 Hz';
        meterEl.classList.remove('good', 'warn', 'bad');
      }
      // Return needle gently toward center
      smoothAngle += (0 - smoothAngle) * centerReturn;
      needleEl.style.transform = `rotate(${smoothAngle.toFixed(2)}deg)`;
      statusEl.textContent = 'Geen stabiel signaal…';
    }
  }

  // Normalized autocorrelation with parabolic interpolation
  function detectPitch(timeData, sampleRate, minHz, maxHz) {
    // RMS check
    let rms = 0, mean = 0;
    for (let i = 0; i < timeData.length; i++) mean += timeData[i];
    mean /= timeData.length;
    for (let i = 0; i < timeData.length; i++) {
      const v = timeData[i] - mean;
      rms += v * v;
    }
    rms = Math.sqrt(rms / timeData.length);
    if (rms < MIN_RMS) return null;

    const minLag = Math.floor(sampleRate / maxHz);
    const maxLag = Math.floor(sampleRate / minHz);

    let bestLag = -1, bestCorr = 0;

    // Scan lags
    for (let lag = minLag; lag <= maxLag; lag++) {
      let num = 0, den1 = 0, den2 = 0;
      for (let i = 0; i < timeData.length - lag; i++) {
        const x = timeData[i] - mean;
        const y = timeData[i + lag] - mean;
        num += x * y;
        den1 += x * x;
        den2 += y * y;
      }
      const corr = num / Math.sqrt((den1 * den2) + 1e-12);
      if (corr > bestCorr) { bestCorr = corr; bestLag = lag; }
    }

    if (bestLag < 0 || bestCorr < MIN_CORR) return null;

    // Parabolic interpolation around bestLag
    const c0 = correlationAt(timeData, bestLag - 1, mean);
    const c1 = correlationAt(timeData, bestLag, mean);
    const c2 = correlationAt(timeData, bestLag + 1, mean);
    const denom = (2 * c1 - c2 - c0);
    const shift = denom !== 0 ? (c2 - c0) / (2 * denom) : 0;
    const refinedLag = bestLag + (isFinite(shift) ? shift : 0);

    const freq = sampleRate / refinedLag;
    return { freq, corr: bestCorr };
  }

  function correlationAt(timeData, lag, mean) {
    if (lag < 1 || lag >= timeData.length) return -1;
    let num = 0, den1 = 0, den2 = 0;
    for (let i = 0; i < timeData.length - lag; i++) {
      const x = timeData[i] - mean, y = timeData[i + lag] - mean;
      num += x * y; den1 += x * x; den2 += y * y;
    }
    return num / Math.sqrt((den1 * den2) + 1e-12);
  }
  if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js')
    .then(reg => console.log('✅ Service Worker geregistreerd:', reg))
    .catch(err => console.error('❌ Service Worker fout:', err));
}
})();