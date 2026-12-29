// Block 4 „문법 · Grammatik“ (Aron 12.12.2026): its own daily station, separate from vocabulary.
// Flow: new pattern of the day (explanation → exercises) → review of due grammar cards by tapping
// (meaning or pattern out of 3, no typing of translations) → one own sentence with a pattern.
// The own sentence is checked only for the pattern (no AI yet, Aron's choice) and goes to S.sentences,
// so Ji Yeong gives feedback on it in the next conversation, like the Werkstatt sentences.
// Explanations and exercises come from content/grammatik.json (filled later from Aron's textbook);
// without an entry the card's meaning, forms and example are shown.
import { S, save, recordReview, block } from './store.js';
import { schedule, intervalLabel, dayKey } from './scheduler.js';
import { isGrammar, grammarParts, grammarPool, koreanDeckIds, newToday, plain, checkAnswer } from './cards.js';
import { markChanged, markMeta } from './sync.js';
import { audioUrl, play, stop, textUrl } from './audio.js';
import { esc, focusTop } from './ui.js';
import { todayKey } from './content.js';
import { mountCheer } from './pip.js';

const WS_ROW = 'seoul-werkstatt'; // own sentences are synced with the Werkstatt sentences
const MAX_REVIEWS = 12;
let ses = null;
let content = null;

async function loadContent() {
  if (content) return content;
  try {
    const r = await fetch('content/grammatik.json');
    content = r.ok ? await r.json() : { patterns: {} };
  } catch {
    content = { patterns: {} };
  }
  return content;
}
const entryFor = (pattern) => content?.patterns?.[pattern] ?? null;

// ---------- Which cards ----------
function grammarCards() {
  const decks = koreanDeckIds();
  return Object.values(S.cards).filter((c) => decks.has(c.deckId) && !c.suspended && !c.activeOf && isGrammar(c) && grammarParts(c));
}
/** Patterns he has met already (not new any more), for the grammar round in the Werkstatt. */
export const learnedGrammar = () => grammarCards().filter((c) => c.state !== 'new');
export const grammarContent = () => loadContent();
export function dueGrammar(now = Date.now()) {
  return grammarCards().filter((c) => c.state !== 'new' && c.due <= now).sort((a, b) => a.due - b.due);
}
const MAX_NEW = 2; // Aron 12.12.2026: with a backlog (a missed day) two new patterns per day, never more
/**
 * Today's new patterns, oldest first; fixed for the day once picked (blocks[day].grammatik.newIds, older days: newId).
 * From today's „Lernen“ deck: one, or two if more are waiting there (backlog of a missed day).
 * Without a „Lernen“ deck: the next new card of the grammar decks (02 → 11 → 16 → 19).
 */
export function newGrammarList() {
  const b = S.blocks?.[todayKey()]?.grammatik;
  const ids = b?.newIds ?? (b?.newId ? [b.newId] : null);
  if (ids) return ids.map((id) => S.cards[id]).filter((c) => c && c.state === 'new');
  const fromPlan = newToday().filter((c) => isGrammar(c) && grammarParts(c));
  if (fromPlan.length) return fromPlan.slice(0, MAX_NEW);
  const name = (c) => S.nodes[c.deckId]?.name ?? '';
  return grammarCards().filter((c) => c.state === 'new').sort((a, b) => name(a).localeCompare(name(b), 'de', { numeric: true }) || a.createdAt - b.createdAt).slice(0, 1);
}
export const newGrammarToday = () => newGrammarList()[0] ?? null;

export function startGrammatik() {
  const queue = newGrammarList();
  const fresh = queue.shift() ?? null;
  const due = dueGrammar().slice(0, MAX_REVIEWS);
  ses = { fresh, queue, nNew: (fresh ? 1 : 0) + queue.length, due, idx: 0, step: fresh ? 'intro' : due.length ? 'review' : 'write', ex: 0, task: null, wrong: [], done: 0, written: false, ended: false };
  if (fresh) {
    const b = block(todayKey(), 'grammatik');
    b.newIds ??= [fresh, ...queue].map((c) => c.id);
    b.newId ??= fresh.id;
  }
  if (location.hash === '#/grammatik') window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = '#/grammatik';
}

export async function renderGrammatik(root) {
  if (!ses) return void (location.hash = '#/');
  await loadContent();
  stop();
  window.scrollTo(0, 0);
  if (ses.step === 'intro') return intro(root);
  if (ses.step === 'ex') return exercise(root);
  if (ses.step === 'review') return review(root);
  if (ses.step === 'write') return write(root);
  return summary(root);
}

const header = (sub) => `
  <header class="bar">
    <a class="back" href="#/" aria-label="Zurück">‹</a>
    <div class="bar-title"><span class="ko">문법</span> Grammatik</div>
    <div class="bar-meta">${esc(sub ?? '')}</div>
  </header>`;

const next = (root, step) => ((ses.step = step), renderGrammatik(root));

// ---------- 1. New pattern: what it does ----------
function intro(root) {
  const c = ses.fresh;
  const g = grammarParts(c);
  const e = entryFor(g.pattern);
  const examples = [{ ko: g.example, de: g.translation }, ...(e?.beispiele ?? [])]
    .filter((x, i, all) => all.findIndex((y) => y.ko.replace(/\s/g, '') === x.ko.replace(/\s/g, '')) === i);
  const nr = ses.nNew - ses.queue.length;
  root.innerHTML = `${header(ses.nNew > 1 ? `Neu ${nr}/${ses.nNew}` : 'Neu')}
    <main class="recall gram">
      <p class="gram-tag">Neues Muster${ses.nNew > 1 ? ` ${nr} von ${ses.nNew}${nr === 1 ? ' · nachgeholt' : ''}` : ''}</p>
      <div class="card-face ko gram-head">${esc(g.pattern)}</div>
      <p class="gram-meaning">${esc(g.meaning)}</p>
      <section class="gram-box">
        <h4>Was das Muster macht</h4>
        ${e?.erklaerung ? `<p>${esc(e.erklaerung).replace(/\n/g, '<br>')}</p>` : `<p class="muted">Ausführliche Erklärung folgt (aus deinem Lehrbuch). Bis dahin: Bedeutung oben, Formen und Beispiel unten.</p>`}
      </section>
      ${g.forms || e?.formen ? `<section class="gram-box"><h4>So wird es gebildet</h4><p class="gram-forms">${esc(e?.formen ?? g.forms)}</p></section>` : ''}
      <section class="gram-box">
        <h4>Beispiel${examples.length > 1 ? 'e' : ''}</h4>
        ${examples.map((x, i) => `<div class="gram-ex"><button class="icon-btn small" data-say="${i}" aria-label="Anhören">▶︎</button><div><div class="ko">${esc(x.ko)}</div>${x.de ? `<div class="muted">${esc(x.de)}</div>` : ''}</div></div>`).join('')}
      </section>
      ${e?.hinweis ? `<p class="small">${esc(e.hinweis)}</p>` : ''}
      <button class="btn primary wide" id="go">${(e?.uebungen ?? []).length ? `Üben (${e.uebungen.length})` : 'Weiter'}</button>
    </main>`;
  const urls = examples.map((x, i) => (i === 0 ? audioUrl(c) : null) ?? textUrl(x.ko));
  root.querySelectorAll('[data-say]').forEach((b) => {
    const u = urls[Number(b.dataset.say)];
    if (!u) b.style.visibility = 'hidden'; // keep the sentences aligned
    else b.addEventListener('click', () => play(u));
  });
  if (urls[0]) play(urls[0]);
  root.querySelector('#go').addEventListener('click', () => {
    ses.ex = 0;
    if ((e?.uebungen ?? []).length) next(root, 'ex');
    else learned(root);
  });
}

/** The new card counts as learned once: it gets its first rating and enters the review cycle. */
function learned(root) {
  rateCard(ses.fresh, 3);
  ses.fresh = ses.queue.shift() ?? null;
  ses.ex = 0;
  if (ses.fresh) return next(root, 'intro');
  next(root, ses.due.length ? 'review' : 'write');
}

// ---------- 2. Exercises of the new pattern (from the textbook, later) ----------
const norm = (s) => plain(s).replace(/[.,!?~…\s]/g, '');

function exercise(root) {
  const g = grammarParts(ses.fresh);
  const list = entryFor(g.pattern)?.uebungen ?? [];
  const x = list[ses.ex];
  if (!x) return learned(root);
  const n = `${ses.ex + 1}/${list.length}`;
  const goOn = () => ((ses.ex += 1), renderGrammatik(root));
  const frame = (task, body) => {
    root.innerHTML = `${header(n)}
      <main class="recall gram">
        <p class="gram-tag">Übung · ${esc(g.pattern)}</p>
        <p class="hint">${esc(task)}</p>
        ${body}
      </main>`;
  };
  const solution = (ok, extra = '') => `
    <div class="card-back gram-sol">${ok === null ? '' : `<p class="gram-verdict ${ok ? 'ok' : 'off'}">${ok ? 'Richtig.' : 'So ist es richtig:'}</p>`}<div class="ko">${esc(x.loesung ?? x.answer ?? '')}</div>${x.de ? `<div><i>${esc(x.de)}</i></div>` : ''}${extra}</div>
    <button class="btn primary wide" id="next">Weiter</button>`;
  const showSolution = (ok) => {
    root.querySelector('#ans').innerHTML = solution(ok);
    const u = textUrl(x.loesung ?? x.answer ?? '');
    if (u) play(u);
    root.querySelector('#next').addEventListener('click', goOn);
  };

  if (x.type === 'choice') {
    // { type, aufgabe?, ko: "… ___ …", options: [...], answer, loesung?, de? }
    const opts = [...x.options].sort(() => Math.random() - 0.5);
    frame(x.aufgabe ?? 'Was passt in die Lücke?', `
      <div class="card-face ko gram-ko">${esc(x.ko)}</div>
      <div class="gram-opts ko">${opts.map((o, i) => `<button class="gram-opt" data-o="${i}">${esc(o)}</button>`).join('')}</div>
      <div id="ans"></div>`);
    root.querySelectorAll('.gram-opt').forEach((b) => b.addEventListener('click', () => {
      const pick = opts[Number(b.dataset.o)];
      root.querySelectorAll('.gram-opt').forEach((y) => {
        const o = opts[Number(y.dataset.o)];
        y.disabled = true;
        y.classList.add(o === x.answer ? 'right' : o === pick ? 'wrong' : 'dim');
      });
      x.loesung ??= x.ko.replace('___', x.answer);
      showSolution(pick === x.answer);
    }));
  } else if (x.type === 'gap') {
    // { type, aufgabe?, ko: "… ___ …", answer, tipp?, de? } – one short word or ending, not a translation
    frame(x.aufgabe ?? 'Ergänze die Lücke.', `
      <div class="card-face ko gram-ko">${esc(x.ko)}</div>
      ${x.tipp ? `<p class="small">Tipp: ${esc(x.tipp)}</p>` : ''}
      <form id="f" class="answer" autocomplete="off">
        <input id="t" class="input" lang="ko" placeholder="한국어로 …" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" />
        <button class="btn primary" type="submit">Prüfen</button>
      </form>
      <div id="ans"></div>`);
    const inp = root.querySelector('#t');
    setTimeout(() => focusTop(inp), 50);
    root.querySelector('#f').addEventListener('submit', (ev) => {
      ev.preventDefault();
      root.querySelector('#f').remove();
      x.loesung ??= x.ko.replace('___', x.answer);
      showSolution(norm(inp.value) === norm(x.answer) || checkAnswer(inp.value, x.answer) === 'match');
    });
  } else if (x.type === 'order') {
    // { type, aufgabe?, parts: [in the right order], de? } – tap the pieces into a sentence
    const pool = x.parts.map((p, i) => ({ p, i })).sort(() => Math.random() - 0.5);
    const built = [];
    frame(x.aufgabe ?? 'Bring die Teile in die richtige Reihenfolge.', `
      ${x.de ? `<div class="card-face gram-de">${esc(x.de)}</div>` : ''}
      <div class="gram-built ko" id="built"></div>
      <div class="gram-tiles ko" id="tiles"></div>
      <div id="ans"></div>`);
    const draw = () => {
      root.querySelector('#built').innerHTML = built.map((t, k) => `<button class="gram-tile on" data-k="${k}">${esc(t.p)}</button>`).join('') || '<span class="muted">Tippe die Teile an</span>';
      root.querySelector('#tiles').innerHTML = pool.map((t, k) => `<button class="gram-tile" data-p="${k}">${esc(t.p)}</button>`).join('');
      root.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => {
        built.push(pool.splice(Number(b.dataset.p), 1)[0]);
        draw();
        if (!pool.length) {
          x.loesung ??= x.parts.join(' ');
          showSolution(built.every((t, k) => t.i === k));
        }
      }));
      root.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => {
        if (!pool.length) return;
        pool.push(built.splice(Number(b.dataset.k), 1)[0]);
        draw();
      }));
    };
    draw();
  } else if (x.type === 'dialog') {
    // { type, aufgabe?, a: "가 …", hinweis?: "Stichwörter", options: [3 answers of 나], answer, de? }
    // Like the textbook's „대화를 완성하십시오“, but you pick the fitting answer instead of typing it.
    const opts = [...x.options].sort(() => Math.random() - 0.5);
    frame(x.aufgabe ?? 'Welche Antwort passt mit dem Muster?', `
      <div class="gram-chat"><span class="gram-who">가</span><p class="ko">${esc(x.a)}</p></div>
      ${x.hinweis ? `<p class="small">Stichwörter: <span class="ko">${esc(x.hinweis)}</span></p>` : ''}
      <div class="gram-opts ko">${opts.map((o, i) => `<button class="gram-opt" data-o="${i}"><span class="gram-who">나</span> ${esc(o)}</button>`).join('')}</div>
      <div id="ans"></div>`);
    root.querySelectorAll('.gram-opt').forEach((b) => b.addEventListener('click', () => {
      const pick = opts[Number(b.dataset.o)];
      root.querySelectorAll('.gram-opt').forEach((y) => {
        const o = opts[Number(y.dataset.o)];
        y.disabled = true;
        y.classList.add(o === x.answer ? 'right' : o === pick ? 'wrong' : 'dim');
      });
      x.loesung ??= x.answer;
      showSolution(pick === x.answer);
    }));
  } else {
    // „transform“ and anything else from the book: do it in your head or on paper, then compare
    // { type: "transform", aufgabe, ko, loesung, de? }
    frame(x.aufgabe ?? 'Bilde den Satz, dann vergleiche.', `
      <div class="card-face ko gram-ko">${esc(x.ko ?? '')}</div>
      <div id="ans"><button class="btn primary wide" id="show">Lösung zeigen</button></div>`);
    root.querySelector('#show').addEventListener('click', () => showSolution(null));
  }
}

// ---------- 3. Review: tap instead of typing ----------
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
function task(c) {
  const g = grammarParts(c);
  const others = shuffle(grammarPool().filter((x) => x.pattern !== g.pattern && x.meaning !== g.meaning)).slice(0, 2);
  const kind = others.length < 2 ? 'none' : g.translation && Math.random() < 0.5 ? 'pattern' : 'meaning';
  const key = kind === 'pattern' ? 'pattern' : 'meaning';
  return { kind, g, options: shuffle([g[key], ...others.map((o) => o[key])]), right: g[key], picked: null };
}

function review(root) {
  const c = ses.due[ses.idx];
  if (!c) return next(root, 'write');
  ses.task ??= task(c);
  const { kind, g, options, right, picked } = ses.task;
  const url = audioUrl(c);
  const answered = picked !== null;
  const ok = picked === right;
  const ask = kind === 'pattern'
    ? `<p class="hint">Welches Muster passt?</p><div class="card-face gram-de">${esc(g.translation)}</div>`
    : `<p class="hint">${kind === 'none' ? 'Was drückt das Muster aus? Erst denken, dann aufdecken.' : 'Was drückt das Muster hier aus?'}</p>
       <div class="card-face ko gram-ko"><span class="gram-pat">${esc(g.pattern)}</span>${esc(g.example)}</div>`;
  const opts = kind === 'none' ? (answered ? '' : `<button class="btn primary" id="show">Aufdecken</button>`) : `
    <div class="gram-opts ${kind === 'pattern' ? 'ko' : ''}">
      ${options.map((o, i) => `<button class="gram-opt ${answered ? (o === right ? 'right' : o === picked ? 'wrong' : 'dim') : ''}" data-o="${i}" ${answered ? 'disabled' : ''}>${esc(o)}</button>`).join('')}
    </div>
    ${answered ? '' : `<button class="btn ghost" id="dunno">Weiß ich nicht</button>`}`;
  const labels = [1, 2, 3, 4].map((r) => intervalLabel(schedule(c, r, S.settings)));
  const suggest = kind === 'none' ? 0 : ok ? 3 : 1;
  const sol = answered ? `
    <p class="yours ${kind === 'none' ? '' : ok ? 'ok' : 'off'}">${kind === 'none' ? '' : ok ? '<em>Richtig.</em>' : '<em>Nicht ganz. So ist es:</em>'}</p>
    <div class="card-back gram-sol">
      <div class="ko"><b>${esc(g.pattern)}</b> · ${esc(g.example)}</div>
      <div><b>${esc(g.meaning)}</b></div>
      ${g.translation ? `<div><i>${esc(g.translation)}</i></div>` : ''}
      ${g.forms ? `<div class="gram-forms">${esc(g.forms)}</div>` : ''}
      ${entryFor(g.pattern)?.erklaerung ? `<details><summary>Erklärung</summary><p>${esc(entryFor(g.pattern).erklaerung)}</p></details>` : ''}
    </div>
    ${url ? `<button class="icon-btn" id="again">▶︎ Satz hören</button>` : ''}
    <div class="rates">
      ${[['Schlecht', 1], ['Geht so', 2], ['Gut', 3], ['Sehr gut', 4]]
        .map(([l, r]) => `<button class="rate r${r} ${suggest === r ? 'suggest' : ''}" data-rate="${r}"><b>${labels[r - 1]}</b><small>${l}</small></button>`)
        .join('')}
    </div>` : '';
  root.innerHTML = `${header(`${ses.idx + 1}/${ses.due.length}`)}
    <main class="recall gram">
      <p class="gram-tag">Wiederholen</p>
      ${ask}${opts}${sol}
    </main>`;
  const pick = (v) => {
    ses.task.picked = v;
    if (v !== right) ses.wrong.push(c.id);
    review(root);
    if (url) play(url);
  };
  root.querySelectorAll('.gram-opt').forEach((b) => b.addEventListener('click', () => pick(options[Number(b.dataset.o)])));
  root.querySelector('#dunno')?.addEventListener('click', () => pick(''));
  root.querySelector('#show')?.addEventListener('click', () => pick(right));
  root.querySelector('#again')?.addEventListener('click', () => play(url));
  root.querySelectorAll('[data-rate]').forEach((b) => b.addEventListener('click', () => {
    rateCard(c, Number(b.dataset.rate));
    ses.idx += 1;
    ses.task = null;
    renderGrammatik(root);
  }));
}

function rateCard(card, r) {
  const c = S.cards[card.id] ?? card; // the live object, see recall.js (bug 11.12.2026)
  const wasNew = c.state === 'new';
  const plan = schedule(c, r, S.settings);
  Object.assign(c, plan, { updatedAt: Date.now() });
  recordReview(c, wasNew, plan.state === 'review', r);
  block(todayKey(), 'grammatik').reviews += 1;
  markChanged(c.id, dayKey());
  ses.done += 1;
  save();
}

// ---------- 4. Own sentence with a pattern ----------
/** Korean pieces of a pattern that must show up in a sentence: „-(으)ㄹ 만하다“ → [만하, 만해, 만했]. */
export function patternCores(pattern) {
  const words = pattern.replace(/\([^)]*\)/g, '').replace(/^[-~]/, '').split(/\s+/);
  const cores = new Set();
  const addVerb = (w) => {
    cores.add(w);
    if (w.length > 1 && w.endsWith('다')) {
      const stem = w.slice(0, -1);
      cores.add(stem);
      if (stem.endsWith('하')) ['해', '했', '한'].forEach((x) => cores.add(stem.slice(0, -1) + x));
    }
  };
  const pure = [];
  for (const w of words) {
    const alts = w.split('/').map((a) => a.replace(/[^가-힣]/g, '')).filter(Boolean);
    if (alts.length) pure.push(alts[alts.length - 1]);
    for (const a of alts) {
      addVerb(a);
      if (a.length >= 3) cores.add(a.slice(1)); // 었더라면 → 더라면 (했더라면 also counts)
    }
  }
  addVerb(pure.join('')); // ㄹ까 봐 → 까봐
  return [...cores].filter((x) => x.length >= 2 && x !== '하다' && x !== '하');
}
const hasPattern = (text, pattern) => {
  const t = text.replace(/\s+/g, '');
  const cores = patternCores(pattern);
  return cores.length ? cores.some((k) => t.includes(k.replace(/\s+/g, ''))) : null;
};

function sentencePattern() {
  const id = block(todayKey(), 'grammatik').newId;
  const pick = (id && S.cards[id]) || (ses.wrong[0] && S.cards[ses.wrong[0]]) || ses.due[0];
  if (pick) return pick;
  const learned = grammarCards().filter((c) => c.state !== 'new');
  return learned[Math.floor(Math.random() * learned.length)] ?? null;
}

function write(root) {
  const c = ses.sentenceCard ??= sentencePattern();
  if (!c) return next(root, 'summary');
  const g = grammarParts(c);
  root.innerHTML = `${header('Eigener Satz')}
    <main class="recall gram">
      <p class="gram-tag">Eigener Satz</p>
      <p class="hint">Schreib einen eigenen Satz mit diesem Muster, über dein Leben: Klettern, Labor, deine Freundin, die Reise.</p>
      <div class="gram-mini"><b class="ko">${esc(g.pattern)}</b><span>${esc(g.meaning)}</span></div>
      <form id="f" class="answer" autocomplete="off">
        <textarea id="t" class="input ta" lang="ko" rows="3" placeholder="한국어로 …"></textarea>
        <button class="btn primary" type="submit">Prüfen</button>
        <button class="btn ghost" type="button" id="skip">Heute überspringen</button>
      </form>
      <div id="ans"></div>
    </main>`;
  const inp = root.querySelector('#t');
  setTimeout(() => focusTop(inp), 50);
  root.querySelector('#skip').addEventListener('click', () => next(root, 'summary'));
  root.querySelector('#f').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const text = inp.value.trim();
    if (!text) return;
    const found = hasPattern(text, g.pattern);
    (S.sentences ??= []).push({ day: todayKey(), stage: null, word: g.pattern, kind: 'grammatik', text, feedback: null });
    markMeta(WS_ROW);
    save();
    ses.written = true;
    inp.disabled = true;
    root.querySelector('#f').querySelectorAll('button').forEach((b) => b.remove());
    root.querySelector('#ans').innerHTML = `
      <p class="yours ${found === false ? 'near' : 'ok'}"><em>${found === false
        ? `Ich finde ${esc(g.pattern)} nicht im Satz. Absichtlich? Vergleich mit dem Beispiel.`
        : 'Muster ist drin. Ob der Rest stimmt, sagt dir Ji Yeong im nächsten Gespräch.'}</em></p>
      <div class="card-back gram-sol"><div class="muted small">Zum Vergleich</div><div class="ko">${esc(g.example)}</div>${g.translation ? `<div><i>${esc(g.translation)}</i></div>` : ''}${g.forms ? `<div class="gram-forms">${esc(g.forms)}</div>` : ''}</div>
      <div class="row"><button class="btn ghost" id="again">Noch ein Satz</button><button class="btn primary" id="end">Fertig</button></div>`;
    root.querySelector('#again').addEventListener('click', () => write(root));
    root.querySelector('#end').addEventListener('click', () => next(root, 'summary'));
  });
}

// ---------- 5. Done ----------
function summary(root) {
  const b = block(todayKey(), 'grammatik');
  if (!ses.saved) {
    b.done = true;
    ses.saved = true;
    save();
  }
  const left = dueGrammar().length;
  root.innerHTML = `${header('')}
    <main class="recall center">
      <div class="pip-slot"></div>
      <p class="big">Grammatik geschafft</p>
      <p class="small">${[ses.nNew ? `${ses.nNew} ${ses.nNew > 1 ? 'neue Muster' : 'neues Muster'}` : '', ses.done - ses.nNew > 0 ? `${ses.done - ses.nNew} wiederholt` : '', ses.written ? 'eigener Satz für Ji Yeong' : ''].filter(Boolean).join(' · ') || 'Für heute erledigt'}</p>
      ${left ? `<p class="small">Noch ${left} fällig, die kommen morgen dran.</p>` : ''}
      <a class="btn primary" href="#/">Zurück zu Heute</a>
    </main>`;
  mountCheer(root);
}
