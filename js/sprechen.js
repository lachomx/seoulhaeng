// Block 3 „대화 · Sprechen mit Ji Yeong“: copy the prompt → talk in the Claude iPhone app (voice mode) →
// „speichern“ → paste the code block back here. Route B from step 0 (11.12.2026).
import { S, save, block } from './store.js';
import { currentStage, todayKey, today } from './content.js';
import { buildPrompt, sessionId, pendingSentences } from './prompt.js';
import { markMeta } from './sync.js';
import { esc, toast } from './ui.js';
import { giveStamp } from './reise.js';

export async function renderSprechen(root) {
  const stage = await currentStage();
  if (!stage) {
    root.innerHTML = '<main class="ws"><p>Noch keine Etappe vorhanden.</p></main>';
    return;
  }
  const id = sessionId(stage);
  const prompt = buildPrompt(stage, id);
  const done = block(todayKey(), 'sprechen').done;
  const fri = today().getDay() === 5;
  const sent = pendingSentences().length;

  root.innerHTML = `
    <header class="bar"><a class="back" href="#/" aria-label="Zurück">‹</a><div class="bar-title"><span class="ko">대화</span> Sprechen mit Ji Yeong</div><div class="bar-meta">${esc(id)}</div></header>
    <main class="ws">
      <p class="eyebrow">Etappe ${stage.nr} · ${fri ? 'Etappenprüfung' : 'Rollenspiel'}</p>
      <h2><span class="ko">${esc(stage.ko)}</span></h2>
      <p class="cando">${esc(stage.role?.situation ?? stage.cando)}</p>
      <div class="panel">
        <ol class="steps">
          <li>Prompt kopieren</li>
          <li>Claude-App öffnen, neuer Chat, einfügen, senden</li>
          <li>In den Sprachmodus wechseln und loslegen</li>
          <li>Am Ende „끝“ sagen, dann „speichern“ tippen</li>
          <li>Den Codeblock kopieren und unten einfügen</li>
        </ol>
        <p class="small">Drin: ${fri ? 'Prüfung ohne Hilfe, am Ende „bestanden“ oder „noch nicht“' : `Vokabelabfrage, ${sent ? `${sent} deiner Sätze, ` : ''}Planung, Rollenspiel zweimal`}.</p>
      </div>
      <button class="btn primary wide" id="copy">Prompt kopieren</button>
      <details class="more"><summary>Prompt ansehen</summary><pre class="prompt" id="ptext">${esc(prompt)}</pre></details>

      <h3 class="sec">Nach dem Gespräch</h3>
      <textarea class="input ta" id="paste" rows="6" placeholder="Codeblock aus der Claude-App hier einfügen"></textarea>
      <button class="btn primary wide" id="save">Transkript speichern</button>
      <p class="small err" id="err"></p>
      ${done ? '<p class="small">Heute schon ein Gespräch gespeichert. Ein zweites zählt extra.</p>' : '<button class="btn ghost wide" id="skip">Gesprochen, aber ohne Transkript abhaken</button>'}
      ${transcriptList()}
    </main>`;

  root.querySelector('#copy').addEventListener('click', async (e) => {
    (S.prompts ??= {})[id] = { day: todayKey(), stage: stage.nr, copiedAt: Date.now(), sentences: pendingSentences().map((s) => s.text) };
    save();
    try {
      await navigator.clipboard.writeText(prompt);
      e.currentTarget.textContent = 'Kopiert ✓ Jetzt Claude öffnen';
    } catch {
      const d = root.querySelector('details');
      d.open = true;
      const r = document.createRange();
      r.selectNodeContents(root.querySelector('#ptext'));
      getSelection().removeAllRanges();
      getSelection().addRange(r);
      toast('Text ist markiert: lange drücken und „Kopieren“');
    }
  });
  root.querySelector('#save').addEventListener('click', () => {
    const res = parseTranscript(root.querySelector('#paste').value);
    if (res.error) return (root.querySelector('#err').textContent = res.error);
    const sid = res.id || id;
    saveTranscript(sid, stage, res);
    toast(`Gespeichert: ${res.lines.length} Zeilen, ${res.errors.filter((x) => !x.unsure).length} Fehler`);
    // stamp only for a passed stage test (Friday prompt asks for „Ergebnis: …“)
    if (res.result === 'bestanden' && giveStamp(stage.nr, sid)) return (location.hash = `#/reise/stempel/${stage.nr}`);
    if (res.result === 'noch nicht') toast('Noch nicht bestanden. Nächsten Freitag wieder, die Etappe bleibt offen.');
    location.hash = '#/';
  });
  root.querySelector('#skip')?.addEventListener('click', () => {
    block(todayKey(), 'sprechen').done = true;
    save();
    location.hash = '#/';
  });
}

function transcriptList() {
  const list = Object.values(S.transcripts ?? {}).sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1)).slice(0, 5);
  if (!list.length) return '';
  return `<h3 class="sec">Letzte Gespräche</h3><ul class="plain small">${list
    .map((t) => `<li>${esc(t.id)} · ${t.lines.length} Zeilen · ${t.errors.filter((e) => !e.unsure).length} Fehler${t.result ? ` · ${esc(t.result)}` : ''}</li>`)
    .join('')}</ul>`;
}

/** Reads the code block Ji Yeong writes on „speichern“. Tolerates missing fences, „->“ and „지영:“. */
export function parseTranscript(raw) {
  const text = String(raw ?? '').replace(/```[a-z]*\n?/gi, '').trim();
  if (!text) return { error: 'Bitte zuerst den Codeblock einfügen.' };
  const id = text.match(/Sitzung:\s*([A-Za-z0-9-]+)/)?.[1] ?? null;
  const lines = [];
  const errors = [];
  let inErrors = false;
  let result = null;
  for (const l of text.split('\n').map((x) => x.trim()).filter(Boolean)) {
    if (/^Fehler\s*:/i.test(l)) {
      inErrors = true;
      continue;
    }
    const r = l.match(/^Ergebnis:\s*(bestanden|noch nicht)/i);
    if (r) {
      result = r[1].toLowerCase();
      continue;
    }
    const u = l.match(/^(Aron|Ji Yeong|지영|아론)\s*:\s*(.*)$/);
    if (u && !inErrors) {
      lines.push({ who: /Aron|아론/.test(u[1]) ? 'Aron' : 'Ji Yeong', text: u[2] });
      continue;
    }
    if (inErrors && /→|->/.test(l)) {
      const unsure = /\(unsicher\)/i.test(l);
      const [wrong, right] = l.replace(/\(unsicher\)/gi, '').replace(/^[-•*]\s*/, '').split(/→|->/).map((x) => x.trim());
      if (wrong && right) errors.push({ wrong, right, unsure });
    }
  }
  if (lines.length < 2) return { error: 'Ich finde keine Zeilen mit „Aron:“ und „Ji Yeong:“. Hast du den ganzen Codeblock kopiert?' };
  return { id, lines, errors, result, raw: text };
}

/** First word of the corrected sentence that is missing in the wrong one: the gap for the Thursday cloze. */
function gapWord(wrong, right) {
  const w = new Set(wrong.split(/\s+/).map((x) => x.replace(/[.,!?]/g, '')));
  return right.split(/\s+/).map((x) => x.replace(/[.,!?]/g, '')).find((t) => t && !w.has(t)) ?? null;
}

export function saveTranscript(id, stage, res) {
  const day = todayKey();
  const t = { id, day, stage: stage.nr, lines: res.lines, errors: res.errors, result: res.result, raw: res.raw, savedAt: new Date().toISOString() };
  (S.transcripts ??= {})[id] = t;
  const used = S.prompts?.[id]?.sentences ?? pendingSentences().map((s) => s.text);
  for (const s of S.sentences ?? []) if (!s.session && used.includes(s.text)) s.session = id;
  for (const e of res.errors) {
    if (e.unsure) continue;
    const gap = gapWord(e.wrong, e.right);
    if (gap) (S.mistakes ??= []).push({ day, kind: 'talk', wrong: e.wrong, right: gap, context: e.right, stage: stage.nr });
  }
  block(day, 'sprechen').done = true;
  save();
  markMeta(`seoul-transkript-${id}`);
  markMeta('seoul-werkstatt'); // sentences got their session, talk mistakes were added
}
