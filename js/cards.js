// Which cards belong to Korean, what is due, and the text helpers shared with „Lernen“.
import { S, save, uid } from './store.js';
import { newCardFields } from './scheduler.js';
import { markChanged, markNode } from './sync.js';

const KOREAN_FOLDERS = ['Koreanisch-Lernplan'];

/** Ids of all decks under the Korean folder and under the „Tagesplan“ folder of „Lernen“. */
export function koreanDeckIds() {
  const roots = new Set(
    Object.values(S.nodes)
      .filter((n) => n.type === 'folder' && KOREAN_FOLDERS.includes(n.name))
      .map((n) => n.id),
  );
  const daily = S.settings?.daily?.folderId;
  if (daily) roots.add(daily);
  const kids = {};
  for (const n of Object.values(S.nodes)) (kids[n.parentId ?? ''] ??= []).push(n);
  const decks = new Set();
  const walk = (id) => {
    for (const n of kids[id] ?? []) {
      if (n.type === 'deck') decks.add(n.id);
      else walk(n.id);
    }
  };
  roots.forEach(walk);
  return decks;
}

export const isLearning = (c) => c.state === 'learning' || c.state === 'relearning';

/** Cards to retrieve now: already started, not suspended, due. Learning cards first, then by due date. */
export function dueCards(now = Date.now()) {
  const decks = koreanDeckIds();
  return Object.values(S.cards)
    .filter((c) => decks.has(c.deckId) && !c.suspended && c.state !== 'new' && c.due <= now)
    .sort((a, b) => (isLearning(b) - isLearning(a)) || a.due - b.due);
}

/** New cards waiting in today's „Lernen“ deck of the daily plan (e.g. reversed #aktiv cards DE → KO), oldest first. */
export function newToday() {
  const learn = S.settings?.daily?.learnDeckId;
  if (!learn) return [];
  return Object.values(S.cards)
    .filter((c) => c.deckId === learn && !c.suspended && c.state === 'new')
    .sort((a, b) => (!!b.activeOf - !!a.activeOf) || a.createdAt - b.createdAt);
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ' };
const decode = (s) =>
  s.replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e) => ENT[e.toLowerCase()] ?? (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : m));

/** Plain text of a card side (HTML removed, line breaks kept as spaces). */
export const plain = (html) => decode(String(html ?? '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();

/** Same key as planKey() in „Lernen“: text without HTML and without whitespace. */
export const planKey = (html) => decode(String(html ?? '').replace(/<[^>]*>/g, '')).replace(/\s+/g, '');

export const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;

const escText = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/**
 * A card side as clean lines (same as the Claude app): one <div> per line, only bold and italics kept, everything else escaped.
 * The first line (head word) is shown big, the example below it smaller (.vk-side in flagge.css).
 */
export function side(html) {
  const lines = String(html ?? '').split(/<br\s*\/?>|<\/div>|<\/p>|\n/i);
  const fmt = (l) => escText(decode(l.replace(/<(b|strong)>/gi, '\u0001').replace(/<\/(b|strong)>/gi, '\u0002').replace(/<(i|em)>/gi, '\u0003').replace(/<\/(i|em)>/gi, '\u0004').replace(/<[^>]*>/g, '')))
    .replace(/\u0001/g, '<b>').replace(/\u0002/g, '</b>').replace(/\u0003/g, '<i>').replace(/\u0004/g, '</i>');
  return lines.map(fmt).filter((l) => l.replace(/<\/?[bi]>/g, '').trim()).map((l) => `<div>${l}</div>`).join('');
}

/** Normalise an answer for comparison: lower case, no punctuation, no brackets content, no spaces. */
const norm = (s) =>
  plain(s)
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, '')
    .replace(/[.,!?;:"'„“”‚‘’…·\-–—~/]/g, '')
    .replace(/\s+/g, '');

/**
 * Rough check of a typed answer against the back side. The back side may hold several meanings
 * („gehen, laufen“) or a whole sentence; any variant that matches counts.
 * Returns 'match' | 'close' | 'miss' | 'empty'.
 */
export function checkAnswer(typed, backHtml) {
  const a = norm(typed);
  if (!a) return 'empty';
  // Every line of the back side (<br>, <div>) and every comma part is its own variant: „Zeit<br>Ich habe keine Zeit.“
  const lines = String(backHtml ?? '').split(/<br\s*\/?>|<\/div>|<\/p>|\n/i).map(plain).filter(Boolean);
  // One meaning out of several counts as right: split at , ; / · | „oder“ „bzw.“ and numbering („1. wichtig 2. bedeutend“).
  // Brackets go first, so a comma inside „(am Ziel, Ort)“ does not split.
  const parts = (l) => l.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').split(/[,;/·|]| oder | bzw\.? |(?:^|\s)\d+[.)]\s*/);
  // Leading article or „jener“ does not matter: „Mann“ for „der Mann“, „Tag“ for „jener Tag“
  const ART = /^(der|die|das|den|dem|des|ein|eine|einen|einem|einer|eines|jener|jene|jenes)\s+(?=\S)/i;
  const noArt = (t) => plain(t).replace(ART, '');
  const variants = [plain(backHtml), ...lines, ...lines.flatMap(parts)].flatMap((v) => [v, noArt(v)]).map(norm).filter(Boolean);
  const a2 = norm(noArt(typed));
  // „teuer“ for „teuer sein“, „sich freuen“ for „freuen“: the verb frame does not matter
  const bare = (v) => v.replace(/sein$|werden$|^sich/g, '');
  if (variants.some((v) => v === a || v === a2 || bare(v) === bare(a) || bare(v) === bare(a2))) return 'match';
  const words = (t) => plain(t).toLowerCase().replace(/[.,!?;:"'„“”…]/g, '').split(/\s+/).filter(Boolean);
  const tw = words(typed);
  if (lines.some((l) => {
    const lw = words(l);
    return tw.length && tw.every((w) => lw.includes(w)) && tw.length / lw.length >= 0.5;
  })) return 'close';
  if (variants.some((v) => v.length > 2 && (v.includes(a) || a.includes(v)) && Math.min(a.length, v.length) / Math.max(a.length, v.length) > 0.6)) return 'close';
  if (variants.some((v) => similarity(a, v) >= 0.8)) return 'close';
  // Korean verbs: 팔아요 / 팔았어요 for 팔다, 환승해야 for 환승하다 (stem typed, ending conjugated)
  if (HANGUL.test(a) && variants.some((v) => {
    const head = v.split(' ')[0];
    if (!head.endsWith('다') || head.length < 2) return false;
    const stem = head.slice(0, -1);
    const stem2 = stem.endsWith('하') ? stem.slice(0, -1) + '해' : null;
    const t = a.split(' ')[0];
    return (stem.length >= 2 || t.length <= stem.length + 3) && (t.startsWith(stem) || (stem2 && t.startsWith(stem2)));
  })) return 'close';
  return 'miss';
}

function similarity(a, b) {
  if (!a.length || !b.length) return 0;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return 1 - d[a.length][b.length] / Math.max(a.length, b.length);
}

// ---------- New words of the training app become cards in „Lernen“ ----------
const SEOUL_DECK = '서울행 · Etappen';

/** Head word of a card side: the bold part if there is one, else the whole text. */
export function headWord(html) {
  const m = String(html ?? '').match(/<b>(.*?)<\/b>/i);
  return plain(m ? m[1] : html);
}

/** Existing Korean card for a word (front head word equals the word), if any. */
export function findWordCard(ko) {
  const decks = koreanDeckIds();
  const k = planKey(ko);
  return Object.values(S.cards).find((c) => decks.has(c.deckId) && planKey(headWord(c.front)) === k) ?? null;
}

function seoulDeck() {
  let deck = Object.values(S.nodes).find((n) => n.type === 'deck' && n.name === SEOUL_DECK);
  if (deck) return deck;
  const folder = Object.values(S.nodes).find((n) => n.type === 'folder' && KOREAN_FOLDERS.includes(n.name));
  if (!folder) return null;
  const now = Date.now();
  deck = { id: uid(), type: 'deck', name: SEOUL_DECK, parentId: folder.id, createdAt: now, updatedAt: now };
  S.nodes[deck.id] = deck;
  markNode(deck.id);
  return deck;
}

/**
 * Card for a new word, in the format of the real decks (<b>word</b><br>example).
 * Reuses an existing card with the same head word, so no duplicates with decks 00–17.
 */
export function wordCard(w) {
  const found = findWordCard(w.ko);
  if (found) return found;
  const deck = seoulDeck();
  if (!deck) return null;
  const now = Date.now();
  const card = {
    id: uid(), deckId: deck.id,
    front: `<div><b>${w.ko}</b><br>${w.ex}</div>`,
    back: `<div><b>${w.de}</b><br><i>${w.exDe}</i></div>`,
    tags: ['#서울행'], createdAt: now, updatedAt: now, ...newCardFields(), suspended: false,
  };
  S.cards[card.id] = card;
  markChanged(card.id);
  save();
  return card;
}

// ---------- Grammar cards get their own format (Aron 12.12.2026: no typing of translations) ----------
/** Cards from decks whose name contains „Grammatik“ (same rule as active recall in „Lernen“). */
export function isGrammar(c) {
  const name = S.nodes[c?.deckId]?.name ?? '';
  const home = c?.activeOf ? S.nodes[S.cards[c.activeOf]?.deckId]?.name ?? '' : '';
  // Cards the daily plan moved into „Lernen“ keep their source deck in origin (fix 12.12.2026)
  const origin = S.nodes[c?.origin]?.name ?? '';
  return /grammatik/i.test(name) || /grammatik/i.test(home) || /grammatik/i.test(origin);
}

/**
 * Splits a grammar card into its parts. Korean side: <b>pattern</b><br>example; German side:
 * <b>meaning</b><br><i>translation</i><br><font>forms</font>. Works whichever side is the front.
 * Returns null if the card does not follow this layout.
 */
export function grammarParts(c) {
  const ko = HANGUL.test(headWord(c.front)) ? c.front : HANGUL.test(headWord(c.back)) ? c.back : null;
  if (!ko) return null;
  const de = ko === c.front ? c.back : c.front;
  const pattern = headWord(ko);
  const example = plain(String(ko).replace(/<b>.*?<\/b>/i, ''));
  const meaning = headWord(de);
  const translation = plain(String(de).match(/<i>(.*?)<\/i>/i)?.[1] ?? '');
  const forms = plain(String(de).match(/<font[^>]*>(.*?)<\/font>/i)?.[1] ?? '');
  if (!pattern || !meaning || !example) return null;
  return { pattern, example, meaning, translation, forms };
}

/** All grammar cards of the Korean decks with their parts, for wrong answer options. */
export function grammarPool() {
  const decks = koreanDeckIds();
  const seen = new Set();
  const out = [];
  for (const c of Object.values(S.cards)) {
    if (!decks.has(c.deckId) || c.activeOf || !isGrammar(c)) continue;
    const g = grammarParts(c);
    if (!g || seen.has(g.pattern)) continue;
    seen.add(g.pattern);
    out.push({ id: c.id, ...g });
  }
  return out;
}

/** Vocabulary only (Abrufen): grammar has its own station since 12.12.2026. */
export const vocabDue = (now = Date.now()) => dueCards(now).filter((c) => !isGrammar(c));
export const vocabNew = () => newToday().filter((c) => !isGrammar(c));
