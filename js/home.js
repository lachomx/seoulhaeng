// Start page „오늘“ as a path: every block of the stage week (Mon–Fri × Abrufen, Werkstatt, Sprechen) is one field,
// the Friday stage test ends at the station with the stamp. Major (3D, js/pip.js) stands on the last field reached and hops
// one field further for every finished block (P10: R61–R63 for the day plan; the path itself is design, not evidence).
import { S, block, isTest } from './store.js';
import { dayKey, addDays } from './scheduler.js';
import { vocabDue as dueCards, vocabNew as newToday, koreanDeckIds } from './cards.js';
import { startGrammatik, dueGrammar, newGrammarToday } from './grammatik.js';
import { startRecall } from './recall.js';
import { startWerkstatt } from './werkstatt.js';
import { currentStage, stepsFor, EXERCISES, todayKey, today } from './content.js';
import { getStatus, syncNow } from './sync.js';
import { weekCount, GOAL, anchors, reviewDone, stamps } from './reise.js';
import { createPip, flatPip } from './pip.js';
import { esc, toast } from './ui.js';

const DAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const DAYS_KO = ['일', '월', '화', '수', '목', '금', '토'];
const DAYS_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const FOCUS = {
  1: 'Neue Etappe beginnt',
  2: 'Wörter der Etappe',
  3: 'Wörter der Etappe',
  4: 'Lückentexte aus deinen Fehlern',
  5: 'Etappenprüfung mit Ji Yeong',
  6: 'Frei · nur, wenn du Lust hast',
  0: 'Frei · Ji Yeong wertet die Woche aus',
};
const KIND = {
  recall: { ko: '복습', de: 'Abrufen' },
  werkstatt: { ko: '공방', de: 'Werkstatt' },
  sprechen: { ko: '대화', de: 'Sprechen' },
  grammatik: { ko: '문법', de: 'Grammatik' },
};
const BLOCKS = ['recall', 'grammatik', 'werkstatt', 'sprechen'];

export const ICON = {
  recall: '<svg viewBox="0 0 24 24"><rect x="3.5" y="7" width="13" height="13" rx="3"/><path d="M8 4h9.5A3 3 0 0 1 20.5 7v9.5"/></svg>',
  werkstatt: '<svg viewBox="0 0 24 24"><path d="M4 20l1.2-4.6L15.8 4.8a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.8z"/><path d="M13.5 7l3.5 3.5"/></svg>',
  sprechen: '<svg viewBox="0 0 24 24"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A1.5 1.5 0 0 1 4 14.5z"/><path d="M8.5 9.5h7M8.5 12.5h4"/></svg>',
  grammatik: '<svg viewBox="0 0 24 24"><path d="M5 5.5A1.5 1.5 0 0 1 6.5 4H18v14H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H18v-3"/><path d="M9 8.5h5M9 11.5h3"/></svg>',
  flag: '<svg viewBox="0 0 24 24"><path d="M6 21V4"/><path d="M6 4.5c4-2 6 2 12 0v8c-6 2-8-2-12 0"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  stamp: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.2l2.3 2.3 4.7-4.8"/></svg>',
  cards: '<svg viewBox="0 0 24 24"><rect x="3.5" y="7" width="13" height="13" rx="3"/><path d="M8 4h9.5A3 3 0 0 1 20.5 7v9.5"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/></svg>',
};

const PIP_KEY = isTest ? 'seoul-pip-test' : 'seoul-pip';
const readPip = () => { try { return JSON.parse(localStorage.getItem(PIP_KEY)) ?? null; } catch { return null; } };
const writePip = (v) => { try { localStorage.setItem(PIP_KEY, JSON.stringify(v)); } catch {} };

let pip = null; // live Pip of the home page
let pipEl = null;
let drawn = 0; // number of the current drawing; a hop that belongs to an older drawing stops
let shown = null; // what the path shows now ({ all, pipIdx }); equal text = nothing new to draw
let lastPos = null; // field Major stood on at the last drawing of this visit: he hops only when it moved on since then
try { history.scrollRestoration = 'manual'; } catch {} // the path sets its own position

/** Fields of the stage week in path order. */
function buildNodes(stage, now) {
  const tKey = todayKey();
  const mon = new Date(stage.start + 'T12:00');
  const nodes = [{ kind: 'start', day: stage.start, done: true }];
  const groups = [];
  const dayNodes = (d, bonus) => {
    const key = dayKey(d.getTime());
    groups.push({ key, dow: d.getDay(), date: d, bonus, today: key === tKey, at: nodes.length });
    // done blocks of a day come first, so Pip always stands at the front of what is done (any order counts)
    const isDone = (k) => key <= tKey && !!S.blocks?.[key]?.[k]?.done;
    const order = [...BLOCKS].sort((a, b) => isDone(b) - isDone(a));
    for (const k of order) {
      const done = isDone(k);
      const state = done ? 'done' : key === tKey ? 'today' : key < tKey ? 'missed' : 'future';
      nodes.push({ kind: k, day: key, dow: d.getDay(), done, state, bonus, exam: bonus !== true && k === 'sprechen' && d.getDay() === 5 });
    }
  };
  // today before the stage week (preview): today's three fields come first
  if (tKey < stage.start) dayNodes(now, true);
  for (let i = 0; i < 5; i++) dayNodes(new Date(addDays(mon.getTime(), i)), false);
  nodes.push({ kind: 'station', day: dayKey(addDays(mon.getTime(), 4)), done: !!stamps()[stage.nr] });
  // after Friday: a day is shown when it is today or something was done there. Weekend = voluntary (small fields);
  // weekdays after the stage week = repeat days with full fields (29.12.2026: before, a week without a new stage had no field
  // for today at all, so nothing could be started).
  for (let i = 5; i < 400; i++) {
    const d = new Date(addDays(mon.getTime(), i));
    const key = dayKey(d.getTime());
    if (key > tKey) break;
    const weekend = d.getDay() === 0 || d.getDay() === 6;
    if (key === tKey || Object.values(S.blocks?.[key] ?? {}).some((b) => b.done)) dayNodes(d, weekend ? true : 'repeat');
  }
  return { nodes, groups };
}

/** Everything the home page shows, as text: used to redraw only when something really changed. */
function homeState(stage, now) {
  const { nodes, groups } = buildNodes(stage, now);
  const pipIdx = nodes.reduce((m, n, i) => (n.done ? i : m), 0);
  const st = getStatus();
  const all = JSON.stringify([stage.nr, nodes.map((n) => [n.kind, n.day, n.done, n.state]), dueCards().length, newToday().length, koreanDeckIds().size > 0,
    todayKey(), Object.keys(stamps()).length, weekCount(now), reviewDone(), anchors(), st.state === 'signedOut']);
  return { nodes, groups, pipIdx, all };
}

/**
 * New data or a new sync state while the path is open (29.12.2026, like the Claude app): redraw only if something changed,
 * and keep the scroll position unless Major stands elsewhere now. Before, every sync state („gleicht ab“, „abgeglichen“)
 * drew the page again, which made it jump and started Major's walk a second time.
 */
export async function refreshHome(root) {
  if (!shown || !root.querySelector('#pip')) return renderHome(root);
  const now = today();
  const stage = await currentStage(now).catch(() => null);
  if (!stage || !root.querySelector('#pip')) return;
  const next = homeState(stage, now);
  if (next.all !== shown.all) return renderHome(root, next.pipIdx === shown.pipIdx ? scrollY : null);
  const foot = root.querySelector('.foot');
  if (foot && !isTest) {
    foot.innerHTML = syncLine(getStatus());
    foot.querySelector('#sync')?.addEventListener('click', () => syncNow());
  }
}

export function renderHome(root, keepY = null) {
  const run = ++drawn;
  pip?.destroy();
  pip = null;
  shown = null;
  const now = today();
  const tKey = todayKey();
  const st = getStatus();
  const hasDecks = koreanDeckIds().size > 0;
  const nNew = newToday().length;
  const nDue = dueCards().length;
  const wn = weekCount(now);
  const nStamps = Object.keys(stamps()).length;
  const todayDone = BLOCKS.filter((k) => block(tKey, k).done).length;
  const reviewDue = (now.getDay() >= 5 || now.getDay() === 0) && !reviewDone();
  const an = anchors();

  root.innerHTML = `
    <div class="topbar">
      <div class="brand ko">서울행</div>
      <div class="stats">
        <a class="stat" href="#/reise" aria-label="Aktive Tage diese Woche">${ring(wn, GOAL)}<b>${wn}</b><small>/${GOAL}</small></a>
        <a class="stat" href="#/reise" aria-label="Stempel">${ICON.stamp}<b>${nStamps}</b></a>
        <span class="stat" aria-label="Fällige Karten">${ICON.cards}<b>${hasDecks ? nDue + nNew : '–'}</b></span>
      </div>
    </div>
    <main class="home">
      <section class="stage-card" id="stage">
        <div class="sc-eyebrow">Etappe …</div>
        <div class="sc-title">&nbsp;</div>
      </section>
      <div class="today-line">
        <span><b class="ko">오늘</b> ${DAYS[now.getDay()]} ${now.getDate()}.${now.getMonth() + 1}. · <span id="focus">${FOCUS[now.getDay()]}</span></span>
        <span class="tl-count">${todayDone}/${BLOCKS.length}</span>
      </div>
      ${reviewDue ? '<a class="nudge" href="#/reise">Wochenrückblick ist offen · 2 Minuten ›</a>' : ''}
      ${Object.values(an).some(Boolean) ? '' : '<a class="nudge soft" href="#/anker">Wann machst du welchen Block? Wenn-dann-Pläne festlegen ›</a>'}
      <div class="path" id="path"><div class="path-loading">${flatPip()}</div></div>
      <footer class="foot">${isTest ? '<span class="pill">Testmodus · keine echten Daten</span>' : syncLine(st)}</footer>
    </main>`;
  root.querySelector('#sync')?.addEventListener('click', () => syncNow());

  const failed = () => {
    const box = root.querySelector('#path');
    if (run !== drawn || !box) return;
    box.innerHTML = `<div class="path-note"><p>Die Etappe konnte nicht geladen werden. Prüf die Verbindung und versuch es noch einmal.</p><button class="btn ghost" id="retry">Noch einmal versuchen</button></div>`;
    box.querySelector('#retry').addEventListener('click', () => renderHome(root));
  };
  currentStage(now).then((stage) => {
    if (run !== drawn || !root.querySelector('#path')) return;
    if (!stage) return failed();
    const { nodes, groups, pipIdx, all } = homeState(stage, now);
    shown = { all, pipIdx };
    const blocksDone = nodes.filter((n) => !n.bonus && KIND[n.kind] && n.done).length;
    const blocksAll = nodes.filter((n) => !n.bonus && KIND[n.kind]).length;
    const mon = new Date(stage.start + 'T12:00');
    const fri = new Date(addDays(mon.getTime(), 4));
    const after = tKey > dayKey(fri.getTime()); // the stage week is over and the next stage has not started
    if (after && now.getDay() >= 1 && now.getDay() <= 5) root.querySelector('#focus').textContent = now.getDay() === 5 ? 'Etappenprüfung wiederholen' : 'Wiederholen, bis die nächste Etappe da ist';
    const sc = root.querySelector('#stage');
    sc.innerHTML = `
      <div class="sc-eyebrow">${stage.preview ? 'Vorschau · ' : ''}Etappe ${stage.nr} · ${after ? 'Wiederholung' : `${mon.getDate()}.–${fri.getDate()}. ${fri.toLocaleDateString('de-DE', { month: 'long' })}`}</div>
      <div class="sc-title"><span class="ko">${esc(stage.ko ?? '')}</span><span class="sc-de">${esc(stage.name ?? '')}</span></div>
      <div class="sc-row"><div class="sc-bar"><span style="width:${Math.round((blocksDone / blocksAll) * 100)}%"></span></div><span class="sc-num">${blocksDone}/${blocksAll}</span>
      <button class="sc-info" aria-label="Was du diese Woche lernst">${ICON.info}</button></div>
      <p class="sc-cando hidden">${esc(stage.cando ?? '')}</p>`;
    sc.querySelector('.sc-info').addEventListener('click', () => sc.querySelector('.sc-cando').classList.toggle('hidden'));
    drawPath(root, stage, nodes, groups, { hasDecks, nDue: nDue + nNew, nNew, an }, run, keepY);
  }).catch((e) => (console.error(e), failed()));
}

function ring(n, goal) {
  const p = Math.min(1, n / goal);
  const c = 2 * Math.PI * 9;
  return `<svg class="ring" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" class="ring-bg"/><circle cx="12" cy="12" r="9" class="ring-fg" stroke-dasharray="${(c * p).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 12 12)"/></svg>`;
}

// ---------------- Path ----------------
const SIZE = { start: 46, station: 92, block: 66, bonus: 54 };

function drawPath(root, stage, nodes, groups, info, run, keepY) {
  const box = root.querySelector('#path');
  const W = box.clientWidth || 360;
  const cx = W / 2;
  const A = Math.min(96, W * 0.26);
  const pos = [];
  const labels = [];
  const pipAtStart = nodes.every((n, i) => i === 0 || !n.done);
  let y = pipAtStart ? 140 : 50; // room for Pip above the first field only while he stands there
  nodes.forEach((n, i) => {
    const g = groups.find((x) => x.at === i);
    if (g) {
      y += 76;
      labels.push({ g, y: y - 142 }); // above Pip's head when he stands on the first field of the day
    }
    const size = n.kind === 'start' ? SIZE.start : n.kind === 'station' ? SIZE.station : n.bonus === true ? SIZE.bonus : SIZE.block;
    if (n.kind === 'station') y += 40;
    const x = n.kind === 'station' ? cx : cx + A * Math.sin(i * 0.82 + 0.2);
    pos.push({ x, y, size });
    y += n.kind === 'station' ? 160 : 102;
  });
  const H = y + 10;
  const pipIdx = nodes.reduce((m, n, i) => (n.done ? i : m), 0);
  const nextIdx = nodes.findIndex((n) => n.state === 'today' && !n.done);

  const curve = (pts) => {
    if (pts.length < 2) return '';
    let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
      const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
      const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
      d += ` C${c1.x.toFixed(1)},${c1.y.toFixed(1)} ${c2.x.toFixed(1)},${c2.y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
    }
    return d;
  };

  const nodeHtml = (n, i) => {
    const p = pos[i];
    const cls = ['node', `k-${n.kind}`, n.state ?? '', n.done ? 'done' : '', n.bonus === true ? 'bonus' : '', n.exam ? 'exam' : '', i === nextIdx ? 'next' : ''].join(' ');
    let inner;
    if (n.kind === 'start') inner = ICON.flag;
    else if (n.kind === 'station') inner = `<span class="stamp-txt ko">${esc((stage.ko ?? '도장').replace(/\s.*/, '').slice(0, 2))}</span><span class="stamp-sub">${n.done ? 'Stempel' : 'Station'}</span>`;
    else inner = ICON[n.kind] + (n.done ? `<span class="badge">${ICON.check}</span>` : '');
    return `<button class="${cls}" data-i="${i}" style="left:${p.x - p.size / 2}px;top:${p.y - p.size / 2}px;width:${p.size}px;height:${p.size}px" aria-label="${esc(label(n, stage))}">${inner}</button>`;
  };

  box.innerHTML = `
    <svg class="trail" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
      <defs>
        <pattern id="grain" width="9" height="9" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="2" r="0.7" fill="#c9ad7c"/><circle cx="6" cy="5.5" r="0.55" fill="#fffaf0"/>
          <circle cx="3.5" cy="7.5" r="0.5" fill="#bfa06c"/><circle cx="7.5" cy="1" r="0.45" fill="#d8bf92"/>
        </pattern>
        ${PRINT_DEFS}
      </defs>
      <path class="trail-base" d="${curve(pos)}"/>
      <path class="sand-edge" d="${curve(pos.slice(0, pipIdx + 1))}"/>
      <path class="sand" id="sand" d="${curve(pos.slice(0, pipIdx + 1))}"/>
      <path class="sand-grain" d="${curve(pos.slice(0, pipIdx + 1))}"/>
      <g id="prints"></g>
    </svg>
    ${labels.map(({ g, y: ly }) => `<div class="day-label ${g.today ? 'now' : ''}" style="top:${ly}px"><span class="dl-txt"><span class="ko">${DAYS_KO[g.dow]}</span>${DAYS[g.dow]} ${g.date.getDate()}.${g.date.getMonth() + 1}.${g.today ? ' · Heute' : ''}${g.bonus ? (g.key < stage.start ? ' · Vorschau' : g.bonus === 'repeat' ? ' · Wiederholung' : ' · freiwillig') : ''}</span></div>`).join('')}
    ${nodes.map(nodeHtml).join('')}
    ${nextIdx >= 0 ? `<div class="go-chip" style="left:${pos[nextIdx].x}px;top:${pos[nextIdx].y + pos[nextIdx].size / 2 + 8}px">Los</div>` : ''}
    <div class="pip-stage" id="pip"></div>
    <div class="pop hidden" id="pop"></div>`;
  box.style.height = H + 'px';

  const freshFrom = stampPrints(box, pos, nodes, pipIdx);

  box.querySelectorAll('.node').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); openPop(box, stage, nodes, pos, Number(b.dataset.i), info); }));
  box.addEventListener('click', () => box.querySelector('#pop').classList.add('hidden'));

  // Major stands on the last finished field at once. He hops only when a field was finished since the last drawing of this
  // visit, one field, and nothing scrolls while he does (29.12.2026, like the Claude app; before, he walked the whole path
  // from a stored field, the page followed him, and a redraw started a second walk).
  pipEl = box.querySelector('#pip');
  const el = pipEl;
  const alive = () => run === drawn && el.isConnected;
  const saved = readPip();
  const hops = !!lastPos && lastPos.stage === stage.nr && pipIdx > lastPos.idx;
  const fromIdx = hops ? pipIdx - 1 : pipIdx;
  lastPos = { stage: stage.nr, idx: pipIdx };
  placePip(pos[fromIdx]);
  // prints Pip has not walked yet stay hidden until he lands on them
  const hidden = [...box.querySelectorAll('.print')].filter((el) => Number(el.dataset.l) > freshFrom(fromIdx));
  hidden.forEach((el) => el.classList.add('hidden-print'));
  const focusIdx = nextIdx >= 0 ? nextIdx : pipIdx;
  // start with Major and today's next field both in view where possible; a redraw keeps the place
  // (when they are too far apart for one screen: the field he hops to, else today's next field)
  const both = Math.abs(pos[focusIdx].y - pos[fromIdx].y) < innerHeight - 300;
  const aimY = both ? (pos[fromIdx].y + pos[focusIdx].y) / 2 : pos[hops ? pipIdx : focusIdx].y;
  window.scrollTo({ top: keepY ?? Math.max(0, box.getBoundingClientRect().top + scrollY + aimY - innerHeight * 0.5), behavior: 'instant' });
  createPip(el).then(async (p) => {
    if (!alive()) return p.destroy();
    pip = p;
    writePip({ stage: stage.nr, idx: pipIdx });
    if (!saved && pipIdx === 0) await p.drop(); // very first start
    if (!hops || !alive()) return;
    await wait(350);
    await walk(p, el, alive, box.querySelector('#sand'), freshFrom(fromIdx), freshFrom(pipIdx), pos[fromIdx], pos[pipIdx], hidden);
    if (!alive()) return;
    p.face(0);
    burst(box, pos[pipIdx]);
    toast(nodes[pipIdx].kind === 'station' ? `Stempel für Etappe ${stage.nr}!` : 'Geschafft · ein Feld weiter');
    await p.cheer();
  }).catch((e) => console.error(e));
}

// ---------------- Major's prints in the sand ----------------
// One bun print per hop (symbol from the Major package, 23.12.2026; before: hamster paws). File and function names still say Pip.
const PRINT_DEFS = `
  <symbol id="bun-print" viewBox="-10 -10 20 20" overflow="visible">
    <path fill-rule="evenodd" d="M0.0 7.4L0.8 8.0L1.6 8.0L2.3 7.3L2.7 6.5L3.3 6.0L4.1 6.1L5.2 6.3L6.1 6.2L6.5 5.6L6.5 4.7L6.4 3.8L6.8 3.4L7.7 3.1L8.7 2.7L9.1 2.1L8.8 1.3L8.1 0.6L7.7 0.0L8.1 -0.6L8.8 -1.3L9.1 -2.1L8.7 -2.7L7.7 -3.1L6.8 -3.4L6.4 -3.8L6.5 -4.7L6.5 -5.6L6.1 -6.2L5.2 -6.3L4.1 -6.1L3.3 -6.0L2.7 -6.5L2.3 -7.3L1.6 -8.0L0.8 -8.0L0.0 -7.4L-0.7 -6.7L-1.3 -6.6L-2.2 -7.0L-3.1 -7.4L-4.0 -7.4L-4.5 -6.7L-4.7 -5.8L-5.0 -5.1L-5.6 -4.8L-6.7 -4.8L-7.7 -4.6L-8.1 -4.0L-7.9 -3.2L-7.4 -2.3L-7.5 -1.7L-8.2 -1.2L-9.1 -0.7L-9.5 -0.0L-9.1 0.7L-8.2 1.2L-7.5 1.7L-7.4 2.3L-7.9 3.2L-8.1 4.0L-7.7 4.6L-6.7 4.8L-5.6 4.8L-5.0 5.1L-4.7 5.8L-4.5 6.7L-4.0 7.4L-3.1 7.4L-2.2 7.0L-1.3 6.6L-0.7 6.7L-0.0 7.4ZM-6.6 0a6.6 5.6 0 1 0 13.2 0a6.6 5.6 0 1 0 -13.2 0z"/>
    <ellipse rx="4.6" ry="3.8"/>
  </symbol>`;
const STRIDE = 50; // px between two bounds

/** Draws the print groups along the sand path. Returns fn(idx) → path length at field idx (fresh prints start there). */
function stampPrints(box, pos, nodes, pipIdx) {
  const sand = box.querySelector('#sand');
  const g = box.querySelector('#prints');
  const total = sand?.getTotalLength?.() ?? 0;
  // path length at each field: walk the path and note where it passes closest to the field
  const lenAt = [0];
  let probe = 0;
  for (let i = 1; i <= pipIdx; i++) {
    let best = probe, bestD = Infinity;
    for (let l = probe; l <= total; l += 3) {
      const p = sand.getPointAtLength(l);
      const d = Math.hypot(p.x - pos[i].x, p.y - pos[i].y);
      if (d < bestD) { bestD = d; best = l; }
      else if (d > bestD + 40) break;
    }
    lenAt[i] = probe = best;
  }
  let html = '';
  for (let l = STRIDE * 0.8; l < total - 18; l += STRIDE) {
    // keep the field circles clear
    if (pos.some((p, i) => i <= pipIdx && Math.abs(lenAt[i] - l) < p.size / 2 + 4)) continue;
    const a = sand.getPointAtLength(l), b = sand.getPointAtLength(Math.min(total, l + 1));
    const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + 90;
    const wob = (Math.sin(l * 0.37) * 6).toFixed(1); // not ruler-straight
    html += `<g class="print" data-l="${l.toFixed(0)}" transform="translate(${a.x.toFixed(1)} ${a.y.toFixed(1)}) rotate(${(deg + Number(wob)).toFixed(1)})">
      <use href="#bun-print" x="-11" y="-11" width="22" height="22"/></g>`;
  }
  g.innerHTML = html;
  return (idx) => lenAt[idx] ?? 0;
}


const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/**
 * Pip walks from field a to field b along the sand path in small hops (about one print stride each),
 * with a breath between hops. He moves only while airborne, turns towards where he is going, and the prints
 * of each hop appear when he lands. Feet start on the top edge of field a and end on the top edge of field b.
 */
async function walk(p, el, alive, sand, l0, l1, a, b, hidden) {
  const dist = Math.max(1, l1 - l0);
  const steps = Math.max(2, Math.round(dist / STRIDE));
  const HOP = 640;
  for (let k = 0; k < steps; k++) {
    if (!alive()) return;
    const from = l0 + (dist * k) / steps, to = l0 + (dist * (k + 1)) / steps;
    const lift0 = k === 0 ? a.size / 2 : 0, lift1 = k === steps - 1 ? b.size / 2 : 0;
    const pa = sand.getPointAtLength(from), pb = sand.getPointAtLength(to);
    const dx = pb.x - pa.x;
    if (Math.abs(dx) > 4) p.face(Math.sign(dx) * Math.min(1, Math.abs(dx) / 30));
    const t0 = performance.now();
    const hop = p.hop(HOP, 0.7);
    await new Promise((res) => {
      const tick = (now) => {
        const q = Math.min(1, (now - t0) / HOP);
        const m = easeInOut(Math.min(1, Math.max(0, (q - 0.2) / 0.62))); // travel during the airborne part
        const pt = sand.getPointAtLength(from + (to - from) * m);
        const lift = lift0 + (lift1 - lift0) * m;
        el.style.transition = 'none';
        el.style.transform = `translate(${pt.x - PIP_W / 2}px, ${pt.y - lift - PIP_H + 28}px)`;
        if (q < 1 && alive()) requestAnimationFrame(tick);
        else res();
      };
      requestAnimationFrame(tick);
      setTimeout(res, HOP + 120); // hidden tab: no frames
    });
    await hop;
    if (!alive()) return;
    el.style.transform = `translate(${pb.x - PIP_W / 2}px, ${pb.y - lift1 - PIP_H + 28}px)`; // land exactly, even without frames
    hidden.filter((el) => Number(el.dataset.l) <= to + 4).forEach((el) => {
      if (el.classList.contains('hidden-print')) { el.classList.remove('hidden-print'); el.classList.add('fresh'); }
    });
    await wait(150 + Math.random() * 120); // little breath, a bit irregular
  }
}
const PIP_W = 100, PIP_H = 125;
function placePip(p) {
  pipEl.style.transition = 'none';
  pipEl.style.transform = pipXY(p);
}
// Pip's feet stand on the top edge of the field
const pipXY = (p) => `translate(${p.x - PIP_W / 2}px, ${p.y - p.size / 2 - PIP_H + 28}px)`;

function burst(box, p) {
  const colors = ['#3B5BDB', '#F0C983', '#E8594A', '#15171C', '#9DB2FF'];
  for (let i = 0; i < 18; i++) {
    const s = document.createElement('i');
    s.className = 'spark';
    const a = (i / 18) * Math.PI * 2 + Math.random() * 0.4;
    const r = 50 + Math.random() * 46;
    s.style.cssText = `left:${p.x}px;top:${p.y}px;background:${colors[i % colors.length]};--dx:${(Math.cos(a) * r).toFixed(0)}px;--dy:${(Math.sin(a) * r - 30).toFixed(0)}px;--rot:${Math.round(Math.random() * 360)}deg`;
    box.append(s);
    setTimeout(() => s.remove(), 1000);
  }
}

function label(n, stage) {
  if (n.kind === 'start') return `Start Etappe ${stage.nr}`;
  if (n.kind === 'station') return `Station: ${stage.name}`;
  return `${DAYS[n.dow]} ${KIND[n.kind].de}${n.done ? ', erledigt' : ''}`;
}

function openPop(box, stage, nodes, pos, i, info) {
  const n = nodes[i];
  const p = pos[i];
  const pop = box.querySelector('#pop');
  const W = box.clientWidth;
  const anc = (k) => (info.an[k] ? `<p class="pop-anchor">Wenn ${esc(info.an[k])}</p>` : '');
  let html = '';
  if (n.kind === 'start') {
    html = `<p class="pop-eyebrow">Etappe ${stage.nr} · Start</p><h3><span class="ko">${esc(stage.ko ?? '')}</span></h3><p>${esc(stage.cando ?? '')}</p>`;
  } else if (n.kind === 'station') {
    html = n.done
      ? `<p class="pop-eyebrow">Station erreicht</p><h3>${esc(stage.name)}</h3><p>Stempel im Pass. Ji Yeong hat dir eine Postkarte geschickt.</p><a class="btn primary wide" href="#/reise/stempel/${stage.nr}">Stempel und Postkarte</a>`
      : `<p class="pop-eyebrow">Station · Freitag</p><h3>${esc(stage.name)}</h3><p>Bestehst du am Freitag die Etappenprüfung mit Ji Yeong, gibt es hier den Stempel.</p>`;
  } else {
    const k = KIND[n.kind];
    const isToday = n.day === todayKey();
    const title = `<h3><span class="ko">${k.ko}</span> ${n.exam ? 'Etappenprüfung' : k.de}</h3>`;
    const eyebrow = `<p class="pop-eyebrow">${DAYS_LONG[n.dow]}${isToday ? ' · Heute' : ''} · ${n.kind === 'werkstatt' ? 20 : 10} Min</p>`;
    const rest = info.nDue - info.nNew;
    const sub = {
      recall: info.hasDecks ? (info.nDue ? [rest ? `${rest} fällig` : '', info.nNew ? `${info.nNew} neu` : ''].filter(Boolean).join(' · ') : 'Gerade nichts fällig') : 'Erst anmelden, dann kommen deine Karten',
      werkstatt: stepsFor(new Date(n.day + 'T12:00')).map(([x]) => EXERCISES[x]).join(' · '),
      grammatik: n.kind === 'grammatik' ? grammatikSub() : '',
      sprechen: n.exam ? 'Rollenspiel ohne Hilfe · bestanden = Stempel' : 'Rollenspiel mit Ji Yeong in der Claude-App',
    }[n.kind];
    if (n.state === 'today') {
      const can = n.kind !== 'recall' || (info.hasDecks && info.nDue);
      html = `${eyebrow}${title}<p>${esc(sub)}</p>${anc(n.kind)}
        <button class="btn primary wide" id="go" ${can ? '' : 'disabled'}>Los geht's</button>
        ${n.kind === 'recall' && can ? '<button class="btn ghost wide" id="go5">Heute nur 5 Minuten</button>' : ''}`;
    } else if (n.done) {
      html = `${eyebrow}${title}<p class="ok-line">${ICON.check} Erledigt</p>${isToday && n.kind === 'recall' && info.nDue ? '<button class="btn ghost wide" id="go5">Noch 5 Minuten</button>' : ''}`;
    } else if (n.state === 'missed') {
      html = `${eyebrow}${title}<p>Ausgelassen. Macht nichts, heute geht es weiter.</p>`;
    } else {
      html = `${eyebrow}${title}<p>${esc(sub)}</p><p class="muted">Kommt am ${DAYS_LONG[n.dow]}.</p>`;
    }
  }
  pop.innerHTML = `<span class="pop-arrow"></span>${html}`;
  const pw = Math.min(300, W - 24);
  const left = Math.max(12, Math.min(W - pw - 12, p.x - pw / 2));
  pop.style.cssText = `left:${left}px;top:${p.y + p.size / 2 + 14}px;width:${pw}px`;
  pop.querySelector('.pop-arrow').style.left = `${p.x - left - 9}px`;
  pop.classList.remove('hidden');
  pop.onclick = (e) => e.stopPropagation();
  pop.querySelector('#go')?.addEventListener('click', () => start(n.kind, 10));
  pop.querySelector('#go5')?.addEventListener('click', () => start('recall', 5));
  const r = pop.getBoundingClientRect();
  if (r.bottom > innerHeight - 90) window.scrollBy({ top: r.bottom - innerHeight + 110, behavior: 'smooth' });
}

function start(kind, min) {
  if (kind === 'recall') return dueCards().length + newToday().length ? startRecall(min) : toast('Gerade nichts fällig');
  if (kind === 'werkstatt') return startWerkstatt();
  if (kind === 'grammatik') return startGrammatik();
  location.hash = '#/sprechen';
}

function grammatikSub() {
  const fresh = newGrammarToday();
  const due = dueGrammar().length;
  return [fresh ? `Neu: ${fresh.front.match(/<b>(.*?)<\/b>/i)?.[1] ?? 'ein Muster'}` : '', due ? `${due} wiederholen` : '', 'eigener Satz'].filter(Boolean).join(' · ');
}

function syncLine(st) {
  if (st.state === 'signedOut') return `<a class="pill" href="#/konto">Anmelden, um deine Karten zu laden</a>`;
  const when = st.lastSync ? new Date(st.lastSync).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '–';
  const lbl = { syncing: 'Gleicht ab …', error: 'Abgleich fehlgeschlagen', offline: 'Offline' }[st.state] ?? `Abgeglichen ${when}`;
  return `<button class="pill" id="sync">${lbl}</button>`;
}
