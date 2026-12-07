// Meadow Kickoff — every sound synthesized live with WebAudio: the referee's whistle, the
// thump of a kick, the clang of the post, and a crowd that murmurs, oohs and roars. No
// audio files: the game ships silent bytes and sings for itself.

/** Build the sound engine. The context starts on the first user gesture. */
export function createAudio() {
  return {
    context: null,
    master: null,
    crowdGain: null,
    muted: false,
  };
}

/** Create the context and the looping crowd bed, once a gesture allows it. */
export function ensureAudio(audio) {
  if (audio.context) {
    if (audio.context.state === 'suspended') audio.context.resume();
    return;
  }
  const ContextClass = window.AudioContext || window.webkitAudioContext;
  if (!ContextClass) return;
  const context = new ContextClass();
  audio.context = context;
  audio.master = context.createGain();
  audio.master.gain.value = audio.muted ? 0 : 0.8;
  audio.master.connect(context.destination);

  // Crowd bed: looped filtered noise, its gain following the match's excitement.
  const length = context.sampleRate * 2;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 700;
  filter.Q.value = 0.55;
  audio.crowdGain = context.createGain();
  audio.crowdGain.gain.value = 0.035;
  source.connect(filter);
  filter.connect(audio.crowdGain);
  audio.crowdGain.connect(audio.master);
  source.start();
}

/** Set the crowd bed's loudness from the match excitement, 0..1. */
export function setCrowdLevel(audio, excitement) {
  if (!audio.context || !audio.crowdGain) return;
  const target = 0.025 + excitement * 0.11;
  audio.crowdGain.gain.setTargetAtTime(target, audio.context.currentTime, 0.25);
}

/** Mute or unmute everything. */
export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.master) audio.master.gain.value = muted ? 0 : 0.8;
}

/** A short noise burst through a filter: kicks, scuffs and swells are built from these. */
function noiseBurst(audio, { duration, frequency, q = 1, gain = 0.4, sweepTo = null }) {
  if (!audio.context) return;
  const context = audio.context;
  const length = Math.max(1, Math.floor(context.sampleRate * duration));
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(frequency, context.currentTime);
  if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, context.currentTime + duration);
  filter.Q.value = q;
  const gainNode = context.createGain();
  gainNode.gain.setValueAtTime(gain, context.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
  source.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(audio.master);
  source.start();
}

/** A pitched tone with a fast decay: thumps, pings and the whistle's body. */
function tone(audio, { frequency, endFrequency = null, duration, gain = 0.3, type = 'sine', delay = 0 }) {
  if (!audio.context) return;
  const context = audio.context;
  const start = context.currentTime + delay;
  const oscillator = context.createOscillator();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
  const gainNode = context.createGain();
  gainNode.gain.setValueAtTime(gain, start);
  gainNode.gain.exponentialRampToValueAtTime(0.001, start + duration);
  oscillator.connect(gainNode);
  gainNode.connect(audio.master);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

/** The referee's whistle: one, two or three peeps. */
export function playWhistle(audio, count = 1) {
  for (let i = 0; i < count; i++) {
    tone(audio, { frequency: 2350, duration: 0.16, gain: 0.12, type: 'square', delay: i * 0.22 });
    tone(audio, { frequency: 3150, duration: 0.16, gain: 0.05, type: 'square', delay: i * 0.22 });
  }
}

/** The thump of a pass leaving the boot. */
export function playPass(audio) {
  tone(audio, { frequency: 150, endFrequency: 70, duration: 0.09, gain: 0.22 });
  noiseBurst(audio, { duration: 0.05, frequency: 900, gain: 0.08 });
}

/** A shot: a heavier thump and the whoosh of the ball. */
export function playShot(audio, power = 0.5) {
  tone(audio, { frequency: 130, endFrequency: 45, duration: 0.16, gain: 0.3 + power * 0.25 });
  noiseBurst(audio, { duration: 0.28, frequency: 500, sweepTo: 1800, gain: 0.1 + power * 0.12 });
}

/** The clang of post or bar. */
export function playWoodwork(audio) {
  tone(audio, { frequency: 1740, duration: 0.5, gain: 0.14, type: 'triangle' });
  tone(audio, { frequency: 2610, duration: 0.32, gain: 0.07, type: 'triangle' });
}

/** A tackle's scuff and a block's thud. */
export function playTackle(audio) {
  noiseBurst(audio, { duration: 0.14, frequency: 420, gain: 0.2 });
  tone(audio, { frequency: 110, endFrequency: 60, duration: 0.1, gain: 0.16 });
}

/** The crowd's ooh for a save or a near miss. */
export function playOoh(audio) {
  noiseBurst(audio, { duration: 0.7, frequency: 650, sweepTo: 950, q: 1.6, gain: 0.3 });
}

/** The roar for a goal, with a whistle over it. */
export function playGoal(audio) {
  noiseBurst(audio, { duration: 1.9, frequency: 800, sweepTo: 1200, q: 0.8, gain: 0.5 });
  noiseBurst(audio, { duration: 1.2, frequency: 1400, q: 1.2, gain: 0.22 });
  playWhistle(audio, 1);
}

/** A soft click for menu buttons. */
export function playClick(audio) {
  tone(audio, { frequency: 660, duration: 0.06, gain: 0.1, type: 'triangle' });
}

/** Sound one match event by its type. */
export function playEvent(audio, event) {
  switch (event.type) {
    case 'whistle': playWhistle(audio, event.count ?? 1); break;
    case 'pass': case 'through': case 'cross': playPass(audio); break;
    case 'shot': playShot(audio, event.power ?? 0.5); break;
    case 'post': case 'bar': playWoodwork(audio); playOoh(audio); break;
    case 'tackle': case 'block': playTackle(audio); break;
    case 'save': case 'catch': playOoh(audio); break;
    case 'goal': playGoal(audio); break;
    case 'foul': playWhistle(audio, 1); break;
    default: break;
  }
}
