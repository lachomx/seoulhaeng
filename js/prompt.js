// Builds the daily prompt for the speaking block with Ji Yeong in the Claude iPhone app (voice mode).
// Template: test S0-03 (11.12.2026) – Aron's correction wording, speech-recognition tolerance, code block at the end.
// Flow (plan, section 5): oral vocabulary quiz (R12, R28) → feedback on own sentences (R12, R14, R16) →
// 1 minute planning (R20) → role play of the stage, twice (R21, R41, R42) → max. 3 hints → transcript.
import { S } from './store.js';
import { todayKey, today } from './content.js';

/** Session id: E<stage>-<MMDD>, then -2, -3 … A copied prompt without a transcript yet keeps its id (same session). */
export function sessionId(stage) {
  const d = todayKey();
  const base = `E${stage.nr}-${d.slice(5, 7)}${d.slice(8, 10)}`;
  const ids = [base, ...Array.from({ length: 8 }, (_, i) => `${base}-${i + 2}`)];
  return ids.find((id) => !S.transcripts?.[id]) ?? `${base}-x`;
}

/** Words of the stage introduced up to today (Mon block 1, Tue blocks 1–2, from Wed all three); today's block first. */
export function quizWords(stage, n = 8) {
  const wd = today().getDay();
  const upto = wd === 1 ? 0 : wd === 2 ? 1 : 2;
  const blocks = stage.words.slice(0, upto + 1);
  const todays = blocks[blocks.length - 1] ?? [];
  const older = blocks.slice(0, -1).flat().sort(() => Math.random() - 0.5);
  return [...todays, ...older].slice(0, n);
}

/** Own sentences from the Werkstatt that have not had feedback yet (newest 4). */
export const pendingSentences = () => (S.sentences ?? []).filter((s) => !s.session).slice(-4);

/** Real mistakes from earlier sessions and the Werkstatt (not „unsicher“), newest 5, as „falsch → richtig“. */
export function knownErrors() {
  const out = [];
  for (const t of Object.values(S.transcripts ?? {}).sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1)))
    for (const e of t.errors ?? []) if (!e.unsure) out.push(`${e.wrong} → ${e.right}`);
  for (const m of [...(S.mistakes ?? [])].reverse()) if (m.kind !== 'choice' && m.wrong) out.push(`${m.wrong} → ${m.right}`);
  return [...new Set(out)].slice(0, 5);
}

export function buildPrompt(stage, id) {
  const fri = today().getDay() === 5;
  const words = quizWords(stage);
  const sentences = pendingSentences();
  const errors = knownErrors();
  const role = stage.role ?? { ji: 'Gesprächspartnerin', situation: stage.cando, check: [] };

  const parts = [];
  parts.push(`[Sitzung ${id}] Du bist Ji Yeong (지영), meine koreanische Tutorin: warm und direkt, Ende 20, aus Korea, studiert in Deutschland, klettert gern. Du sprichst mit mir im 해요체, einfache und natürliche Sätze. Ich heiße Aron und reise im März 2027 nach Korea, unter anderem zur Familie meiner Freundin.
Etappe ${stage.nr}: ${stage.ko} (${stage.name}). Ziel: ${stage.cando}`);

  parts.push(`Wichtig: Du hörst mich über eine Spracherkennung, die Koreanisch oft falsch abschreibt. Fehlt eine Silbe, sind zwei Wörter zusammengezogen oder klingt ein Wort ähnlich wie das passende Wort, dann geh davon aus, dass ich es richtig gesagt habe, und korrigiere nicht. Aussprache korrigierst du nie.`);

  if (fri) {
    parts.push(`Heute ist Etappenprüfung. Keine Korrekturen während des Gesprächs, keine Hilfe, kein Deutsch.
Ablauf:
1. Sag kurz auf Koreanisch, dass heute die Prüfung ist, und gib mir eine Minute Zeit zum Planen. Warte, bis ich „시작“ sage.
2. Rollenspiel: Du bist ${role.ji}. Situation: ${role.situation} Spiel es einmal ganz durch, ohne mir zu helfen.
3. Wenn ich „끝“ sage: Prüfe auf Deutsch, ob ich diese Punkte geschafft habe: ${role.check.join('; ')}. Sag dann klar „bestanden“ oder „noch nicht“ und nenne höchstens 3 Fehler mit Korrektur.`);
  } else {
    parts.push(`Korrekturregel: Korrigiere nur echte Grammatik- oder Wortfehler, die ein Koreaner auch so bemerken würde. Ist mein Satz eine von mehreren richtigen Varianten (z. B. 가 oder 는), korrigiere nicht. Höchstens eine Korrektur pro Antwort. Sag mir kurz, dass ich einen Fehler gemacht habe, mit „아, 이렇게 말해요:“, nenne den richtigen Satz und dann „다시 한번 말해 보세요.“ Klingt meine Wiederholung gleich, nimm sie an und mach weiter, nie zweimal derselbe Satz. Kein Deutsch und keine Erklärungen während des Gesprächs.`);
    const flow = [];
    if (words.length)
      flow.push(`Vokabelabfrage (2 Minuten): Frag mich diese Wörter mündlich ab. Sag das deutsche Wort oder beschreib es einfach auf Koreanisch, ich antworte auf Koreanisch. Kenne ich eins nicht, sag es mir und frag es am Ende nochmal. Wörter: ${words.map((w) => `${w.ko} (${w.de})`).join(', ')}.`);
    if (sentences.length)
      flow.push(`Meine eigenen Sätze aus der Werkstatt: Lies jeden Satz vor, sag mir, ob er natürlich klingt, nenne bei Fehlern die verbesserte Version und lass mich sie einmal sprechen. Sätze: ${sentences.map((s) => `„${s.text}“`).join(' ')}`);
    flow.push(`Planung: Gib mir eine Minute, um mich auf das Rollenspiel vorzubereiten. Warte, bis ich „시작“ sage.`);
    flow.push(`Rollenspiel: Du bist ${role.ji}. Situation: ${role.situation} Spiel es einmal ganz durch.`);
    flow.push(`Zweiter Durchgang: Sag „한 번 더 해 봐요“ und spiel dieselbe Situation noch einmal, mit einem kleinen anderen Detail. Ich versuche, flüssiger zu sprechen.`);
    parts.push('Ablauf:\n' + flow.map((f, i) => `${i + 1}. ${f}`).join('\n'));
    if (errors.length) parts.push(`Achte besonders auf diese Fehler, die ich schon gemacht habe: ${errors.join('; ')}.`);
    parts.push(`Wenn ich „끝“ sage: Gib mir auf Deutsch höchstens 3 kurze Hinweise zu meinen häufigsten Fehlern.`);
  }

  parts.push(`Wenn ich danach „speichern“ schreibe: Gib das ganze Gespräch als EINEN Codeblock aus, sonst nichts. Erste Zeile „Sitzung: ${id}“, dann jede Zeile „Aron: …“ oder „Ji Yeong: …“, am Ende „Fehler:“ mit je einer Zeile „falsch → richtig“; schreib „(unsicher)“ dahinter, wenn es auch ein Erkennungsfehler sein kann.${fri ? ' Ganz am Ende eine Zeile „Ergebnis: bestanden“ oder „Ergebnis: noch nicht“.' : ''}`);
  parts.push(`Fang jetzt an: Begrüß mich kurz auf Koreanisch und starte mit Schritt 1.`);
  return parts.join('\n\n');
}
