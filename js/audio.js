// Card audio: the same files as „Lernen“ (hosted with the old lernplan repo), same order:
// Ji Yeong (ElevenLabs) → girlfriend's voice (Voicebox) → Yuna. Never browser speech synthesis (it stops Spotify on iOS).
import { planKey } from './cards.js';

const BASES = [
  ['https://lachomx.github.io/lernplan/audio-el/', '.mp3'],
  ['https://lachomx.github.io/lernplan/audio-fr/', '.mp3'],
  ['https://lachomx.github.io/lernplan/audio/', '.m4a'],
];
const indexes = BASES.map(() => new Set());
BASES.forEach(([base], i) =>
  fetch(base + 'index.json')
    .then((r) => (r.ok ? r.json() : []))
    .then((keys) => (indexes[i] = new Set(keys)))
    .catch(() => {}),
);

/** 64-bit FNV-1a over the plan key, like audioKey() in „Lernen“ and tools/audio.mjs */
function audioKey(text) {
  let a = 0x811c9dc5, b = 0x050c5d1f;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x01000193) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

export function audioUrl(card) {
  const keys = [card.front, card.back].map((side) => audioKey(planKey(side)));
  for (let i = 0; i < BASES.length; i++) {
    const k = keys.find((key) => indexes[i].has(key));
    if (k) return BASES[i][0] + k + BASES[i][1];
  }
  return null;
}

let player = null;
export function play(url) {
  stop();
  if (!url) return false;
  player = new Audio(url);
  player.play().catch(() => {});
  return true;
}
export function stop() {
  if (player) {
    player.pause();
    player = null;
  }
}

// ---------- Content audio of the training app (tools/seoul_audio.py, voice „Ji Yeong langsam c“) ----------
let contentIndex = new Set();
fetch('content/audio/index.json')
  .then((r) => (r.ok ? r.json() : []))
  .then((keys) => (contentIndex = new Set(keys)))
  .catch(() => {});

/** URL of a content sentence or word, or null if it has not been voiced yet. */
export function textUrl(text) {
  const k = audioKey(planKey(text));
  return contentIndex.has(k) ? `content/audio/${k}.mp3` : null;
}

/** Play several clips one after another; onLine(i) is called when clip i starts. Returns a stop function. */
export function playSequence(urls, onLine = () => {}, gapMs = 600) {
  let i = -1;
  let stopped = false;
  const next = () => {
    if (stopped) return;
    i += 1;
    while (i < urls.length && !urls[i]) i += 1;
    if (i >= urls.length) return onLine(-1);
    onLine(i);
    stop();
    player = new Audio(urls[i]);
    player.onended = () => setTimeout(next, gapMs);
    player.play().catch(() => setTimeout(next, gapMs));
  };
  next();
  return () => {
    stopped = true;
    stop();
  };
}
