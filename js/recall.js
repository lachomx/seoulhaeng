// Block 1 „복습 · Abrufen“: due cards with an answer field. First type (or think) the answer, then reveal, then rate.
// Retrieval before reveal (P1: R28, R55); same scheduler as „Lernen“, so intervals stay in step.
import { S, save, recordReview, block } from './store.js';
import { schedule, intervalLabel, dayKey, MIN } from './scheduler.js';
import { vocabDue as dueCards, vocabNew as newToday, isLearning, checkAnswer, HANGUL, plain, side } from './cards.js';
import { markChanged } from './sync.js';
import { audioUrl, play, stop } from './audio.js';
import { esc, focusTop } from './ui.js';
import { todayKey } from './content.js';
import { mountCheer } from './pip.js';

let ses = null;
let waitTimer = null;
let tick = null;

export function startRecall(minutes) {
  // vocabulary only: reviews first, then today's new cards from the daily plan (grammar = own station, grammatik.js)
  const queue = [...dueCards(), ...newToday()].map((c) => c.id);
  ses = { minutes, start: Date.now(), queue, learning: [], current: null, revealed: false, typed: '', verdict: null, done: 0, ratings: { 1: 0, 2: 0, 3: 0, 4: 0 }, ended: false };
  if (location.hash === '#/abrufen') window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = '#/abrufen';
}

const elapsed = () => Date.now() - ses.start;
const timeUp = () => elapsed() >= ses.minutes * MIN;

function nextCard() {
  const now = Date.now();
  const learnDue = ses.learning.map((id) => S.cards[id]).filter((c) => c && c.due <= now).sort((a, b) => a.due - b.due);
  if (learnDue.length) return learnDue[0];
  while (ses.queue.length) {
    const c = S.cards[ses.queue[0]];
    if (c && !c.suspended && c.due <= now) return c;
    ses.queue.shift(); // changed meanwhile (e.g. rated in „Lernen“)
  }
  return null;
}
const nextWaiting = () => ses.learning.map((id) => S.cards[id]).filter(Boolean).sort((a, b) => a.due - b.due)[0] ?? null;

export function renderRecall(root) {
  clearInterval(waitTimer);
  clearInterval(tick);
  if (!ses) {
    location.hash = '#/';
    return;
  }
  if (!ses.current && !ses.ended) {
    if (timeUp()) ses.ended = true;
    else {
      ses.current = nextCard();
      ses.revealed = false;
      ses.typed = '';
      ses.verdict = null;
      if (!ses.current) {
        const w = nextWaiting();
        if (w && w.due - Date.now() < ses.minutes * MIN - elapsed()) return renderWait(root, w);
        ses.ended = true;
      }
    }
  }
  if (ses.ended) return renderSummary(root);
  renderCard(root);
}

function header() {
  const pct = Math.min(100, (elapsed() / (ses.minutes * MIN)) * 100);
  const left = Math.max(0, Math.ceil((ses.minutes * MIN - elapsed()) / MIN));
  return `
    <header class="bar">
      <a class="back" href="#/" aria-label="Zurück">‹</a>
      <div class="bar-title"><span class="ko">복습</span> Abrufen</div>
      <div class="bar-meta" id="left">${left} Min</div>
    </header>
    <div class="progress"><span id="prog" style="width:${pct}%"></span></div>`;
}

function startTick() {
  tick = setInterval(() => {
    const p = document.getElementById('prog');
    const l = document.getElementById('left');
    if (!p) return clearInterval(tick);
    p.style.width = Math.min(100, (elapsed() / (ses.minutes * MIN)) * 100) + '%';
    l.textContent = Math.max(0, Math.ceil((ses.minutes * MIN - elapsed()) / MIN)) + ' Min';
  }, 5000);
}

function renderCard(root) {
  const c = ses.current;
  const koFront = HANGUL.test(plain(c.front));
  const url = audioUrl(c);
  const prompt = koFront ? 'Was heißt das?' : 'Wie sagst du das auf Koreanisch?';
  const tag = c.state === 'new' ? 'Neue Karte' : isLearning(c) ? 'Nochmal' : 'Wiederholung';
  const deck = String(S.nodes[c.origin]?.name ?? S.nodes[c.deckId]?.name ?? '').replace(/^\s*\d+[.\s]*/, '');
  window.scrollTo(0, 0);
  root.innerHTML = `
    ${header()}
    <main class="recall">
      <p class="hint">${tag}${deck ? ` · ${esc(deck)}` : ''} · ${prompt}</p>
      <div class="card-face vk-side ${koFront ? 'ko' : ''}">${side(c.front)}</div>
      ${koFront && url ? `<button class="icon-btn" id="hear" aria-label="Anhören">▶︎ Anhören</button>` : ''}
      ${ses.revealed ? revealed(c, koFront, url) : `
        <form id="ans" class="answer" autocomplete="off">
          <input id="typed" class="input" ${koFront ? 'lang="de"' : 'lang="ko"'} placeholder="${koFront ? 'Bedeutung auf Deutsch' : '한국어로 …'}" value="${esc(ses.typed)}" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" />
          <button class="btn primary" type="submit">Aufdecken</button>
          <button class="btn ghost" type="button" id="skip">Weiß ich nicht</button>
          <p class="small">Tipp: Antwort leise sprechen und dann aufdecken geht auch.</p>
        </form>`}
    </main>`;
  startTick();
  root.querySelector('#hear')?.addEventListener('click', () => play(url));
  if (!ses.revealed) {
    const inp = root.querySelector('#typed');
    setTimeout(() => focusTop(inp), 50);
    const reveal = (typed) => {
      ses.typed = typed;
      ses.verdict = checkAnswer(typed, c.back);
      ses.revealed = true;
      renderRecall(root);
      const u = audioUrl(c);
      if (u) play(u);
    };
    root.querySelector('#ans').addEventListener('submit', (e) => (e.preventDefault(), reveal(inp.value)));
    root.querySelector('#skip').addEventListener('click', () => reveal(''));
  } else {
    root.querySelectorAll('[data-rate]').forEach((b) => b.addEventListener('click', () => rate(Number(b.dataset.rate), root)));
    root.querySelector('#again')?.addEventListener('click', () => play(url));
  }
}

const VERDICT = {
  match: ['ok', 'Stimmt.'],
  close: ['near', 'Fast. Vergleich genau.'],
  miss: ['off', 'Anders als auf der Karte. Vergleich selbst: Synonyme zählen.'],
  empty: ['', ''],
};

function revealed(c, koFront, url) {
  const [cls, text] = VERDICT[ses.verdict] ?? VERDICT.empty;
  const s = S.settings;
  const labels = [1, 2, 3, 4].map((r) => intervalLabel(schedule(c, r, s)));
  const suggest = ses.verdict === 'match' ? 3 : ses.verdict === 'close' ? 2 : ses.verdict === 'miss' || ses.verdict === 'empty' ? 1 : 0;
  return `
    <div class="card-back vk-side ${!koFront ? 'ko' : ''}">${side(c.back)}</div>
    ${!koFront && url ? `<button class="icon-btn" id="again" aria-label="Nochmal anhören">▶︎ Nochmal hören</button>` : ''}
    ${ses.typed ? `<p class="yours ${cls}"><span>Deine Antwort:</span> ${esc(ses.typed)}${text ? ` <em>${text}</em>` : ''}</p>` : ''}
    <div class="rates">
      ${[['Schlecht', 1], ['Geht so', 2], ['Gut', 3], ['Sehr gut', 4]]
        .map(([l, r]) => `<button class="rate r${r} ${suggest === r ? 'suggest' : ''}" data-rate="${r}"><b>${labels[r - 1]}</b><small>${l}</small></button>`)
        .join('')}
    </div>`;
}

function rate(r, root) {
  if (!ses.current) return;
  // A sync while the card was on screen may have replaced the card object in S.cards; rate the live one,
  // otherwise the rating lands on a stale copy and the card comes straight back (bug 11.12.2026).
  const c = S.cards[ses.current.id] ?? ses.current;
  stop();
  const wasNew = c.state === 'new';
  const plan = schedule(c, r, S.settings);
  const now = Date.now();
  Object.assign(c, plan, { updatedAt: now });
  recordReview(c, wasNew, plan.state === 'review', r);
  const day = dayKey();
  const b = block(todayKey(), 'recall'); // same day key as Werkstatt/Sprechen (matters only with ?datum=)
  b.reviews += 1;
  markChanged(c.id, day);
  ses.ratings[r] += 1;
  ses.done += 1;
  ses.queue = ses.queue.filter((id) => id !== c.id);
  if (isLearning(c)) {
    if (!ses.learning.includes(c.id)) ses.learning.push(c.id);
  } else ses.learning = ses.learning.filter((id) => id !== c.id);
  ses.current = null;
  save();
  renderRecall(root);
}

function renderWait(root, w) {
  root.innerHTML = `${header()}
    <main class="recall center">
      <p class="hint">Nächste Karte in</p>
      <div class="wait-big" id="cd"></div>
      <p class="small">Es geht dann von selbst weiter.</p>
      <button class="btn ghost" id="stop">Für heute beenden</button>
    </main>`;
  startTick();
  root.querySelector('#stop').addEventListener('click', () => ((ses.ended = true), renderRecall(root)));
  // countdown like in the Claude app; it also ends the wait, so a sleeping phone picks up at once when it wakes
  const count = () => {
    const el = document.getElementById('cd');
    if (!el) return clearInterval(waitTimer);
    const s = Math.max(0, Math.ceil((w.due - Date.now()) / 1000));
    el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (s <= 0) renderRecall(root);
  };
  count();
  waitTimer = setInterval(count, 1000);
}

function renderSummary(root) {
  const b = block(todayKey(), 'recall');
  const mins = Math.max(1, Math.round(elapsed() / MIN));
  if (!ses.saved) {
    b.minutes += mins;
    if (b.minutes >= 5 || !dueCards().length) b.done = true;
    ses.saved = true;
    save();
  }
  const left = dueCards().length;
  const rt = ses.ratings;
  root.innerHTML = `
    <header class="bar"><a class="back" href="#/" aria-label="Zurück">‹</a><div class="bar-title"><span class="ko">복습</span> Abrufen</div><div class="bar-meta"></div></header>
    <main class="recall center">
      ${b.done ? '<div class="pip-slot"></div>' : '<div class="stamp">…</div>'}
      <p class="big">${ses.done} Karten in ${mins} Min</p>
      <p class="small">Schlecht ${rt[1]} · Geht so ${rt[2]} · Gut ${rt[3]} · Sehr gut ${rt[4]}</p>
      <p class="small">${left ? `Noch ${left} fällig. Die laufen nicht weg.` : 'Alles Fällige ist erledigt.'}</p>
      <div class="row">
        ${left ? `<button class="btn ghost" id="more">Noch 5 Minuten</button>` : ''}
        <a class="btn primary" href="#/">Zurück zu Heute</a>
      </div>
    </main>`;
  root.querySelector('#more')?.addEventListener('click', () => startRecall(5));
  mountCheer(root);
}

export const recallActive = () => !!ses;
