// Block 2 „공방 · Werkstatt“: new words with first-day retrieval (P3: R69), cloze with typed answers (P1, P5),
// own sentences (P4: R12, R14), word choice, listening dialogue (P8), shadowing (R25 C) and self-talk 3/2/1 (P6: R41, R42).
// Amounts and order are a proposal (Vorschlag, nicht belegt), see the plan, sections 3 and 4.
import { mountCheer } from './pip.js';
import { S, save, recordReview, block } from './store.js';
import { schedule, MIN } from './scheduler.js';
import { checkAnswer, wordCard } from './cards.js';
import { markChanged, markMeta } from './sync.js';
import { textUrl, play, stop, playSequence } from './audio.js';
import { canRecord, startRecording } from './recorder.js';
import { currentStage, stepsFor, EXERCISES, todayKey, today } from './content.js';
import { esc, focusTop } from './ui.js';
import { gramRound } from './gramrunde.js';

const WS_ROW = 'seoul-werkstatt'; // own sentences + mistakes for the Sunday task, synced as one meta row

let ses = null;
let cleanup = () => {};

export async function startWerkstatt(only) {
  const stage = await currentStage();
  if (!stage) return;
  const steps = only ? [only] : stepsFor();
  ses = { stage, steps, i: -1, start: Date.now(), results: [], ended: false };
  go('#/werkstatt');
}

function go(hash) {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
}

const elapsedMin = () => Math.round((Date.now() - ses.start) / MIN);

export function renderWerkstatt(root) {
  cleanup();
  cleanup = () => {};
  stop();
  if (!ses) {
    location.hash = '#/';
    return;
  }
  if (ses.i < 0) return overview(root);
  if (ses.i >= ses.steps.length) return summary(root);
  const [name, arg] = ses.steps[ses.i];
  const done = (result) => {
    ses.results.push({ name, arg, ...result });
    ses.i += 1;
    renderWerkstatt(root);
  };
  const frame = (title, inner, cls = 'ws') => `
    <header class="bar"><a class="back" href="#/" aria-label="Zurück">‹</a>
      <div class="bar-title"><span class="ko">공방</span> ${esc(title)}</div>
      <div class="bar-meta">${ses.i + 1}/${ses.steps.length}</div></header>
    <main class="${cls}">${inner}</main>`;
  EX[name](root, ses.stage, arg, done, frame);
}

// ---------- Overview ----------
function overview(root) {
  const st = ses.stage;
  const plan = ses.steps.map(([n, a]) => `<li>${EXERCISES[n]}${n === 'words' ? ` · Block ${a + 1}` : ''}</li>`).join('');
  const all = Object.entries(EXERCISES)
    .map(([k, v]) => `<button class="chip" data-only="${k}">${v}</button>`)
    .join('');
  root.innerHTML = `
    <header class="bar"><a class="back" href="#/" aria-label="Zurück">‹</a><div class="bar-title"><span class="ko">공방</span> Werkstatt</div><div class="bar-meta"></div></header>
    <main class="ws">
      <p class="eyebrow">Etappe ${st.nr}${st.preview ? ' · Vorschau, startet ' + new Date(st.start).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' }) : ''}</p>
      <h2><span class="ko">${esc(st.ko)}</span> · ${esc(st.name)}</h2>
      <p class="cando">Ziel der Etappe: ${esc(st.cando)}</p>
      <div class="panel"><p class="small">Heute in der Werkstatt, etwa ${ses.steps.some(([n]) => n === 'gramrep') ? 20 : 10} Minuten:</p><ol class="steps">${plan}</ol></div>
      <button class="btn primary wide" id="go">Los geht's</button>
      <details class="more"><summary>Andere Übung wählen</summary><div class="chips">${all}</div></details>
    </main>`;
  root.querySelector('#go').addEventListener('click', () => ((ses.i = 0), renderWerkstatt(root)));
  root.querySelectorAll('[data-only]').forEach((b) =>
    b.addEventListener('click', () => {
      const k = b.dataset.only;
      ses.steps = [[k, k === 'words' || k === 'workshop' ? Math.max(0, Math.min(2, today().getDay() - 1)) : undefined]];
      ses.i = 0;
      renderWerkstatt(root);
    }),
  );
}

// ---------- Summary ----------
function summary(root) {
  const day = todayKey();
  const b = block(day, 'werkstatt');
  if (!ses.saved) {
    b.minutes += Math.max(1, elapsedMin());
    b.done = true;
    (S.werkstatt ??= {})[day] = [...(S.werkstatt[day] ?? []), ...ses.results.map((r) => ({ ...r, stage: ses.stage.nr }))];
    ses.saved = true;
    save();
  }
  const lines = ses.results.map((r) => `<li>${EXERCISES[r.name]}${r.score ? ` · ${r.score}` : ''}</li>`).join('');
  root.innerHTML = `
    <header class="bar"><a class="back" href="#/" aria-label="Zurück">‹</a><div class="bar-title"><span class="ko">공방</span> Werkstatt</div><div class="bar-meta"></div></header>
    <main class="ws center">
      <div class="pip-slot"></div>
      <p class="big">Werkstatt erledigt</p>
      <ul class="plain">${lines}</ul>
      <p class="small">${Math.max(1, elapsedMin()) === 1 ? '1 Minute' : Math.max(1, elapsedMin()) + ' Minuten'}.${ses.results.some((r) => r.name === 'words') ? ' Die neuen Wörter liegen jetzt auch in „Lernen“ und kommen morgen in Block 1 wieder.' : ''}</p>
      <a class="btn primary" href="#/">Zurück zu Heute</a>
    </main>`;
  mountCheer(root);
}

// ---------- Helpers ----------
const audioBtn = (text, label = '▶︎') => (textUrl(text) ? `<button class="icon-btn" data-say="${esc(text)}" aria-label="Anhören">${label}</button>` : '');
function wireAudio(root) {
  root.querySelectorAll('[data-say]').forEach((b) => b.addEventListener('click', () => play(textUrl(b.dataset.say))));
}
const blank = (sentence, gap) => esc(sentence).replace(esc(gap), '<span class="gap">＿＿＿</span>');

/** Typed answer for a gap: exact form counts; the dictionary form or a near miss counts as „fast“. */
function judge(typed, gap, base) {
  const v = checkAnswer(typed, gap);
  if (v === 'match') return 'match';
  if (base && checkAnswer(typed, base) === 'match') return 'close';
  return v;
}

/** Rate a word card after a first-day retrieval with the scheduler of „Lernen“ (only cards that are new or still learning). */
function rateWord(card, ok) {
  card = card && (S.cards[card.id] ?? card); // live object, see rate() in recall.js
  if (!card || (card.state !== 'new' && card.state !== 'learning')) return;
  const wasNew = card.state === 'new';
  const plan = schedule(card, ok ? 3 : 1, S.settings);
  Object.assign(card, plan, { updatedAt: Date.now() });
  recordReview(card, wasNew, plan.state === 'review', ok ? 3 : 1);
  markChanged(card.id, todayKey());
}

function noteMistake(kind, wrong, right, context) {
  (S.mistakes ??= []).push({ day: todayKey(), kind, wrong, right, context, stage: ses.stage.nr });
  markMeta(WS_ROW);
}

const EX = {};

// ---------- New words: show → gap at once → second round at the end ----------
EX.words = (root, st, idx = 0, done, frame) => {
  const words = st.words[idx] ?? [];
  const queue = words.map((w, i) => ({ w, i, phase: 'show' }));
  const round2 = [];
  const result = { right1: 0, right2: 0, n: words.length };
  const cards = {};
  const step = () => {
    const item = queue.shift() ?? round2.shift();
    if (!item) {
      return done({ score: `${result.right2}/${result.n} am Ende richtig`, words: words.map((w) => w.ko) });
    }
    const { w } = item;
    if (item.phase === 'show') {
      cards[item.i] ??= wordCard(w);
      root.innerHTML = frame(EXERCISES.words, `
        <p class="eyebrow">Neues Wort ${item.i + 1} von ${words.length}</p>
        <div class="word-card">
          <div class="w-ko ko">${esc(w.ko)} ${audioBtn(w.ko)}</div>
          <div class="w-de">${esc(w.de)}</div>
          <div class="w-ex ko">${esc(w.ex)} ${audioBtn(w.ex)}</div>
          <div class="w-exde">${esc(w.exDe)}</div>
        </div>
        <button class="btn primary wide" id="next">Gemerkt, abfragen</button>`);
      wireAudio(root);
      play(textUrl(w.ko));
      root.querySelector('#next').addEventListener('click', () => (queue.unshift({ ...item, phase: 'gap1' }), step()));
      return;
    }
    // gap phases
    const first = item.phase === 'gap1';
    root.innerHTML = frame(EXERCISES.words, `
      <p class="eyebrow">${first ? 'Sofort abrufen' : 'Zweite Runde: nochmal abrufen'}</p>
      <div class="gap-sentence ko">${blank(w.ex, w.gap)}</div>
      <p class="small">${esc(w.exDe)}</p>
      <form id="f" class="answer" autocomplete="off">
        <input id="t" class="input" lang="ko" placeholder="Fehlendes Wort" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" />
        <button class="btn primary" type="submit">Prüfen</button>
      </form>
      <div id="fb"></div>`);
    const inp = root.querySelector('#t');
    setTimeout(() => focusTop(inp), 50);
    root.querySelector('#f').addEventListener('submit', (e) => {
      e.preventDefault();
      if (root.querySelector('#fb').dataset.done) return;
      const v = judge(inp.value, w.gap, w.ko);
      const ok = v === 'match' || v === 'close';
      if (first) {
        if (ok) result.right1 += 1;
        round2.push({ ...item, phase: 'gap2' });
      } else if (ok) result.right2 += 1;
      if (!ok) noteMistake('word', inp.value, w.gap, w.ex);
      rateWord(cards[item.i], ok);
      const fb = root.querySelector('#fb');
      fb.dataset.done = '1';
      fb.innerHTML = `
        <p class="yours ${ok ? 'ok' : 'off'}">${ok ? (v === 'close' ? `Fast: im Satz heißt es <b class="ko">${esc(w.gap)}</b>.` : 'Richtig.') : `Richtig ist <b class="ko">${esc(w.gap)}</b>.`}</p>
        <div class="gap-sentence ko small-ko">${esc(w.ex)} ${audioBtn(w.ex)}</div>
        <button class="btn primary wide" id="n">Weiter</button>`;
      wireAudio(root);
      play(textUrl(w.ex));
      root.querySelector('#n').addEventListener('click', step);
    });
  };
  step();
};

// ---------- Grammar round: ten tasks on the learned patterns (js/gramrunde.js) ----------
EX.gramrep = (root, st, arg, done, frame) => {
  const mine = ses;
  gramRound(root, {
    frame: (inner) => frame(EXERCISES.gramrep, inner, 'recall gram'),
    done,
    mistake: (wrong, right, context) => noteMistake('grammatik', wrong, right, context),
    alive: () => ses === mine && location.hash === '#/werkstatt' && !mine.ended,
  });
};

// ---------- Cloze over the stage dialogue ----------
EX.cloze = (root, st, mode, done, frame) => {
  let lines = st.dialog.lines;
  let gaps = st.cloze.gaps;
  let title = st.cloze.title;
  // Thursday: cloze from own mistakes of earlier days (up to 8, newest first); falls back to the dialogue
  if (mode === 'fehler') {
    const seen = new Set();
    const own = [...(S.mistakes ?? [])]
      .reverse()
      .filter((m) => m.day < todayKey() && m.context && m.context.includes(m.right) && !seen.has(m.right) && seen.add(m.right))
      .slice(0, 8);
    if (own.length >= 3) {
      lines = own.map((m) => ({ who: '', ko: m.context, de: '' }));
      gaps = own.map((m, i) => [i, m.right]);
      title = 'Aus deinen Fehlern';
    }
  }
  const used = {};
  const html = lines
    .map((l, i) => {
      let t = esc(l.ko);
      gaps.forEach(([li, g], gi) => {
        if (li !== i || used[gi]) return;
        const eg = esc(g);
        if (!t.includes(eg)) return;
        t = t.replace(eg, `<input class="gap-in" data-g="${gi}" lang="ko" style="width:${Math.max(3, g.length * 1.15 + 1)}em" autocapitalize="off" autocorrect="off" spellcheck="false" />`);
        used[gi] = true;
      });
      return `<div class="dl"><span class="who ko">${esc(l.who)}</span><span class="ko">${t}</span>${audioBtn(l.ko)}</div>`;
    })
    .join('');
  root.innerHTML = frame(EXERCISES.cloze, `
    <p class="eyebrow">${esc(title)} · ${gaps.length} Lücken</p>
    <p class="small">Tippe die fehlenden Wörter. Mit ▶︎ hörst du die Zeile, falls du hängst.</p>
    <div class="dialog">${html}</div>
    <button class="btn primary wide" id="check">Prüfen</button>`);
  wireAudio(root);
  focusTop(root.querySelector('.gap-in'));
  root.querySelector('#check').addEventListener('click', (e) => {
    const btn = e.currentTarget;
    if (btn.dataset.checked) return done({ score: btn.dataset.score });
    let right = 0;
    root.querySelectorAll('.gap-in').forEach((inp) => {
      const g = gaps[Number(inp.dataset.g)][1];
      const ok = checkAnswer(inp.value, g) === 'match';
      if (ok) right += 1;
      else noteMistake('cloze', inp.value, g, lines[gaps[Number(inp.dataset.g)][0]].ko);
      inp.classList.add(ok ? 'ok' : 'off');
      if (!ok) inp.insertAdjacentHTML('afterend', `<span class="fix ko">${esc(g)}</span>`);
      inp.disabled = true;
    });
    btn.dataset.checked = '1';
    btn.dataset.score = `${right}/${gaps.length}`;
    btn.textContent = `${right} von ${gaps.length} richtig · Weiter`;
  });
};

// ---------- Own sentences: go into the next conversation prompt ----------
EX.workshop = (root, st, idx = 0, done, frame) => {
  const pool = st.words[idx] ?? st.words[0];
  const pick = [pool[0], pool[2], pool[4]].filter(Boolean);
  root.innerHTML = frame(EXERCISES.workshop, `
    <p class="small">Schreib oder diktiere zu jedem Wort einen eigenen Satz über dein Leben: Klettern, Labor, deine Freundin, die Reise. Fehler sind erwünscht. Ji Yeong gibt dir im nächsten Gespräch Feedback.</p>
    ${pick.map((w, i) => `
      <label class="ws-item"><span class="ko w-ko small-ko">${esc(w.ko)}</span> <span class="small">${esc(w.de)}</span>
        <textarea class="input ta" lang="ko" data-i="${i}" rows="2" placeholder="한국어로 …"></textarea></label>`).join('')}
    <button class="btn primary wide" id="save">Sätze speichern</button>`);
  root.querySelector('#save').addEventListener('click', () => {
    const list = [];
    root.querySelectorAll('textarea').forEach((ta) => {
      const text = ta.value.trim();
      if (text) list.push({ day: todayKey(), stage: st.nr, word: pick[Number(ta.dataset.i)].ko, text, feedback: null });
    });
    (S.sentences ??= []).push(...list);
    markMeta(WS_ROW);
    done({ score: `${list.length} ${list.length === 1 ? "Satz" : "Sätze"}`, sentences: list.map((s) => s.text) });
  });
};

// ---------- Word choice: pick, then say the sentence aloud ----------
EX.choice = (root, st, _a, done, frame) => {
  const items = [...st.choice];
  let right = 0;
  let n = 0;
  const step = () => {
    const it = items.shift();
    if (!it) return done({ score: `${right}/${n}` });
    n += 1;
    const opts = [...it.options].sort(() => Math.random() - 0.5);
    root.innerHTML = frame(EXERCISES.choice, `
      <p class="eyebrow">Welches Wort passt?</p>
      <div class="gap-sentence ko">${esc(it.ko).replace('___', '<span class="gap">＿＿＿</span>')}</div>
      <div class="opts">${opts.map((o) => `<button class="opt ko" data-o="${esc(o)}">${esc(o)}</button>`).join('')}</div>
      <div id="fb"></div>`);
    root.querySelectorAll('.opt').forEach((b) =>
      b.addEventListener('click', () => {
        if (root.querySelector('#fb').dataset.done) return;
        const ok = b.dataset.o === it.answer;
        if (ok) right += 1;
        else noteMistake('choice', b.dataset.o, it.answer, it.ko);
        b.classList.add(ok ? 'ok' : 'off');
        const full = it.ko.replace('___', it.answer);
        const fb = root.querySelector('#fb');
        fb.dataset.done = '1';
        fb.innerHTML = `
          <p class="yours ${ok ? 'ok' : 'off'}">${ok ? 'Richtig.' : `Richtig ist <b class="ko">${esc(it.answer)}</b>.`}</p>
          <div class="gap-sentence ko small-ko">${esc(full)} ${audioBtn(full)}</div>
          <p class="small">${esc(it.de)}</p>
          <p class="say">Sag den Satz jetzt einmal laut.</p>
          <button class="btn primary wide" id="n">Weiter</button>`;
        wireAudio(root);
        play(textUrl(full));
        root.querySelector('#n').addEventListener('click', step);
      }),
    );
  };
  step();
};

// ---------- Listening dialogue: text folded, word glosses on tap ----------
EX.dialog = (root, st, _a, done, frame) => {
  const lines = st.dialog.lines;
  const gloss = st.dialog.glossary ?? {};
  const keys = Object.keys(gloss).sort((a, b) => b.length - a.length);
  const lookup = (tok) => {
    const t = tok.replace(/[.,!?]/g, '');
    const k = keys.find((k) => t.startsWith(k) || k.startsWith(t));
    return k ? `${k}: ${gloss[k]}` : null;
  };
  const voiced = lines.some((l) => textUrl(l.ko));
  root.innerHTML = frame(EXERCISES.dialog, `
    <p class="eyebrow">${esc(st.dialog.title)}</p>
    <p class="small">Erst nur hören. Dann den Text aufklappen und Wörter antippen, die du nicht kennst.</p>
    <div class="row left">
      ${voiced ? '<button class="btn primary" id="all">▶︎ Ganzen Dialog hören</button>' : '<span class="small">Audio kommt noch.</span>'}
      <button class="btn ghost" id="txt">Text zeigen</button>
    </div>
    <div class="dialog folded" id="dlg">
      ${lines
        .map(
          (l, i) => `<div class="dl" data-l="${i}"><span class="who ko">${esc(l.who)}</span>
          <span class="ko toks">${l.ko.split(' ').map((w) => `<span class="tok">${esc(w)}</span>`).join(' ')}</span>
          ${audioBtn(l.ko)}<button class="icon-btn tr" data-tr="${i}" aria-label="Übersetzung">DE</button>
          <div class="de hidden" id="de${i}">${esc(l.de)}</div></div>`,
        )
        .join('')}
    </div>
    <div class="gloss hidden" id="gloss"></div>
    <button class="btn ghost wide" id="done">Gehört, weiter</button>`);
  wireAudio(root);
  let stopSeq = () => {};
  cleanup = () => stopSeq();
  const dlg = root.querySelector('#dlg');
  root.querySelector('#all')?.addEventListener('click', () => {
    stopSeq();
    stopSeq = playSequence(lines.map((l) => textUrl(l.ko)), (i) => {
      dlg.querySelectorAll('.dl').forEach((d) => d.classList.toggle('now', Number(d.dataset.l) === i));
    });
  });
  root.querySelector('#txt').addEventListener('click', (e) => {
    dlg.classList.toggle('folded');
    e.currentTarget.textContent = dlg.classList.contains('folded') ? 'Text zeigen' : 'Text verbergen';
  });
  root.querySelectorAll('[data-tr]').forEach((b) => b.addEventListener('click', () => root.querySelector('#de' + b.dataset.tr).classList.toggle('hidden')));
  const g = root.querySelector('#gloss');
  root.querySelectorAll('.tok').forEach((t) =>
    t.addEventListener('click', () => {
      const hit = lookup(t.textContent);
      g.textContent = hit ?? `${t.textContent}: nicht im Glossar, tipp auf DE für die ganze Zeile`;
      g.classList.remove('hidden');
      clearTimeout(g._t);
      g._t = setTimeout(() => g.classList.add('hidden'), 3500);
    }),
  );
  root.querySelector('#done').addEventListener('click', () => (stopSeq(), done({})));
};

// ---------- Shadowing: listen, say it along, compare with own recording ----------
EX.shadow = (root, st, _a, done, frame) => {
  const lines = (st.shadowing ?? []).map((i) => st.dialog.lines[i]).filter(Boolean);
  let k = 0;
  const step = () => {
    const l = lines[k];
    if (!l) return done({ score: `${lines.length} ${lines.length === 1 ? "Satz" : "Sätze"}` });
    root.innerHTML = frame(EXERCISES.shadow, `
      <p class="eyebrow">Satz ${k + 1} von ${lines.length}</p>
      <div class="gap-sentence ko">${esc(l.ko)}</div>
      <p class="small">${esc(l.de)}</p>
      <p class="small">Hör zu und sprich direkt mit, zwei- bis dreimal. Dann nimm dich einmal auf und vergleiche.</p>
      <div class="row">
        ${textUrl(l.ko) ? '<button class="btn ghost" id="hear">▶︎ Original</button>' : ''}
        ${canRecord ? '<button class="btn ghost" id="rec">● Aufnehmen</button>' : ''}
        <button class="btn ghost hidden" id="mine">▶︎ Meine Aufnahme</button>
      </div>
      <button class="btn primary wide" id="n">Nächster Satz</button>`);
    let stopRec = null;
    let mine = null;
    root.querySelector('#hear')?.addEventListener('click', () => play(textUrl(l.ko)));
    root.querySelector('#rec')?.addEventListener('click', async (e) => {
      const b = e.currentTarget;
      if (!stopRec) {
        try {
          stopRec = await startRecording();
          b.textContent = '■ Stopp';
        } catch {
          b.textContent = 'Mikrofon nicht erlaubt';
        }
      } else {
        mine = await stopRec();
        stopRec = null;
        b.textContent = '● Nochmal';
        root.querySelector('#mine').classList.remove('hidden');
      }
    });
    root.querySelector('#mine').addEventListener('click', () => mine && new Audio(mine).play());
    root.querySelector('#n').addEventListener('click', async () => {
      if (stopRec) await stopRec();
      k += 1;
      step();
    });
  };
  step();
};

// ---------- Self-talk 3/2/1: same talk three times, less time each round ----------
EX.talk = (root, st, _a, done, frame) => {
  const rounds = [3, 2, 1];
  let r = 0;
  const durations = [];
  const step = () => {
    if (r >= rounds.length) return done({ score: durations.map((d) => `${d}s`).join(' / ') });
    const secs = rounds[r] * 60;
    root.innerHTML = frame(EXERCISES.talk, `
      <p class="eyebrow">Runde ${r + 1} von 3 · ${rounds[r]} ${rounds[r] === 1 ? 'Minute' : 'Minuten'}</p>
      <div class="panel"><p>${esc(st.talk.de)}</p><p class="ko small-ko">${esc(st.talk.ko)}</p></div>
      <p class="small">${r === 0 ? 'Erzähl es einmal ganz, laut, ohne Notizen. Fehler egal.' : 'Dasselbe nochmal, jetzt in kürzerer Zeit. Nicht kürzen: flüssiger werden.'}</p>
      <div class="clock" id="clock">${fmt(secs)}</div>
      <button class="btn primary wide" id="go">Start${canRecord ? ' (mit Aufnahme)' : ''}</button>
      <button class="btn ghost hidden" id="mine">▶︎ Runde anhören</button>`);
    const go = root.querySelector('#go');
    let timer = null;
    let stopRec = null;
    let started = 0;
    cleanup = () => {
      clearInterval(timer);
      stopRec?.();
    };
    let finished = false;
    const finish = async () => {
      if (finished) return;
      finished = true;
      clearInterval(timer);
      durations.push(Math.round((Date.now() - started) / 1000));
      if (stopRec) {
        const url = await stopRec();
        stopRec = null;
        const m = root.querySelector('#mine');
        m.classList.remove('hidden');
        m.onclick = () => new Audio(url).play();
      }
      go.textContent = r < 2 ? 'Nächste Runde' : 'Fertig';
      go.onclick = () => ((r += 1), step());
    };
    go.onclick = async () => {
      if (canRecord) {
        try {
          stopRec = await startRecording();
        } catch {
          stopRec = null;
        }
      }
      started = Date.now();
      go.textContent = 'Fertig, stoppen';
      go.onclick = finish;
      timer = setInterval(() => {
        const left = secs - Math.floor((Date.now() - started) / 1000);
        root.querySelector('#clock').textContent = fmt(Math.max(0, left));
        if (left <= 0) finish();
      }, 250);
    };
  };
  step();
};

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

