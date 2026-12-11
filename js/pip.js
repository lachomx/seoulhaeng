// Pip, the hamster from Aron's colouring books, as a live 3D figure (three.js, built from shapes, no model file).
// createPip(el) puts a transparent canvas into el and returns controls: hop(), cheer(), wiggle(), face(dir), destroy().
// Without WebGL (or offline before three.js was cached) a flat SVG Pip is shown instead.

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
let threeP = null;
const loadThree = () => (threeP ??= import(THREE_URL));

const C = {
  fur: 0xf0c983, // honey cream (colouring book #F3D9A4, a bit warmer so it survives the lighting)
  belly: 0xfff9ef,
  pink: 0xf2a7a0,
  inner: 0xf6c3bc,
  ink: 0x24262e,
  white: 0xffffff,
};

const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));

export function flatPip() {
  return `<svg class="pip-flat" viewBox="0 0 120 130" aria-hidden="true">
    <ellipse cx="60" cy="124" rx="30" ry="5" fill="rgba(21,23,28,.12)"/>
    <circle cx="30" cy="24" r="15" fill="#f3d9a4"/><circle cx="90" cy="24" r="15" fill="#f3d9a4"/>
    <circle cx="30" cy="25" r="8" fill="#f6c3bc"/><circle cx="90" cy="25" r="8" fill="#f6c3bc"/>
    <ellipse cx="60" cy="78" rx="44" ry="46" fill="#f3d9a4"/>
    <ellipse cx="60" cy="95" rx="25" ry="24" fill="#fff4e2"/>
    <circle cx="44" cy="62" r="13" fill="none" stroke="#24262e" stroke-width="3"/><circle cx="76" cy="62" r="13" fill="none" stroke="#24262e" stroke-width="3"/>
    <path d="M57 60 q3 -3 6 0" fill="none" stroke="#24262e" stroke-width="3"/>
    <circle cx="44" cy="62" r="3.5" fill="#24262e"/><circle cx="76" cy="62" r="3.5" fill="#24262e"/>
    <ellipse cx="33" cy="76" rx="7" ry="4.5" fill="#f2a7a0"/><ellipse cx="87" cy="76" rx="7" ry="4.5" fill="#f2a7a0"/>
    <path d="M55 74 q2.5 3 5 0 q2.5 3 5 0" fill="none" stroke="#24262e" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}

/** Builds Pip as a THREE.Group. Units: body about 2 wide, feet at y = -1. */
function buildPip(T) {
  const fur = new T.MeshPhysicalMaterial({ color: C.fur, roughness: 0.75, sheen: 1, sheenRoughness: 0.6, sheenColor: new T.Color(0xffffff) });
  const belly = new T.MeshPhysicalMaterial({ color: C.belly, roughness: 0.8, sheen: 0.6, sheenColor: new T.Color(0xffffff) });
  const pink = new T.MeshStandardMaterial({ color: C.pink, roughness: 0.6 });
  const inner = new T.MeshStandardMaterial({ color: C.inner, roughness: 0.7 });
  const ink = new T.MeshStandardMaterial({ color: C.ink, roughness: 0.35, metalness: 0.2 });
  const shine = new T.MeshBasicMaterial({ color: C.white });
  const sphere = (r, seg = 40) => new T.SphereGeometry(r, seg, Math.round(seg * 0.75));
  const mesh = (g, m, [x, y, z] = [0, 0, 0], [sx, sy, sz] = [1, 1, 1]) => {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    o.scale.set(sx, sy, sz);
    return o;
  };

  const root = new T.Group(); // moves (hop height), turns to face
  const squash = new T.Group(); // squash and stretch, pivot at the feet
  squash.position.y = -1;
  root.add(squash);
  const body = new T.Group();
  body.position.y = 1;
  squash.add(body);

  // body: one round blob (lower) + big head (upper), same fur, so they melt together
  body.add(mesh(sphere(1, 56), fur, [0, -0.2, 0], [1.04, 0.86, 0.94]));
  body.add(mesh(sphere(0.62), belly, [0, -0.32, 0.5], [1.05, 1, 0.62]));
  // feet
  for (const s of [-1, 1]) body.add(mesh(sphere(0.2), inner, [s * 0.42, -0.98, 0.32], [1.15, 0.45, 1.35]));

  const head = new T.Group();
  head.position.set(0, 0.72, 0.04);
  body.add(head);
  head.add(mesh(sphere(0.98, 64), fur, [0, 0, 0], [1.13, 0.9, 0.98]));

  // ears with pink inside
  for (const s of [-1, 1]) {
    const ear = new T.Group();
    ear.position.set(s * 0.66, 0.72, -0.08);
    ear.rotation.z = -s * 0.35;
    ear.add(mesh(sphere(0.3), fur, [0, 0, 0], [1, 1, 0.45]));
    ear.add(mesh(sphere(0.19), inner, [0, -0.01, 0.1], [1, 1, 0.3]));
    head.add(ear);
  }

  // eyes (blink by scaling y) with a small highlight
  const eyes = [];
  for (const s of [-1, 1]) {
    const eye = new T.Group();
    eye.position.set(s * 0.36, 0.08, 0.86);
    eye.add(mesh(sphere(0.085, 24), ink, [0, 0, 0], [1, 1.12, 0.7]));
    eye.add(mesh(sphere(0.026, 12), shine, [-0.025, 0.035, 0.055]));
    head.add(eye);
    eyes.push(eye);
  }

  // big round glasses
  const rim = new T.TorusGeometry(0.29, 0.03, 16, 64);
  for (const s of [-1, 1]) {
    const r = mesh(rim, ink, [s * 0.36, 0.07, 0.93]);
    r.rotation.y = s * 0.1;
    head.add(r);
    // temple towards the ear
    const tmp = mesh(new T.CylinderGeometry(0.018, 0.018, 0.5, 8), ink, [s * 0.74, 0.1, 0.6]);
    tmp.rotation.set(Math.PI / 2, 0, s * 0.55);
    head.add(tmp);
  }
  const bridge = mesh(new T.TorusGeometry(0.075, 0.025, 10, 24, Math.PI), ink, [0, 0.13, 1.0]);
  head.add(bridge);
  const lens = new T.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, roughness: 0, transmission: 0.2 });
  for (const s of [-1, 1]) {
    const l = mesh(new T.CircleGeometry(0.28, 40), lens, [s * 0.36, 0.07, 0.935]);
    l.rotation.y = s * 0.1;
    head.add(l);
  }

  // cheeks, nose, ω mouth
  for (const s of [-1, 1]) head.add(mesh(sphere(0.15, 24), pink, [s * 0.58, -0.2, 0.76], [1, 0.7, 0.35]));
  head.add(mesh(sphere(0.05, 16), pink, [0, -0.12, 0.98], [1.3, 0.9, 0.8]));
  const arc = new T.TorusGeometry(0.045, 0.012, 8, 16, Math.PI);
  for (const s of [-1, 1]) {
    const m = mesh(arc, ink, [s * 0.045, -0.2, 0.975]);
    m.rotation.z = Math.PI;
    head.add(m);
  }
  // whiskers
  const wg = new T.CylinderGeometry(0.008, 0.008, 0.42, 6);
  for (const s of [-1, 1])
    for (const [dy, rz] of [[-0.12, 0.12], [-0.2, -0.05]]) {
      const w = mesh(wg, ink, [s * 0.95, dy, 0.5]);
      w.rotation.set(0, s * 0.5, Math.PI / 2 + s * rz);
      head.add(w);
    }

  // paws held together in front of the chest (raised when cheering)
  const paws = [];
  for (const s of [-1, 1]) {
    const arm = new T.Group();
    arm.position.set(s * 0.4, -0.02, 0.7);
    arm.add(mesh(sphere(0.17, 24), fur, [-s * 0.16, -0.14, 0.18], [1, 0.85, 0.9]));
    body.add(arm);
    paws.push(arm);
  }
  return { root, squash, body, head, eyes, paws };
}

function shadowTexture(T) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, 'rgba(21,23,28,0.28)');
  grd.addColorStop(1, 'rgba(21,23,28,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}

/**
 * Mounts Pip in el (el gets a canvas filling it). opts.tap: react when tapped (default true).
 * Returns a promise for { hop(ms), cheer(), wiggle(), face(dir), destroy() }; actions resolve when done.
 */
export async function createPip(el, opts = {}) {
  let T;
  try {
    T = await loadThree();
    const test = document.createElement('canvas');
    if (!(test.getContext('webgl2') || test.getContext('webgl'))) throw new Error('no webgl');
  } catch {
    el.innerHTML = flatPip();
    const svg = el.firstElementChild;
    const anim = (cls, ms) => new Promise((r) => { svg.classList.remove(cls); void svg.offsetWidth; svg.classList.add(cls); setTimeout(r, ms); });
    return { hop: (ms = 520) => anim('hop', ms), cheer: () => anim('cheer', 900), wiggle: () => anim('wiggle', 500), face() {}, destroy() { el.innerHTML = ''; } };
  }

  const w = el.clientWidth || 120;
  const h = el.clientHeight || 150;
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }) // keeps the image for screenshots / share;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.NeutralToneMapping ?? T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  el.innerHTML = '';
  el.append(renderer.domElement);

  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(26, w / h, 0.1, 100);
  // ground at y = -1; frame Pip in the lower part, room above for jumps
  const span = 5.3; // visible height in world units
  cam.position.set(0, 0.9, span / (2 * Math.tan((26 * Math.PI) / 360)));
  cam.lookAt(0, 0.9 + (h / w > 1.1 ? 0.2 : 0), 0);

  scene.add(new T.HemisphereLight(0xffffff, 0xd8c7a8, 1.5));
  const key = new T.DirectionalLight(0xffffff, 2.2);
  key.position.set(2.5, 4, 5);
  scene.add(key);
  const rimL = new T.DirectionalLight(0xbcd0ff, 1.2);
  rimL.position.set(-4, 2, -3);
  scene.add(rimL);

  const pip = buildPip(T);
  pip.root.scale.setScalar(1);
  scene.add(pip.root);
  const shadow = new T.Mesh(new T.PlaneGeometry(2.6, 2.6), new T.MeshBasicMaterial({ map: shadowTexture(T), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.01;
  scene.add(shadow);

  // ---- animation state ----
  let action = null; // { type, t0, dur, resolve }
  let facing = 0; // target yaw
  let yaw = 0;
  let nextBlink = performance.now() + 1500;
  let blinkT0 = -1;
  let nextLook = performance.now() + 3000;
  let look = { y: 0, x: 0 };
  let lookTarget = { y: 0, x: 0 };
  let raf = 0;
  let alive = true;

  // actions also finish by timer, so a hidden tab (no animation frames) never leaves a hop hanging
  const start = (type, dur, extra = {}) =>
    new Promise((resolve) => {
      action?.resolve();
      let done = false;
      const fin = () => { if (!done) { done = true; resolve(); } };
      const a = { type, t0: performance.now(), dur, resolve: fin, ...extra };
      action = a;
      setTimeout(() => { if (action === a) action = null; fin(); }, dur + 80);
    });

  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    if (document.hidden) return;
    const s = now / 1000;
    let y = 0, sy = 1, sxz = 1, spin = 0, tilt = 0, arms = 0;

    // idle: breathe and sway
    sy = 1 + Math.sin(s * 2.2) * 0.018;
    sxz = 1 - Math.sin(s * 2.2) * 0.01;
    tilt = Math.sin(s * 0.9) * 0.03;

    if (action) {
      const p = clamp01((now - action.t0) / action.dur);
      if (action.type === 'hop') {
        // crouch → jump → land
        if (p < 0.2) { const q = ease(p / 0.2); sy = 1 - 0.2 * q; sxz = 1 + 0.12 * q; }
        else if (p < 0.82) { const q = (p - 0.2) / 0.62; y = Math.sin(Math.PI * q) * (action.h ?? 1.15); sy = 1 + 0.12 * Math.sin(Math.PI * q); sxz = 1 - 0.06 * Math.sin(Math.PI * q); arms = 0.5 * Math.sin(Math.PI * q); }
        else { const q = (p - 0.82) / 0.18; sy = 1 - 0.16 * Math.sin(Math.PI * q); sxz = 1 + 0.1 * Math.sin(Math.PI * q); }
      } else if (action.type === 'cheer') {
        // two jumps, the second one with a full turn, paws up
        const q = p < 0.5 ? p / 0.5 : (p - 0.5) / 0.5;
        y = Math.sin(Math.PI * q) * (p < 0.5 ? 0.8 : 1.3);
        sy = 1 + 0.1 * Math.sin(Math.PI * q);
        if (p >= 0.5) spin = ease(q) * Math.PI * 2;
        arms = Math.min(1, Math.sin(Math.PI * p) * 2);
      } else if (action.type === 'wiggle') {
        tilt = Math.sin(p * Math.PI * 6) * 0.18 * (1 - p);
        sy = 1 - 0.08 * Math.sin(p * Math.PI);
        sxz = 1 + 0.06 * Math.sin(p * Math.PI);
      } else if (action.type === 'drop') {
        // falls in from above and lands
        if (p < 0.6) { const q = p / 0.6; y = 3 * (1 - q * q); sy = 1.1; sxz = 0.94; }
        else { const q = (p - 0.6) / 0.4; sy = 1 - 0.22 * Math.sin(Math.PI * q) * (1 - q * 0.5); sxz = 1 + 0.12 * Math.sin(Math.PI * q); }
      }
      if (p >= 1) { const r = action.resolve; action = null; r(); }
    }

    // blink
    if (now > nextBlink && blinkT0 < 0) blinkT0 = now;
    let eyeY = 1;
    if (blinkT0 >= 0) {
      const b = (now - blinkT0) / 160;
      eyeY = b < 1 ? 1 - Math.sin(Math.PI * b) * 0.92 : 1;
      if (b >= 1) { blinkT0 = -1; nextBlink = now + 2200 + Math.random() * 3200; }
    }
    // look around now and then
    if (now > nextLook) {
      lookTarget = Math.random() < 0.4 ? { y: 0, x: 0 } : { y: (Math.random() - 0.5) * 0.7, x: (Math.random() - 0.4) * 0.25 };
      nextLook = now + 1800 + Math.random() * 3000;
    }
    look.y += (lookTarget.y - look.y) * 0.06;
    look.x += (lookTarget.x - look.x) * 0.06;
    yaw += (facing - yaw) * 0.08; // turn softly

    pip.root.position.y = y;
    pip.root.rotation.y = yaw + spin;
    pip.squash.scale.set(sxz, sy, sxz);
    pip.body.rotation.z = tilt;
    pip.head.rotation.y = look.y;
    pip.head.rotation.x = -look.x;
    for (const e of pip.eyes) e.scale.y = eyeY;
    pip.paws.forEach((a, i) => {
      const s2 = i ? 1 : -1;
      a.rotation.z = s2 * arms * 1.6;
      a.position.y = -0.02 + arms * 0.3;
    });
    const sh = 1 - Math.min(0.6, y * 0.3);
    shadow.scale.set(sh, sh, sh);
    shadow.material.opacity = sh;
    renderer.render(scene, cam);
  }
  raf = requestAnimationFrame(frame);

  const api = {
    hop: (ms = 560, h = 1.15) => start('hop', ms, { h }),
    cheer: () => start('cheer', 1300),
    wiggle: () => start('wiggle', 650),
    drop: () => start('drop', 850),
    /** dir: -1 left, 0 front, 1 right */
    face(dir) { facing = dir * 0.75; },
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      renderer.dispose();
      renderer.forceContextLoss?.();
      el.innerHTML = '';
    },
  };
  if (opts.tap !== false) {
    el.style.cursor = 'pointer';
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (action) return;
      (Math.random() < 0.35 ? api.cheer() : api.wiggle());
      navigator.vibrate?.(8);
    });
  }
  return api;
}

/** Small cheering Pip for end screens: <div class="pip-slot"></div> gets Pip, who cheers once. */
export async function mountCheer(root) {
  const slot = root.querySelector('.pip-slot');
  if (!slot) return;
  const p = await createPip(slot);
  if (!slot.isConnected) return p.destroy();
  await p.drop?.();
  if (slot.isConnected) p.cheer();
  const off = () => { if (!slot.isConnected) { p.destroy(); window.removeEventListener('hashchange', off); } };
  window.addEventListener('hashchange', () => setTimeout(off, 0));
}
