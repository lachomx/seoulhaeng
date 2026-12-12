// Small UI helpers.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

let toastTimer = null;
export function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    document.body.append(el);
  }
  el.textContent = msg;
  el.className = 'show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = ''), 2600);
}

/**
 * Focus an answer field without moving the page. iOS Safari otherwise scrolls the window
 * (and pans the visual viewport) towards the field when the keyboard opens, which cut off
 * the top of the card (Aron 12.12.2026). The page stays at the very top instead.
 */
export function focusTop(el) {
  if (!el) return;
  window.scrollTo(0, 0);
  el.focus({ preventScroll: true });
  const pin = () => { if (document.activeElement === el) window.scrollTo(0, 0); };
  [60, 250, 500].forEach((ms) => setTimeout(pin, ms)); // keyboard animation on iOS
  window.visualViewport?.addEventListener('resize', pin, { once: true });
}
