// 서울행 – entry point and router.
import { load, S, isTest, resetTo } from './store.js';
import { initSync, onStatus, signIn, signOut, getStatus } from './sync.js';
import { renderHome } from './home.js';
import { renderRecall } from './recall.js';
import { renderWerkstatt } from './werkstatt.js';
import { renderSprechen } from './sprechen.js';
import { renderReise, renderAnker } from './reise.js';
import { testState } from './testdata.js';
import { esc, toast } from './ui.js';

const root = document.getElementById('app');

function route() {
  const r = location.hash.replace(/^#/, '') || '/';
  if (r === '/abrufen') return renderRecall(root);
  if (r === '/werkstatt') return renderWerkstatt(root);
  if (r === '/sprechen') return renderSprechen(root);
  if (r === '/reise' || r.startsWith('/reise/')) return renderReise(root, r.slice(7));
  if (r === '/anker') return renderAnker(root);
  if (r === '/konto') return renderAccount();
  return renderHome(root);
}

function renderAccount() {
  const st = getStatus();
  root.innerHTML = `
    <header class="bar"><a class="back" href="#/" aria-label="Zurück">‹</a><div class="bar-title">Konto</div><div class="bar-meta"></div></header>
    <main class="account">
      ${isTest ? '<p>Im Testmodus gibt es keine Anmeldung. Die Karten sind Beispieldaten.</p><button class="btn ghost" id="reset">Testdaten zurücksetzen</button>' : st.email ? `
        <p>Angemeldet als <b>${esc(st.email)}</b>. Es ist dasselbe Konto wie in „Lernen“.</p>
        <button class="btn ghost" id="out">Abmelden</button>` : `
        <p>Melde dich mit deinem Konto aus „Lernen“ an. Die Karten kommen von dort, deine Bewertungen gehen dorthin zurück.</p>
        <form id="login" class="stack">
          <input class="input" name="email" type="email" autocomplete="username" placeholder="E-Mail" required />
          <input class="input" name="pw" type="password" autocomplete="current-password" placeholder="Passwort" required />
          <button class="btn primary" type="submit">Anmelden</button>
          <p class="small err" id="err"></p>
        </form>`}
    </main>`;
  root.querySelector('#login')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      await signIn(f.get('email'), f.get('pw'));
      location.hash = '#/';
    } catch (err) {
      root.querySelector('#err').textContent = err.message;
    }
  });
  root.querySelector('#out')?.addEventListener('click', async () => (await signOut(), route()));
  root.querySelector('#reset')?.addEventListener('click', () => (resetTo(testState()), toast('Testdaten zurückgesetzt'), (location.hash = '#/')));
}

(async () => {
  await load();
  if (isTest && !Object.keys(S.cards).length) resetTo(testState());
  window.addEventListener('hashchange', route);
  onStatus(() => {
    const r = location.hash.replace(/^#/, '') || '/';
    if (r === '/' ) route(); // keep the home page counts fresh; never redraw a running exercise
  });
  await initSync(() => {
    const r = location.hash.replace(/^#/, '') || '/';
    if (r === '/') route();
  });
  route();
})();

if ('serviceWorker' in navigator && location.protocol !== 'file:' && !isTest) navigator.serviceWorker.register('sw.js').catch(() => {});
