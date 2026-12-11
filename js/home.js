// Start page „오늘“: the day's three blocks of 10 minutes, plus the 5-minute minimum version (P10: R61–R63).
import { S, block, isTest } from './store.js';
import { dayKey } from './scheduler.js';
import { dueCards, newToday, koreanDeckIds } from './cards.js';
import { startRecall } from './recall.js';
import { startWerkstatt } from './werkstatt.js';
import { currentStage, stepsFor, EXERCISES, todayKey, today } from './content.js';
import { getStatus, syncNow } from './sync.js';
import { week, weekCount, GOAL, anchors, reviewDone, stamps } from './reise.js';
import { esc } from './ui.js';

const WEEK = {
  1: ['월요일', 'Neue Etappe beginnt'],
  2: ['화요일', 'Wörter der Etappe'],
  3: ['수요일', 'Wörter der Etappe'],
  4: ['목요일', 'Lückentexte aus deinen Fehlern'],
  5: ['금요일', 'Etappenprüfung mit Ji Yeong'],
  6: ['토요일', 'Frei: nur, wenn du Lust hast'],
  0: ['일요일', 'Frei: Ji Yeong wertet die Woche aus'],
};

export function renderHome(root) {
  const day = dayKey();
  const now = today();
  const ws = block(todayKey(), 'werkstatt');
  const sp = block(todayKey(), 'sprechen');
  const wsPlan = stepsFor(now).map(([n]) => EXERCISES[n]).join(', ');
  const [wd, focus] = WEEK[now.getDay()];
  const nNew = newToday().length;
  const due = dueCards().length + nNew;
  const hasDecks = koreanDeckIds().size > 0;
  const rec = block(day, 'recall');
  const st = getStatus();
  const wk = week(now);
  const wn = weekCount(now);
  const an = anchors();
  const anc = (k) => (an[k] ? `<span class="b-anchor">Wenn ${esc(an[k])}</span>` : '');
  const reviewDue = (now.getDay() >= 5 || now.getDay() === 0) && !reviewDone();
  const date = now.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });

  root.innerHTML = `
    <main class="home">
      <header class="hero">
        <div class="brand">서울행</div>
        <h1><span class="ko">오늘</span> · ${date}</h1>
        <p class="focus"><span class="ko">${wd}</span> ${focus}</p>
      </header>

      <section class="blocks">
        <button class="block ${rec.done ? 'done' : ''}" id="b1" ${hasDecks ? '' : 'disabled'}>
          <span class="num">1</span>
          <span class="b-body">
            <span class="b-title"><span class="ko">복습</span> Abrufen</span>
            <span class="b-sub">${hasDecks ? (due ? `${due - nNew ? `${due - nNew} fällig` : ''}${due - nNew && nNew ? ' · ' : ''}${nNew ? `${nNew} neu` : ''} · 10 Min` : 'Nichts fällig') : 'Noch keine Karten geladen'}${rec.reviews ? ` · heute ${rec.reviews} abgerufen` : ''}</span>${anc('recall')}
          </span>
          <span class="b-state">${rec.done ? '✓' : '›'}</span>
        </button>
        <button class="block ${ws.done ? 'done' : ''}" id="b2">
          <span class="num">2</span>
          <span class="b-body">
            <span class="b-title"><span class="ko">공방</span> Werkstatt</span>
            <span class="b-sub" id="b2sub">${wsPlan} · 10 Min</span>${anc('werkstatt')}
          </span>
          <span class="b-state">${ws.done ? '✓' : '›'}</span>
        </button>
        <a class="block ${sp.done ? 'done' : ''}" href="#/sprechen">
          <span class="num">3</span>
          <span class="b-body">
            <span class="b-title"><span class="ko">대화</span> Sprechen mit Ji Yeong</span>
            <span class="b-sub">${now.getDay() === 5 ? 'Etappenprüfung' : 'Rollenspiel'} in der Claude-App · 10 Min</span>${anc('sprechen')}
          </span>
          <span class="b-state">${sp.done ? '✓' : '›'}</span>
        </a>
      </section>

      <a class="trip" href="#/reise">
        <span class="weekdots small-dots">${wk.map((d) => `<span class="wd ${d.active ? 'on' : ''} ${d.today ? 'now' : ''}"><i></i>${d.label}</span>`).join('')}</span>
        <span class="trip-txt">${wn >= GOAL ? 'Wochenziel geschafft' : `${wn} von ${GOAL} Tagen`} · <span class="ko">여권</span> ${Object.keys(stamps()).length} Stempel${reviewDue ? ' · Wochenrückblick offen' : ''} ›</span>
      </a>
      ${Object.values(an).some(Boolean) ? '' : '<a class="pill hint" href="#/anker">Wann machst du welchen Block? Wenn-dann-Pläne festlegen ›</a>'}

      <button class="btn ghost wide" id="min5" ${hasDecks && due ? '' : 'disabled'}>Heute nur 5 Minuten</button>
      <p class="small center">Am Stück oder in drei Pausen, beides zählt.</p>

      <footer class="foot">
        ${isTest ? '<span class="pill">Testmodus · keine echten Daten</span>' : syncLine(st)}
      </footer>
    </main>`;

  root.querySelector('#b1')?.addEventListener('click', () => (due ? startRecall(10) : null));
  root.querySelector('#b2')?.addEventListener('click', () => startWerkstatt());
  currentStage(now).then((st) => {
    const el = root.querySelector('#b2sub');
    if (st && el) el.textContent = `Etappe ${st.nr} ${st.name}${st.preview ? ' (Vorschau)' : ''} · ${wsPlan}`;
  });
  root.querySelector('#min5')?.addEventListener('click', () => startRecall(5));
  root.querySelector('#sync')?.addEventListener('click', () => syncNow());
}

function syncLine(st) {
  if (st.state === 'signedOut') return `<a class="pill" href="#/konto">Anmelden, um deine Karten zu laden</a>`;
  const when = st.lastSync ? new Date(st.lastSync).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '–';
  const label = { syncing: 'Gleicht ab …', error: 'Abgleich fehlgeschlagen', offline: 'Offline' }[st.state] ?? `Abgeglichen ${when}`;
  return `<button class="pill" id="sync">${label}</button> <a class="pill" href="#/konto">${st.email ?? 'Konto'}</a>`;
}
