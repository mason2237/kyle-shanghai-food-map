// Tiny, locally synthesized foley. No audio context or network request on page load.
const soundKey = "kyle-shanghai-food-map:sound:v1";
const AudioEngine = window.AudioContext || window.webkitAudioContext;
const soundButton = document.getElementById("sound-toggle");
let soundEnabled = false;
let instrument;
let lastCueTime = -Infinity;
let idleTimer;

function createInstrument() {
  const context = new AudioEngine();
  const output = context.createGain();
  output.gain.value = .48;
  output.connect(context.destination);

  const paper = context.createBuffer(1, Math.ceil(context.sampleRate * .24), context.sampleRate);
  const samples = paper.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  function strike(source, start, peak, duration, attack, filter) {
    const level = context.createGain();
    const end = start + duration;
    level.gain.setValueAtTime(0, start);
    level.gain.linearRampToValueAtTime(peak, start + attack);
    level.gain.exponentialRampToValueAtTime(.0001, end);
    if (filter) source.connect(filter).connect(level);
    else source.connect(level);
    level.connect(output);
    source.start(start);
    source.stop(end + .006);
  }

  function note(start, hz, volume, duration, tail = hz) {
    const tone = context.createOscillator();
    tone.frequency.setValueAtTime(hz, start);
    tone.frequency.exponentialRampToValueAtTime(tail, start + duration);
    strike(tone, start, volume, duration, .004);
  }

  function rustle(start, low, high, duration, volume) {
    const source = context.createBufferSource();
    source.buffer = paper;
    const band = context.createBiquadFilter();
    band.type = "bandpass";
    band.Q.value = .75;
    band.frequency.setValueAtTime(low, start);
    band.frequency.exponentialRampToValueAtTime(high, start + duration * .78);
    strike(source, start, volume, duration, duration * .28, band);
  }

  function chime(start, hz, volume) {
    note(start, hz, volume, .38);
    note(start, hz * 2.03, volume * .24, .16);
    note(start, hz * 3.54, volume * .11, .09);
  }

  function play(cue) {
    const at = context.currentTime + .006;
    switch (cue) {
      case "on":
        chime(at, 659.25, .19);
        chime(at + .095, 987.77, .16);
        break;
      case "ticket":
        rustle(at, 1800, 3900, .125, .15);
        note(at + .055, 720, .14, .10, 380);
        break;
      case "turn":
        rustle(at, 1050, 4800, .19, .20);
        rustle(at + .087, 3200, 800, .15, .15);
        break;
      case "stamp":
        note(at, 270, .35, .13, 76);
        rustle(at, 2200, 520, .075, .26);
        chime(at + .085, 987.77, .14);
        break;
      case "rail":
        chime(at, 587.33, .16);
        chime(at + .095, 739.99, .14);
        break;
      case "pin":
        note(at, 620, .20, .15, 255);
        note(at + .07, 880, .09, .13);
        break;
      case "reset":
        note(at, 740, .13, .15);
        note(at + .06, 493.88, .14, .16);
        break;
      case "tick":
        note(at, 490, .14, .08, 265);
        break;
    }
  }
  return { context, output, play };
}

function stopAudio() {
  clearTimeout(idleTimer);
  if (!instrument) return;
  const { context, output } = instrument;
  instrument = null;
  output.gain.setTargetAtTime(0, context.currentTime, .004);
  setTimeout(() => context.close().catch(() => {}), 30);
}

function setSound(enabled, persist = false) {
  soundEnabled = Boolean(enabled && AudioEngine);
  if (!soundEnabled) stopAudio();
  soundButton.disabled = !AudioEngine;
  soundButton.setAttribute("aria-pressed", String(soundEnabled));
  soundButton.querySelector(".sound-state").textContent = !AudioEngine ? "不可用" : soundEnabled ? "开" : "关";
  soundButton.title = !AudioEngine ? "浏览器不支持音效" : soundEnabled ? "关闭音效" : "开启音效";
  if (persist) {
    try { localStorage.setItem(soundKey, soundEnabled ? "on" : "off"); }
    catch { /* The preference still applies for this visit. */ }
  }
}

export function playCue(cue) {
  if (!soundEnabled || document.hidden) return;
  const now = performance.now();
  if (cue !== "on" && now - lastCueTime < 55) return;
  lastCueTime = now;
  try {
    instrument ??= createInstrument();
    const current = instrument;
    const play = () => {
      if (instrument !== current || !soundEnabled || document.hidden || now !== lastCueTime) return;
      current.play(cue);
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => current.context.suspend().catch(() => {}), 4000);
    };
    if (current.context.state === "running") play();
    else current.context.resume().then(play).catch(() => {
      if (instrument === current) setSound(false, true);
    });
  } catch {
    // Audio is optional, including on browsers that block Web Audio in private mode.
    setSound(false, true);
  }
}

try { setSound(localStorage.getItem(soundKey) === "on"); }
catch { setSound(false); }

soundButton.addEventListener("click", () => {
  setSound(!soundEnabled, true);
  if (soundEnabled) playCue("on");
});
window.addEventListener("storage", (event) => {
  if (event.key === soundKey || event.key === null) setSound(event.newValue === "on");
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopAudio();
});
