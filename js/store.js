// Local state of 서울행 in IndexedDB: a read copy of the cards from „Lernen“ plus this app's own progress.
// Keys never collide with „Lernen“ (same origin on GitHub Pages): own DB name, own device id key.
import { dayKey } from './scheduler.js';

const params = new URLSearchParams(location.search);
export const TEST = params.get('db'); // ?db=test → own test database, no Supabase
export const isTest = !!TEST;
const DB_NAME = isTest ? `seoulhaeng-${TEST}` : 'seoulhaeng';
const STORE = 'state';
const KEY = 'main';

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

/** Device id of this app. Must differ from the one of „Lernen“, otherwise both apps overwrite each other's day log. */
export const deviceId = (() => {
  const k = isTest ? 'seoulhaeng-deviceId-test' : 'seoulhaeng-deviceId';
  try {
    let id = localStorage.getItem(k);
    if (!id) localStorage.setItem(k, (id = 'seoul-' + uid()));
    return id;
  } catch {
    return 'seoul-' + uid();
  }
})();

export const DEFAULT_SETTINGS = { learnSteps: [1, 8, 15], levels: [1, 2, 4, 7, 14, 30, 60, 120, 240, 365] };

function empty() {
  return {
    nodes: {}, // folders and decks from „Lernen“
    cards: {}, // cards from „Lernen“ (whole card incl. scheduling fields)
    settings: { ...DEFAULT_SETTINGS }, // settings row of „Lernen“ (read only here)
    sync: { lastPulled: null, dirty: {} }, // dirty: card ids changed here and not yet uploaded
    log: { days: {}, ratings: {}, finished: {}, newIntroduced: {} }, // this device's review log, like „Lernen“
    blocks: {}, // blocks[day] = { recall: {done, minutes, reviews}, ... }
  };
}

export let S = empty();

let dbp = null;
function db() {
  dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

export async function load() {
  try {
    const d = await db();
    const data = await new Promise((res, rej) => {
      const q = d.transaction(STORE).objectStore(STORE).get(KEY);
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(q.error);
    });
    if (data) S = { ...empty(), ...data };
  } catch (e) {
    console.error('Laden fehlgeschlagen', e);
  }
  return S;
}

const listeners = new Set();
export const onSave = (fn) => listeners.add(fn);
let t = null;
export function save() {
  listeners.forEach((fn) => fn());
  clearTimeout(t);
  t = setTimeout(async () => {
    try {
      (await db()).transaction(STORE, 'readwrite').objectStore(STORE).put(S, KEY);
    } catch (e) {
      console.error('Speichern fehlgeschlagen', e);
    }
  }, 150);
}

export function resetTo(state) {
  S = { ...empty(), ...state };
  save();
}

/** Same bookkeeping as recordReview() in „Lernen“, so its statistics count reviews made here. */
export function recordReview(card, wasNew, finished, rating) {
  const k = dayKey();
  const L = S.log;
  L.days[k] = (L.days[k] ?? 0) + 1;
  (L.ratings[k] ??= {})[rating] = (L.ratings[k][rating] ?? 0) + 1;
  if (finished) (L.finished[k] ??= {})[card.deckId] = (L.finished[k][card.deckId] ?? 0) + 1;
  if (wasNew) (L.newIntroduced[k] ??= {})[card.deckId] = (L.newIntroduced[k][card.deckId] ?? 0) + 1;
}

/** Log row of one day in the format of „Lernen“ (ownLogDay). */
export function logDay(day) {
  const L = S.log;
  return {
    reviews: L.days[day] ?? 0,
    newIntroduced: L.newIntroduced[day] ?? {},
    finished: L.finished[day] ?? {},
    ...(L.ratings[day] ? { ratings: L.ratings[day] } : {}),
  };
}

export const block = (day, name) => ((S.blocks[day] ??= {})[name] ??= { done: false, minutes: 0, reviews: 0 });
