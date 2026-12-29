// Grammar round at the end of the Werkstatt (Aron 29.12.2026): ten tasks on the patterns learned so far, today's and those
// of earlier days. Seven kinds: pick the form for a gap, join two clauses, translate a German sentence into Korean, and
// (same day, package A) pick the pattern from a box and write the form, build a sentence from keywords, rewrite a sentence,
// answer a question. Help ladder per pattern: S.gram[pattern].s = step 0–2, .u = first tries right in a row; three in a
// row → one step up, a wrong first try → one step down. The kinds „frage“ and „tabelle“ of the Claude app need Claude.
// The tasks come from content/grammatik.json and from the example on the grammar card. There is no AI here: a gap is
// checked exactly, a typed sentence counts as right when it equals the solution, otherwise he compares and rates himself
// (the Claude app has Claude write fresh tasks and check the sentences).
// Weak patterns come more often: S.gram[pattern] = { r: last 6 first tries (1 right, 0 wrong), t }, synced as the meta row
// „seoul-grammatik“. A wrong task is explained and comes once more at the end. S.gramRound keeps the open round of the day.
import { S, save } from './store.js';
import { grammarParts } from './cards.js';
import { markMeta } from './sync.js';
import { textUrl, play } from './audio.js';
import { esc, focusTop } from './ui.js';
import { todayKey } from './content.js';
import { learnedGrammar, grammarContent, patternCores } from './grammatik.js';

const N = 10;
const TYPES = ['luecke', 'verbinden', 'uebersetzen'];
/** Kinds per step of the help ladder: the higher the step, the less help. */
const STEPS = [TYPES, ['muster', 'umformen', 'stichwort', 'uebersetzen'], ['reagieren', 'stichwort', 'muster', 'uebersetzen']];
/** Where a new kind falls back to when a pattern has no task of it. */
const BACK = { muster: 'luecke', stichwort: 'verbinden', umformen: 'verbinden', reagieren: 'uebersetzen' };
const TASK = {
  luecke: 'Welche Form passt in die Lücke?',
  verbinden: 'Verbinde beide Teile zu einem Satz.',
  uebersetzen: 'Übersetze ins Koreanische.',
  muster: 'Welches Muster passt? Schreib die Form für die Lücke.',
  stichwort: 'Antworte mit den Stichwörtern und dem Muster.',
  umformen: 'Sag es mit dem Muster.',
  reagieren: 'Antworte mit dem Muster.',
};
const GAP = new Set(['luecke', 'muster']);
/** Step of a pattern; without a stored step: last three first tries right → step 1. */
const stepOf = (name) => {
  const x = S.gram?.[name];
  if (Number.isInteger(x?.s)) return Math.max(0, Math.min(2, x.s));
  const r = x?.r ?? [];
  return r.length >= 3 && r.slice(-3).every(Boolean) ? 1 : 0;
};
export const GRAM_ROW = 'seoul-grammatik';
const norm = (s) => String(s ?? '').normalize('NFC').toLowerCase().replace(/[\s.,!?;:·'"„“”‚‘’…~\u200b-\u200d\u2060\ufeff–-]/g, '');
const mix = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const solution = (t) => (GAP.has(t.type) ? t.ko.replace('___', t.answer) : t.loesung);

/** Learned patterns (cards from „Lernen“ that are not new any more), each once, with its entry in grammatik.json. */
function patterns(content) {
  const seen = new Set();
  const fresh = new Set(S.blocks?.[todayKey()]?.grammatik?.newIds ?? []);
  return learnedGrammar()
    .map((c) => ({ c, g: grammarParts(c) }))
    .filter(({ g }) => g && !seen.has(g.pattern) && seen.add(g.pattern))
    .map(({ c, g }) => ({ name: g.pattern, g, e: content.patterns?.[g.pattern] ?? null, today: fresh.has(c.id), shaky: c.state === 'relearning' || (c.lapses ?? 0) > 0 }));
}

function weight(p) {
  const x = S.gram?.[p.name];
  const r = x?.r ?? [];
  const err = r.length ? r.filter((v) => !v).length / r.length : p.shaky ? 0.7 : 0.5;
  const age = x?.t ? Math.min(7, (Date.now() - x.t) / 864e5) : 7;
  return 1 + 3 * err + 0.3 * age + (p.today ? 1 : 0);
}

/** All tasks a pattern can give, by kind. */
function pool(p) {
  const u = (t) => (p.e?.uebungen ?? []).filter((x) => x.type === t);
  const base = { p: p.name };
  return {
    luecke: [
      ...u('choice').filter((x) => x.ko?.split('___').length === 2).map((x) => ({ ...base, type: 'luecke', ko: x.ko, options: [...x.options], answer: x.answer, de: x.de ?? '' })),
      ...u('dialog').map((x) => ({ ...base, type: 'luecke', frage: x.a, tipp: x.hinweis ?? '', ko: '___', options: [...x.options], answer: x.answer, de: x.de ?? '' })),
    ],
    verbinden: u('transform').filter((x) => x.loesung).map((x) => {
      const [a, ...b] = x.ko.includes(' + ') ? x.ko.split(' + ') : x.ko.split(/(?<=[.?!])\s+/);
      return { ...base, type: 'verbinden', a, b: b.join(' '), loesung: x.loesung, de: x.de ?? '' };
    }),
    muster: [...u('choice'), ...u('gap')].filter((x) => x.answer && x.ko?.split('___').length === 2).map((x) => ({ ...base, type: 'muster', ko: x.ko, answer: x.answer, de: x.de ?? '' })),
    stichwort: u('dialog').filter((x) => x.hinweis && x.answer).map((x) => ({ ...base, type: 'stichwort', frage: x.a, cues: x.hinweis.split(/\s*\/\s*/).filter(Boolean), loesung: x.answer, de: x.de ?? '' })),
    umformen: u('transform').filter((x) => x.loesung && x.aufgabe && !x.ko.includes(' + ')).map((x) => ({ ...base, type: 'umformen', a: x.ko, auftrag: x.aufgabe, loesung: x.loesung, de: x.de ?? '' })),
    reagieren: u('dialog').filter((x) => x.a && x.answer && x.de).map((x) => ({ ...base, type: 'reagieren', frage: x.a, loesung: x.answer, de: x.de })),
    uebersetzen: [{ de: p.g.translation, ko: p.g.example }, ...(p.e?.beispiele ?? []), ...u('transform').map((x) => ({ de: x.de, ko: x.loesung })), ...u('choice').map((x) => ({ de: x.de, ko: x.ko.replace('___', x.answer) })), ...u('dialog').map((x) => ({ de: x.de, ko: x.answer })), ...u('gap').map((x) => ({ de: x.de, ko: x.ko.replace('___', x.answer ?? '') })), ...u('order').map((x) => ({ de: x.de, ko: (x.parts ?? []).join(' ') }))]
      .filter((x) => x.de && x.ko)
      .map((x) => ({ ...base, type: 'uebersetzen', de: x.de, loesung: x.ko })),
  };
}

/** Ten tasks: weak, long unseen and today's patterns get more of them; no sentence twice. */
function build(content) {
  const pats = patterns(content);
  if (!pats.length) return [];
  const w = pats.map(weight);
  const n = pats.map(() => 0);
  for (let k = 0; k < N; k++) {
    let best = 0;
    pats.forEach((_, i) => {
      if (w[i] / (n[i] + 1) > w[best] / (n[best] + 1)) best = i;
    });
    n[best] += 1;
  }
  const slots = pats.flatMap((p, i) => Array.from({ length: n[i] }, () => ({ p })));
  for (let t = 0; t < 40; t++) {
    mix(slots);
    if (slots.every((s, k) => !k || s.p !== slots[k - 1].p)) break;
  }
  // One rotation per step (random start), so a round shows every kind of a step before one repeats.
  const turn = new Map();
  for (const s of slots) {
    const kinds = STEPS[stepOf(s.p.name)];
    const k = turn.get(kinds) ?? Math.floor(Math.random() * kinds.length);
    s.type = kinds[k % kinds.length];
    turn.set(kinds, k + 1);
  }
  const used = new Set();
  const pools = new Map(pats.map((p) => [p, pool(p)]));
  return slots
    .map((s) => {
      for (const k of new Set([s.type, BACK[s.type], ...TYPES, ...Object.keys(BACK)].filter(Boolean))) {
        const t = pools.get(s.p)[k].find((x) => !used.has(norm(solution(x))));
        if (!t) continue;
        used.add(norm(solution(t)));
        if (t.options) t.options = mix([...t.options]);
        if (t.type === 'muster') t.kasten = mix([s.p.name, ...mix(pats.filter((q) => q !== s.p).map((q) => q.name)).slice(0, 3)]);
        return t;
      }
      return null;
    })
    .filter(Boolean);
}

/**
 * Runs the round inside the Werkstatt. frame(inner) wraps a screen, done({ score }) ends the exercise,
 * mistake(wrong, right, context) feeds the Thursday cloze and the Sunday task.
 */
export async function gramRound(root, { frame, done, mistake, alive }) {
  const content = await grammarContent();
  if (!alive()) return;
  let R = S.gramRound;
  if (!(R && R.day === todayKey() && !R.end)) {
    R = S.gramRound = { day: todayKey(), tasks: build(content), i: 0, first: [], again: [] };
    save();
  }
  const total = R.tasks.length;
  if (!total) {
    root.innerHTML = frame(`<p class="gram-tag">Grammatik wiederholen</p><p class="hint">Noch kein Muster gelernt. Nach deiner ersten Grammatik-Station gibt es hier jeden Tag zehn Aufgaben dazu.</p><button class="btn primary wide" id="n">Weiter</button>`);
    root.querySelector('#n').addEventListener('click', () => done({}));
    return;
  }
  const sayBtn = (text) => (textUrl(text) ? ` <button class="icon-btn small" data-say="${esc(text)}" aria-label="Anhören">▶︎</button>` : '');
  const settle = (t, retry, ok, typed) => {
    let up = 0;
    if (!retry) {
      R.first[R.i] = ok ? 1 : 0;
      const x = ((S.gram ??= {})[t.p] ??= { r: [] });
      const was = stepOf(t.p);
      x.r = [...(x.r ?? []), ok ? 1 : 0].slice(-6);
      x.t = Date.now();
      x.u = ok ? (x.u ?? 0) + 1 : 0;
      x.s = was;
      if (ok && x.u >= 3 && was < 2) {
        x.s = was + 1;
        x.u = 0;
        up = x.s + 1;
      }
      if (!ok && was > 0) x.s = was - 1;
      markMeta(GRAM_ROW);
      if (!ok) {
        R.again.push(R.i);
        mistake(typed ?? '', GAP.has(t.type) ? t.answer : t.loesung, solution(t));
      }
    }
    R.i += 1;
    save();
    return up;
  };
  const upNote = (t, n) => {
    const out = root.querySelector('#out .gram-sol');
    if (n && out) out.insertAdjacentHTML('beforeend', `<p class="small"><b class="ko">${esc(t.p)}</b> ist jetzt auf Stufe ${n} von 3. Die Aufgaben dazu geben ab jetzt weniger Hilfe.</p>`);
  };
  const show = () => {
    if (!alive()) return;
    const retry = R.i >= total;
    const t = R.tasks[retry ? R.again[R.i - total] : R.i];
    if (!t) {
      R.end = true;
      save();
      return done({ score: `${R.first.filter(Boolean).length}/${total}` });
    }
    const tag = retry ? `Noch einmal · ${R.i - total + 1} von ${R.again.length}` : `Grammatik · Aufgabe ${R.i + 1} von ${total}`;
    const typedForm = `<form id="f" class="answer" autocomplete="off"><textarea id="in" class="input ta ko" rows="2" lang="ko" placeholder="한국어로 써 보세요" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea><button class="btn primary" type="submit">Prüfen</button><p class="small" id="note"></p></form>`;
    const mini = `<div class="gram-mini"><b class="ko">${esc(t.p)}</b></div>`;
    if (t.type === 'muster' && !t.kasten?.length) t.kasten = [t.p];
    let body = '';
    if (t.type === 'luecke') {
      body = `${t.frage
        ? `<div class="gram-chat"><span class="gram-who">가</span><p class="ko">${esc(t.frage)}</p></div>${t.tipp ? `<p class="gr-de">${esc(t.tipp)}</p>` : ''}`
        : `<div class="card-face ko gram-ko">${esc(t.ko).replace('___', '<span class="gap">＿＿＿</span>')}</div>${t.de ? `<p class="gr-de">${esc(t.de)}</p>` : ''}`}
        <div class="gram-opts ko">${t.options.map((o, k) => `<button class="gram-opt" data-o="${k}">${esc(o)}</button>`).join('')}</div>`;
    }
    if (t.type === 'verbinden') body = `<div class="gram-chat"><span class="gram-who">1</span><p class="ko">${esc(t.a)}</p></div>${t.b ? `<div class="gram-chat"><span class="gram-who">2</span><p class="ko">${esc(t.b)}</p></div>` : ''}${t.de ? `<p class="gr-de">So soll es heißen: ${esc(t.de)}</p>` : ''}${mini}${typedForm}`;
    if (t.type === 'uebersetzen') body = `<div class="card-face gram-de">${esc(t.de)}</div>${mini}${typedForm}`;
    const chat = (who, text) => `<div class="gram-chat"><span class="gram-who">${who}</span><p class="ko">${esc(text)}</p></div>`;
    if (t.type === 'muster') body = `<div class="card-face ko gram-ko">${esc(t.ko).replace('___', '<span class="gap">＿＿＿</span>')}</div>${t.de ? `<p class="gr-de">${esc(t.de)}</p>` : ''}<p class="gr-box ko">${t.kasten.map((k) => `<span>${esc(k)}</span>`).join('')}</p>${typedForm}`;
    if (t.type === 'stichwort') body = `${chat('가', t.frage)}<p class="gr-cues ko">${t.cues.map((c) => `<span>${esc(c)}</span>`).join('<i>/</i>')}</p>${mini}${typedForm}`;
    if (t.type === 'umformen') body = `<div class="card-face ko gram-ko">${esc(t.a)}</div><p class="gr-de">${esc(t.auftrag)}</p>${mini}${typedForm}`;
    if (t.type === 'reagieren') body = `${chat('가', t.frage)}<p class="gr-de">Sag: ${esc(t.de)}</p>${mini}${typedForm}`;
    root.innerHTML = frame(`<p class="gram-tag">${tag}</p><p class="hint">${esc(t.type === 'verbinden' && !t.b ? 'Bilde den Satz mit dem Muster neu.' : t.type === 'luecke' && t.frage ? 'Welche Antwort passt?' : TASK[t.type])}</p>${body}<div id="out" class="answer"></div>`);
    window.scrollTo(0, 0);
    const out = root.querySelector('#out');
    const full = solution(t);
    /** ok = true/false: verdict known. ok = null: he compares with the solution and rates himself. */
    const result = (ok, mine = '') => {
      const own = mine && norm(mine) !== norm(full);
      const cores = patternCores(t.p);
      const has = own && !GAP.has(t.type) && cores.length ? cores.some((k) => mine.replace(/\s+/g, '').includes(k.replace(/\s+/g, ''))) : null;
      out.innerHTML = `<div class="card-back gram-sol">
        ${ok === null ? '<p class="gram-verdict">Vergleich mit der Lösung:</p>' : `<p class="gram-verdict ${ok ? 'ok' : 'off'}">${ok ? 'Richtig.' : 'Noch nicht richtig.'}</p>`}
        ${own ? `<div class="gr-line"><span>Deine Antwort</span><div class="ko">${esc(mine)}</div></div>` : ''}
        ${has === false ? `<p class="gr-why">Ich finde ${esc(t.p)} nicht in deinem Satz.</p>` : ''}
        <div class="gr-line"><span>Lösung</span><div class="ko">${esc(full)}${sayBtn(full)}</div>${t.de && !['uebersetzen', 'reagieren'].includes(t.type) ? `<div><i>${esc(t.de)}</i></div>` : ''}</div>
        <p class="gr-why"><b class="ko">${esc(t.p)}</b>${content.patterns?.[t.p]?.bedeutung ? ` · ${esc(content.patterns[t.p].bedeutung)}` : ''}</p>
        ${ok === false && !retry ? '<p class="small">Diese Aufgabe kommt am Ende noch einmal.</p>' : ''}
      </div>${ok === null ? '<div class="row"><button class="btn ghost" id="no" style="flex:1">War falsch</button><button class="btn primary" id="yes" style="flex:1">War richtig</button></div>' : '<button class="btn primary wide" id="nx">Weiter</button>'}`;
      out.querySelectorAll('[data-say]').forEach((b) => b.addEventListener('click', () => play(textUrl(b.dataset.say))));
      if (ok === null) {
        const rated = (good) => {
          const n = settle(t, retry, good, mine);
          if (!n) return show();
          // A step up is worth one more look before the next task.
          out.querySelector('.row').outerHTML = '<button class="btn primary wide" id="nx">Weiter</button>';
          upNote(t, n);
          root.querySelector('#nx').addEventListener('click', show);
        };
        root.querySelector('#yes').addEventListener('click', () => rated(true));
        root.querySelector('#no').addEventListener('click', () => rated(false));
      } else {
        upNote(t, settle(t, retry, ok, mine));
        root.querySelector('#nx').addEventListener('click', show);
      }
      out.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    if (t.type === 'luecke') {
      root.querySelectorAll('.gram-opt').forEach((b) =>
        b.addEventListener('click', () => {
          const picked = t.options[Number(b.dataset.o)];
          root.querySelectorAll('.gram-opt').forEach((y) => {
            const o = t.options[Number(y.dataset.o)];
            y.classList.add(o === t.answer ? 'right' : o === picked ? 'wrong' : 'dim');
            y.disabled = true;
          });
          result(picked === t.answer, picked === t.answer ? '' : picked);
        }),
      );
      return;
    }
    const f = root.querySelector('#f');
    const ta = root.querySelector('#in');
    setTimeout(() => focusTop(ta), 50);
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        f.requestSubmit();
      }
    });
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = ta.value.trim();
      if (!v) return void (root.querySelector('#note').textContent = 'Schreib zuerst deine Antwort.');
      ta.disabled = true;
      f.querySelector('button').remove();
      root.querySelector('#note').textContent = '';
      // „Welches Muster?“: the form for the gap alone counts, and so does the whole sentence.
      const hit = norm(v) === norm(full) || (t.type === 'muster' && norm(v) === norm(t.answer));
      result(hit ? true : t.type === 'muster' && v.replace(/\s/g, '').length <= t.answer.replace(/\s/g, '').length + 2 ? false : null, hit ? '' : v);
    });
  };
  show();
}
