// Stage content (content/index.json + content/etappen/NN.json) and the Werkstatt plan for each weekday.
import { dayKey, addDays } from './scheduler.js';

const params = new URLSearchParams(location.search);
/** ?datum=YYYY-MM-DD simulates another day (testing only). */
export function today() {
  const d = params.get('datum');
  if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const [y, m, dd] = d.split('-').map(Number);
    const t = new Date(y, m - 1, dd, new Date().getHours(), new Date().getMinutes());
    return t;
  }
  return new Date();
}
export const todayKey = () => dayKey(today().getTime());

let index = null;
const cache = {};
export async function loadIndex() {
  if (index) return index;
  // a failed load is not kept: the next call tries again (before 29.12.2026 an empty list stayed for the whole session)
  const got = await fetch('content/index.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (got) index = got;
  return got ?? { etappen: [] };
}

export async function loadStage(nr) {
  const e = (await loadIndex()).etappen.find((x) => x.nr === nr);
  if (!e) return null;
  cache[nr] ??= await fetch('content/' + e.file).then((r) => r.json());
  return cache[nr];
}

/** Stage of a day: the last stage that started on or before it; before the first start the first stage (preview). */
export async function currentStage(d = today()) {
  const list = (await loadIndex()).etappen;
  if (!list.length) return null;
  const key = dayKey(d.getTime());
  const started = list.filter((e) => e.start <= key);
  const e = started.length ? started[started.length - 1] : list[0];
  return { ...(await loadStage(e.nr)), start: e.start, preview: !started.length };
}

export const EXERCISES = {
  words: 'Neue Wörter',
  dialog: 'Hördialog',
  cloze: 'Lückentext',
  workshop: 'Satzwerkstatt',
  choice: 'Wortwahl',
  shadow: 'Shadowing',
  talk: 'Selbstgespräch 3/2/1',
  gramrep: 'Grammatik-Runde',
};

/**
 * Werkstatt steps of a weekday (Vorschlag, nicht belegt; follows the week in the plan, section 3):
 * Mo first word block + dialogue · Tue/Wed next word block + cloze/choice + own sentences ·
 * Thu cloze + 3/2/1 · Fri dialogue again + shadowing · weekend optional dialogue.
 */
export function stepsFor(d = today()) {
  switch (d.getDay()) {
    case 1: return [['words', 0], ['dialog'], ['gramrep']];
    case 2: return [['words', 1], ['cloze'], ['workshop', 1], ['gramrep']];
    case 3: return [['words', 2], ['choice'], ['workshop', 2], ['gramrep']];
    case 4: return [['cloze', 'fehler'], ['talk'], ['gramrep']];
    case 5: return [['dialog'], ['shadow'], ['gramrep']];
    default: return [['dialog'], ['gramrep']];
  }
}

export const isWeekend = (d = today()) => d.getDay() === 0 || d.getDay() === 6;
export { addDays };
