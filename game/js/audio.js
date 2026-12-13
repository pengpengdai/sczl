let ctx;

function context() {
  const root = typeof globalThis !== "undefined" ? globalThis : window;
  const Ctor = root.AudioContext || root.webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

export function unlock() {
  context();
}

function tone(freq, dur, type, when, gain, slide) {
  const audio = context();
  if (!audio) return;
  const osc = audio.createOscillator();
  const amp = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, when);
  if (slide) osc.frequency.exponentialRampToValueAtTime(slide, when + dur);
  amp.gain.setValueAtTime(0.0001, when);
  amp.gain.exponentialRampToValueAtTime(gain, when + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  osc.connect(amp);
  amp.connect(audio.destination);
  osc.start(when);
  osc.stop(when + dur + 0.02);
}

function noise(dur, when, gain, freq = 1200) {
  const audio = context();
  if (!audio) return;
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * dur), audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const source = audio.createBufferSource();
  source.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  const amp = audio.createGain();
  amp.gain.value = gain;
  source.connect(filter);
  filter.connect(amp);
  amp.connect(audio.destination);
  source.start(when);
}

const SCALE = [523, 587, 659, 784, 880, 988, 1046];

export function play(name, arg = 0) {
  const audio = context();
  if (!audio) return;
  const now = audio.currentTime;
  if (name === "tap") tone(SCALE[Math.min(6, arg)] , 0.08, "triangle", now, 0.05);
  if (name === "deny") {
    tone(220, 0.09, "square", now, 0.02, 150);
    tone(160, 0.12, "sine", now + 0.06, 0.03);
  }
  if (name === "mix") {
    noise(0.22, now, 0.05, 900);
    tone(330, 0.16, "sine", now, 0.04, 660);
    tone(880, 0.12, "triangle", now + 0.14, 0.035);
  }
  if (name === "retrieve") tone(700, 0.08, "triangle", now, 0.03, 420);
  if (name === "whoosh") noise(0.25, now, 0.035, 2400);
  if (name === "match" || name === "clutch") {
    const lift = Math.min(4, Math.max(0, arg - 1)) * 0.06;
    const base = 1 + lift;
    noise(0.18, now, 0.07, 700);
    tone(523 * base, 0.08, "triangle", now, 0.05);
    tone(659 * base, 0.09, "triangle", now + 0.06, 0.05);
    tone(784 * base, 0.16, "triangle", now + 0.12, 0.055);
  }
  if (name === "clutch") {
    tone(1046, 0.25, "sine", now + 0.12, 0.04);
    tone(1318, 0.3, "sine", now + 0.2, 0.035);
  }
  if (name === "pop") {
    noise(0.12, now, 0.06, 900 + arg * 200);
    tone(660 + arg * 90, 0.08, "triangle", now, 0.04);
  }
  if (name === "hurt") {
    noise(0.35, now, 0.12, 300);
    tone(180, 0.35, "sawtooth", now, 0.04, 60);
  }
  if (name === "bounce") tone(300, 0.15, "sine", now, 0.04, 600);
  if (name === "freeze") {
    tone(1568, 0.3, "sine", now, 0.025);
    tone(2093, 0.3, "sine", now + 0.05, 0.02);
  }
  if (name === "lightning") {
    noise(0.22, now, 0.16, 1800);
    tone(880, 0.08, "sawtooth", now, 0.05, 220);
    tone(1320, 0.12, "triangle", now + 0.05, 0.04);
    tone(1760, 0.18, "sine", now + 0.1, 0.03);
  }
  if (name === "magnet") {
    tone(640, 0.1, "sine", now, 0.04, 880);
    tone(990, 0.12, "triangle", now + 0.08, 0.035);
  }
  if (name === "flip") {
    tone(520, 0.1, "triangle", now, 0.04, 780);
    tone(780, 0.12, "triangle", now + 0.08, 0.04, 520);
  }
  if (name === "event") {
    tone(784, 0.1, "square", now, 0.02);
    tone(1046, 0.16, "square", now + 0.1, 0.02);
  }
  if (name === "fail") {
    tone(392, 0.25, "triangle", now, 0.05, 330);
    tone(330, 0.3, "triangle", now + 0.22, 0.05, 262);
    tone(262, 0.5, "triangle", now + 0.48, 0.05, 196);
  }
  if (name === "win") {
    [523, 659, 784, 1046].forEach((freq, i) => tone(freq, 0.16, "triangle", now + i * 0.09, 0.05));
  }
  if (name === "stamp") {
    noise(0.12, now, 0.12, 400);
    tone(784 * (1 + arg * 0.12), 0.2, "triangle", now, 0.05);
  }
}
