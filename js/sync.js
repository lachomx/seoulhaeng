// Sync with the Supabase table „items“ of „Lernen“ (same project, same account).
// Pull: folders, decks, cards and the settings row, incrementally by server_updated_at.
// Push: only cards rated here (whole card, updated_at = local change time) and this device's day log.
// Conflicts: like „Lernen“ – the newer change (updatedAt) wins.
import { S, save, isTest, deviceId, logDay, onSave } from './store.js';
import { mergeReise } from './reise.js';

const SUPABASE_URL = 'https://pjearscszkvvbxipgrkm.supabase.co';
const SUPABASE_KEY = 'sb_publishable_KcXfeuzOgTd4HpSuHsF5EA_QgDJMV8H';
const SUPABASE_LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
// Same auth storage key as „Lernen“: on lachomx.github.io the login is shared, no second sign-in.
const AUTH_KEY = 'karteikarten-auth';
const PAGE = 1000;
const TR = 'seoul-transkript-'; // meta rows with one transcript each (ignored by „Lernen“, which only reads meta/settings)
const OVERLAP_MS = 60 * 1000;
// Done stations per day (S.blocks) as one meta row, so the path on the phone and on the Mac match (12.12.2026; before, blocks stayed on each device)
const BLOCKS_ROW = 'seoul-blocks';
const BLOCK_DAYS = 28;
const recentBlocks = () => Object.fromEntries(Object.keys(S.blocks ?? {}).sort().slice(-BLOCK_DAYS).map((d) => [d, S.blocks[d]]));
onSave(() => {
  if (isTest || !S.sync || S.sync.dirtyMeta?.[BLOCKS_ROW]) return;
  if (JSON.stringify(recentBlocks()) === S.sync.blocksSent) return;
  (S.sync.dirtyMeta ??= {})[BLOCKS_ROW] = true;
  later(3000);
});

let client = null;
let user = null;
let running = null;
let again = false;
let timer = null;
const status = { state: 'signedOut', lastSync: null, error: null };
const listeners = new Set();
export const onStatus = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const setStatus = (p) => (Object.assign(status, p), listeners.forEach((fn) => fn({ ...status })));
export const getStatus = () => ({ ...status, email: user?.email ?? null });

async function sb() {
  if (client) return client;
  const { createClient } = await import(SUPABASE_LIB);
  client = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: AUTH_KEY } });
  return client;
}

export async function initSync(onRemote) {
  remoteChanged = onRemote;
  if (isTest) return setStatus({ state: 'test' });
  window.addEventListener('online', () => user && later(500));
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && user && later(500));
  if (!localStorage.getItem(AUTH_KEY)) return;
  try {
    const { data } = await (await sb()).auth.getSession();
    user = data.session?.user ?? null;
    setStatus({ state: user ? 'idle' : 'signedOut' });
    if (user) later(0);
  } catch {
    setStatus({ state: 'offline', error: 'Keine Verbindung zum Sync-Server' });
  }
}
let remoteChanged = () => {};

export async function signIn(email, password) {
  if (isTest) throw new Error('Im Testmodus (?db=…) gibt es keine Anmeldung.');
  const { data, error } = await (await sb()).auth.signInWithPassword({ email, password });
  if (error) throw new Error(/invalid login/i.test(error.message) ? 'E-Mail oder Passwort ist falsch.' : error.message);
  user = data.user;
  setStatus({ state: 'idle', error: null });
  await syncNow();
}

export async function signOut() {
  await (await sb()).auth.signOut();
  user = null;
  setStatus({ state: 'signedOut' });
}

export function later(ms = 3000) {
  if (isTest || !user) return;
  clearTimeout(timer);
  timer = setTimeout(() => syncNow().catch(() => {}), ms);
}

export async function syncNow() {
  if (isTest || !user) return;
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    setStatus({ state: 'syncing', error: null });
    try {
      const c = await sb();
      await push(c); // first upload own ratings, so a pull cannot hide them
      const changed = await pull(c);
      setStatus({ state: 'idle', lastSync: Date.now() });
      if (changed) remoteChanged();
    } catch (e) {
      console.error(e);
      setStatus({ state: navigator.onLine ? 'error' : 'offline', error: navigator.onLine ? 'Abgleich fehlgeschlagen' : 'Offline' });
    }
  })();
  try {
    await running;
  } finally {
    running = null;
    if (again) {
      again = false;
      later(500);
    }
  }
}

async function pull(c) {
  const since = S.sync.lastPulled ? new Date(new Date(S.sync.lastPulled).getTime() - OVERLAP_MS).toISOString() : null;
  let changed = false;
  let maxSeen = S.sync.lastPulled;
  for (let from = 0; ; from += PAGE) {
    let q = c.from('items').select('kind,id,data,deleted,updated_at,server_updated_at').in('kind', ['node', 'card', 'meta']).order('server_updated_at').range(from, from + PAGE - 1);
    if (since) q = q.gte('server_updated_at', since);
    const { data, error } = await q;
    if (error) throw error;
    for (const row of data) {
      if (apply(row)) changed = true;
      if (!maxSeen || row.server_updated_at > maxSeen) maxSeen = row.server_updated_at;
    }
    if (data.length < PAGE) break;
  }
  S.sync.lastPulled = maxSeen;
  save();
  return changed;
}

function apply(row) {
  if (row.kind === 'meta') {
    if (!row.data) return false;
    if (row.id === 'settings') {
      S.settings = { ...S.settings, ...row.data };
      return true;
    }
    if (row.id === 'seoul-reise') return mergeReise(row.data);
    if (row.id === 'seoul-werkstatt') return mergeWerkstatt(row.data);
    if (row.id === 'seoul-grammatik') return mergeGram(row.data);
    if (row.id === BLOCKS_ROW) return mergeBlocks(row.data);
    if (row.id.startsWith(TR)) {
      const id = row.id.slice(TR.length);
      if (S.transcripts?.[id]) return false;
      (S.transcripts ??= {})[id] = row.data;
      return true;
    }
    return false;
  }
  const coll = row.kind === 'node' ? S.nodes : S.cards;
  const local = coll[row.id];
  const remoteTime = Number(row.updated_at);
  if (row.kind === 'card' && S.sync.dirty[row.id] && (local?.updatedAt ?? 0) > remoteTime) return false; // own newer rating not uploaded yet
  if (row.deleted) {
    if (!local) return false;
    delete coll[row.id];
    return true;
  }
  if (local && (local.updatedAt ?? 0) >= remoteTime) return false; // equal = own upload coming back, keep the local object
  coll[row.id] = row.data;
  return true;
}

async function push(c) {
  const rows = [];
  const ids = Object.keys(S.sync.dirty);
  const sent = {}; // change time of each card as uploaded: a card rated again during the upload stays marked (29.12.2026)
  for (const id of ids) {
    const card = S.cards[id];
    if (card) rows.push({ kind: 'card', id, data: { ...card }, deleted: false, updated_at: (sent[id] = card.updatedAt) });
  }
  const nodeIds = Object.keys(S.sync.dirtyNodes ?? {});
  for (const id of nodeIds) {
    const n = S.nodes[id];
    if (n) rows.unshift({ kind: 'node', id, data: n, deleted: false, updated_at: n.updatedAt }); // deck before its cards
  }
  const metaIds = Object.keys(S.sync.dirtyMeta ?? {});
  for (const id of metaIds) {
    const data = metaData(id);
    if (data) rows.push({ kind: 'meta', id, data, deleted: false, updated_at: Date.now() });
  }
  const days = Object.keys(S.sync.dirtyLog ?? {});
  for (const day of days) rows.push({ kind: 'log', id: `${day}|${deviceId}`, data: logDay(day), deleted: false, updated_at: Date.now() });
  if (!rows.length) return;
  const { error } = await c.from('items').upsert(rows.map((r) => ({ ...r, user_id: user.id })), { onConflict: 'user_id,kind,id' });
  if (error) throw error;
  for (const id of ids) if (!S.cards[id] || S.cards[id].updatedAt === sent[id]) delete S.sync.dirty[id];
  for (const id of nodeIds) delete S.sync.dirtyNodes[id];
  for (const id of metaIds) delete S.sync.dirtyMeta[id];
  if (metaIds.includes(BLOCKS_ROW)) S.sync.blocksSent = JSON.stringify(recentBlocks());
  for (const day of days) delete S.sync.dirtyLog[day];
  save();
}

/** Mark a card (and today's log) for upload and sync soon. */
export function markChanged(cardId, day) {
  S.sync.dirty[cardId] = true;
  if (day) (S.sync.dirtyLog ??= {})[day] = true;
  save();
  later(2000);
}

export function markNode(id) {
  (S.sync.dirtyNodes ??= {})[id] = true;
  save();
  later(2000);
}

const metaData = (id) => (id === BLOCKS_ROW ? recentBlocks() : id === 'seoul-werkstatt' ? { sentences: S.sentences ?? [], mistakes: S.mistakes ?? [] } : id === 'seoul-reise' ? S.reise ?? null : id === 'seoul-grammatik' ? S.gram ?? null : id.startsWith(TR) ? S.transcripts?.[id.slice(TR.length)] ?? null : null);

export function markMeta(id) {
  (S.sync.dirtyMeta ??= {})[id] = true;
  save();
  later(1000);
}

/** Done stations from other devices: done if done anywhere, minutes/reviews the larger value, other fields (e.g. today's grammar pattern) only if missing here. */
function mergeBlocks(r) {
  let changed = false;
  for (const [day, blocks] of Object.entries(r ?? {})) {
    for (const [name, x] of Object.entries(blocks ?? {})) {
      const mine = ((S.blocks[day] ??= {})[name] ??= { done: false, minutes: 0, reviews: 0 });
      for (const [k, v] of Object.entries(x ?? {})) {
        const nv = k === 'done' ? mine.done || !!v : k === 'minutes' || k === 'reviews' ? Math.max(mine[k] ?? 0, v ?? 0) : mine[k] ?? v;
        if (nv !== mine[k]) {
          mine[k] = nv;
          changed = true;
        }
      }
    }
  }
  return changed;
}

/** Union of sentences and mistakes from other devices (key: day + text / day + kind + wrong + right). */
/** Grammar round stats from other devices: per pattern the newer entry wins. */
function mergeGram(remote) {
  let changed = false;
  for (const [name, x] of Object.entries(remote ?? {})) {
    if ((S.gram?.[name]?.t ?? 0) >= (x?.t ?? 0)) continue;
    (S.gram ??= {})[name] = { r: x.r ?? [], t: x.t, ...(Number.isInteger(x.s) ? { s: x.s } : {}), ...(x.u ? { u: x.u } : {}) };
    changed = true;
  }
  return changed;
}

function mergeWerkstatt(r) {
  let changed = false;
  const add = (list, items, key) => {
    const have = new Set(list.map(key));
    for (const x of items ?? []) {
      const k = key(x);
      const mine = list.find((y) => key(y) === k);
      if (!have.has(k)) {
        list.push(x);
        have.add(k);
        changed = true;
      } else if (mine && x.session && !mine.session) {
        mine.session = x.session;
        changed = true;
      }
    }
  };
  add((S.sentences ??= []), r.sentences, (s) => `${s.day}|${s.text}`);
  add((S.mistakes ??= []), r.mistakes, (m) => `${m.day}|${m.kind}|${m.wrong}|${m.right}`);
  return changed;
}
