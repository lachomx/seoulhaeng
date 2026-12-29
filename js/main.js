// 서울행 – entry point and router.
import { load, S, isTest, resetTo } from './store.js';
import { initSync, onStatus, signIn, signOut, getStatus } from './sync.js';
import { renderHome, refreshHome } from './home.js';
import { renderRecall } from './recall.js';
import { renderGrammatik } from './grammatik.js';
import { renderWerkstatt } from './werkstatt.js';
import { renderSprechen } from './sprechen.js';
import { renderReise, renderAnker } from './reise.js';
import { testState } from './testdata.js';
import { esc, toast } from './ui.js';

const root = document.getElementById('app');

function route() {
  const r = location.hash.replace(/^#/, '') || '/';
  document.querySelector('.tabbar')?.remove();
  document.body.classList.remove('has-tabs');
  if (r !== '/') window.scrollTo(0, 0); // the path page scrolls itself to Pip
  if (r === '/abrufen') return renderRecall(root);
  if (r === '/werkstatt') return renderWerkstatt(root);
  if (r === '/grammatik') return renderGrammatik(root);
  if (r === '/sprechen') return renderSprechen(root);
  if (r === '/reise' || r.startsWith('/reise/')) renderReise(root, r.slice(7));
  else if (r === '/anker') renderAnker(root);
  else if (r === '/konto') renderAccount();
  else renderHome(root);
  tabbar(r);
}

const TABS = [
  ['/', 'Heute', '<svg viewBox="0 0 24 24"><path d="M6 19c0-4 3-4 3-8s-3-4-3-6"/><circle cx="6" cy="19.5" r="1.5"/><circle cx="18" cy="5" r="2.5"/><path d="M9 11c3 0 9 0 9-6"/></svg>'],
  ['/reise', 'Reise', '<svg viewBox="0 0 24 24"><path d="M9 4.5l-5 2v13l5-2 6 2 5-2v-13l-5 2z"/><path d="M9 4.5v13M15 6.5v13"/></svg>'],
  ['/konto', 'Konto', '<svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c1-3.5 3.8-5 7-5s6 1.5 7 5"/></svg>'],
];
function tabbar(r) {
  const cur = r.startsWith('/reise') ? '/reise' : r === '/konto' ? '/konto' : '/';
  const nav = document.createElement('nav');
  nav.className = 'tabbar';
  nav.innerHTML = TABS.map(([h, t, ic]) => `<a class="tab ${h === cur ? 'on' : ''}" href="#${h}" aria-label="${t}">${ic}<span>${t}</span></a>`).join('');
  document.body.append(nav);
  document.body.classList.add('has-tabs');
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
  // keep the home page fresh without redrawing it for nothing; never redraw a running exercise
  let who = getStatus().email;
  const fresh = () => {
    const r = location.hash.replace(/^#/, '') || '/';
    const now = getStatus().email;
    if (r === '/') refreshHome(root);
    else if (r === '/konto' && now !== who) route(); // signed in or out meanwhile: show the right side of the account page
    who = now;
  };
  onStatus(fresh);
  route();
  await initSync(fresh);
})();

if ('serviceWorker' in navigator && location.protocol !== 'file:' && !isTest) navigator.serviceWorker.register('sw.js').catch(() => {});
