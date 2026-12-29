// Major, the plush burger, as a live 3D figure (three.js, built from shapes, no model file).
// The file and function names still say "Pip" (the figure's slot in the app); the figure itself is Major.
// createPip(el) puts a transparent canvas into el and returns controls: hop(), cheer(), thumbs(), wiggle(), face(dir), destroy().
// Without WebGL (or offline before three.js was cached) a flat SVG Major is shown instead.

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
let threeP = null;
const loadThree = () => (threeP ??= import(THREE_URL));

// colours taken from photos of the real Major
const C = {
  bun: 0xf8c795,
  bunLow: 0xffdccf,
  mayo: 0xf4e6d3,
  tomato: 0xe2303f,
  tomatoLight: 0xf6a5a0,
  pickle: 0x6b7a24,
  pickleLight: 0xb9b545,
  cheese: 0xffb20a,
  patty: 0x80503a,
  lettuce: 0x6b8a6a,
  arm: 0x5d3c32,
  ink: 0x1d1a1a,
  white: 0xffffff,
};

const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));

export function flatPip() {
  return `<svg class="pip-flat" viewBox="0 0 120 130" aria-hidden="true">
    <ellipse cx="60" cy="124" rx="32" ry="5" fill="rgba(21,23,28,.12)"/>
    <g transform="matrix(1 0 0 .95 0 6.2)">
    <g class="arme" fill="#4f322a" transform="translate(0 -5)"><path d="M24 72 Q10 74 3 86 Q0 93 6 95 Q11 96 13 91 Q14 97 17 95 Q19 92 17 88 L28 82Z"/><path d="M96 72 Q110 74 117 86 Q120 93 114 95 Q109 96 107 91 Q106 97 103 95 Q101 92 103 88 L92 82Z"/></g>
    <path d="M20 96 Q18 124 60 124 Q102 124 100 96Z" fill="#dbb3a0"/>
    <path d="M17 98 q4 -7 9 -2 q6 -5 11 1 q6 -5 12 1 q5 -5 11 0 q6 -5 11 0 q6 -6 12 -1 q5 -6 11 -1 q5 -5 9 2 q-1 8 -8 6 q-6 6 -12 1 q-6 6 -12 1 q-5 5 -11 1 q-6 4 -11 -1 q-6 5 -12 -1 q-6 5 -12 -1 q-7 2 -8 -6z" fill="#5f7a5e"/>
    <rect x="18" y="80" width="84" height="19" rx="9" fill="#70432e"/>
    <path d="M17 77 H103 V86 Q99 99 93 97 Q86 94 81 86 Q70 96 60 96 Q50 96 39 86 Q34 94 27 97 Q21 99 17 86Z" fill="#f2aa12"/>
    <rect x="19" y="66" width="82" height="13" rx="6.5" fill="#f4e6d3"/>
    <ellipse cx="25" cy="75" rx="11" ry="6.5" fill="#d63442"/><ellipse cx="95" cy="75" rx="11" ry="6.5" fill="#d63442"/>
    <ellipse cx="60" cy="76" rx="26" ry="6.5" fill="#66731f"/><ellipse cx="60" cy="77.5" rx="17" ry="2.6" fill="#aba83c"/>
    <path d="M15 57 Q15 26 60 26 Q105 26 105 57 Q105 71 90 71 H30 Q15 71 15 57Z" fill="#e6b57c"/>
    <path d="M59 26.5 Q34 38 31 70 M61 26.5 Q86 38 89 70" fill="none" stroke="#b98a56" stroke-width="1" opacity=".6"/>
    <ellipse cx="49" cy="51" rx="3.2" ry="3.7" fill="#1d1a1a"/><ellipse cx="71" cy="51" rx="3.2" ry="3.7" fill="#1d1a1a"/>
    <circle cx="48" cy="49.6" r="1" fill="#fff"/><circle cx="70" cy="49.6" r="1" fill="#fff"/>
    <path d="M53.5 56.5 Q60 65 66.5 56.5" fill="none" stroke="#1d1a1a" stroke-width="2" stroke-linecap="round"/>
    <g class="daumen" fill="#4f322a" style="display:none"><g transform="translate(20 84) scale(1 1)"><path d="M-3.5 -6 Q-4.5 -14 0 -14 Q4.5 -14 4 -6Z"/><rect x="-10" y="-8" width="20" height="17" rx="8"/><path d="M-4 -2.5h11M-4 1h11M-4 4.5h10" fill="none" stroke="#38221c" stroke-width="1" stroke-linecap="round"/></g><g transform="translate(100 84) scale(-1 1)"><path d="M-3.5 -6 Q-4.5 -14 0 -14 Q4.5 -14 4 -6Z"/><rect x="-10" y="-8" width="20" height="17" rx="8"/><path d="M-4 -2.5h11M-4 1h11M-4 4.5h10" fill="none" stroke="#38221c" stroke-width="1" stroke-linecap="round"/></g></g>
  </g></svg>`;
}

/** Soft speckle for plush and felt (bump map), and stripes for corduroy. */
function clothTexture(T, size, soft) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#808080';
  g.fillRect(0, 0, size, size);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < size * soft; i++) {
    const v = Math.round(rnd() * 255);
    g.strokeStyle = `rgba(${v},${v},${v},.5)`;
    g.lineWidth = 1 + rnd() * 1.5;
    const x = rnd() * size, y = rnd() * size;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 4, y + 3 + rnd() * 5); g.stroke();
  }
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}

/** Random hair tips for the plush layers: bright = long hair. */
function hairTexture(T) {
  const n = 128, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d'), img = g.createImageData(n, n);
  let seed = 11;
  for (let i = 0; i < n * n; i++) {
    seed = (seed * 16807) % 2147483647;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 40 + (seed / 2147483647) * 215;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(3, 1);
  return t;
}

/** Builds Major as a THREE.Group. Units: body about 2.3 wide, bottom at y = -1. Angle 0 is the front. */
function buildPip(T) {
  const plushMap = clothTexture(T, 256, 24);
  plushMap.repeat.set(6, 3);
  const feltMap = clothTexture(T, 128, 30);
  feltMap.repeat.set(12, 3);
  const cloth = (color, map, bump, extra = {}) =>
    new T.MeshPhysicalMaterial({ color, roughness: 0.95, bumpMap: map, bumpScale: bump, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new T.Color(color).lerp(new T.Color(0xffffff), 0.5), ...extra });
  const tint = { vertexColors: true };
  const M = {
    bun: cloth(C.bun, plushMap, 1.2, tint),
    bunLow: cloth(C.bunLow, plushMap, 1.2, tint),
    mayo: cloth(C.mayo, plushMap, 2, tint),
    patty: cloth(C.patty, plushMap, 4, tint),
    cheese: cloth(C.cheese, feltMap, 1.6, { ...tint, sheen: 0.15, roughness: 1 }),
    lettuce: cloth(C.lettuce, feltMap, 1.6, { ...tint, sheen: 0.25, roughness: 1, side: T.DoubleSide }),
    slice: cloth(0xffffff, feltMap, 1.8, { ...tint, sheen: 0.15, roughness: 1 }),
    arm: cloth(C.arm, feltMap, 0.8, { ...tint, sheen: 0.3 }),
    thumb: cloth(C.arm, feltMap, 0.8, { sheen: 0.3 }),
    ink: new T.MeshPhysicalMaterial({ color: C.ink, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 }),
    thread: new T.MeshStandardMaterial({ color: C.ink, roughness: 0.8 }),
    shine: new T.MeshBasicMaterial({ color: C.white }),
  };

  /** Surface from fn(u, v) → [x, y, z], u and v from 0 to 1; col(u, v) → THREE.Color tints it. */
  const surf = (nu, nv, fn, mat, col) => {
    const pos = [], uv = [], idx = [], rgb = [];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv;
        pos.push(...fn(u, v));
        uv.push(u, v);
        if (col) { const k = col(u, v); rgb.push(k.r, k.g, k.b); }
        if (i < nu && j < nv) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    if (col) g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // close the seam where u = 0 meets u = 1
    const n = g.attributes.normal, p = g.attributes.position;
    for (let j = 0; j <= nv; j++) {
      const a = j * (nu + 1), b = a + nu;
      if (Math.hypot(p.getX(a) - p.getX(b), p.getY(a) - p.getY(b), p.getZ(a) - p.getZ(b)) > 1e-4) continue;
      const v = new T.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
      n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z);
    }
    const o = new T.Mesh(g, mat);
    o.castShadow = o.receiveShadow = true;
    return o;
  };
  /** Plush: thin layers of hair tips over a surface, fewer hairs the further out; dark at the roots, light at the tips.
   *  rep: how often the hair pattern repeats around and across the part. */
  const hairMap = hairTexture(T);
  const plush = (base, color, len, rep, layers = 7) => {
    const out = new T.Group(), map = hairMap.clone();
    map.repeat.set(...rep);
    out.add(base);
    for (let k = 1; k <= layers; k++) {
      const q = k / layers, g = base.geometry.clone(), p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        // the pile lies in soft waves, as if stroked by hand, and hangs a little
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), sway = len * q * q * 0.6;
        const wx = Math.sin(y * 7 + z * 5) * sway, wy = (Math.sin(x * 6 - z * 4) * 0.5 - 0.7) * sway;
        p.setXYZ(i, x + n.getX(i) * len * q + wx, y + n.getY(i) * len * q + wy, z + n.getZ(i) * len * q);
      }
      const tone = new T.Color(color).multiplyScalar(0.78 + 0.34 * q);
      const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: tone, roughness: 1, alphaMap: map, alphaTest: 0.2 + 0.62 * q, vertexColors: true }));
      m.receiveShadow = true;
      out.add(m);
    }
    return out;
  };
  const TAU = Math.PI * 2;
  const pow = (x, e) => Math.sign(x) * Math.abs(x) ** e;
  /** Ring around the burger: cross-section fn(angle, t) → [radius, y], t runs once around the section. */
  const ring = (nu, nv, fn, mat, col) => surf(nu, nv, (u, v) => { const a = u * TAU - Math.PI, [r, y] = fn(a, v * TAU); return [Math.sin(a) * r, y, Math.cos(a) * r]; }, mat, col && ((u, v) => col(u * TAU - Math.PI, v * TAU)));
  const grey = (k) => new T.Color(k, k, k); // shade in the folds between the layers
  /** Slice lying against the burger: centred at angle a0, half as wide as `half` (radians). */
  const slice = (a0, half, R, y0, ry, rr, col) => surf(48, 24, (u, v) => {
    const q = u * 2 - 1, w = Math.sqrt(Math.max(0, 1 - Math.abs(q) ** 2.4)), t = v * TAU, a = a0 + q * half;
    const r = R + Math.cos(t) * rr * w;
    return [Math.sin(a) * r, y0 + Math.sin(t) * ry * w, Math.cos(a) * r];
  }, M.slice, col);
  const sphere = (r, seg = 32) => new T.SphereGeometry(r, seg, Math.round(seg * 0.75));
  const mesh = (g, m, [x, y, z] = [0, 0, 0], [sx, sy, sz] = [1, 1, 1]) => {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    o.scale.set(sx, sy, sz);
    return o;
  };

  const root = new T.Group(); // moves (hop height), turns to face
  const squash = new T.Group(); // squash and stretch, pivot at the bottom
  squash.position.y = -1;
  root.add(squash);
  const body = new T.Group();
  const SIZE = 1.1; // fills the canvas, arms included
  body.scale.set(SIZE, SIZE * 0.98, SIZE);
  body.position.y = SIZE * 0.98;
  squash.add(body);

  // lower bun: a bowl, flat enough underneath to sit
  body.add(plush(surf(96, 28, (u, v) => {
    const a = u * TAU - Math.PI, t = -Math.PI / 2 + v * Math.PI * 0.47;
    const r = 1.03 * pow(Math.cos(t), 0.78) * (1 - 0.13 * ease(clamp01((v - 0.7) / 0.3))), y = -0.36 + 0.64 * pow(Math.sin(t), 0.95);
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  }, M.bunLow, (u, v) => grey(1.12 - 0.4 * ease(clamp01((v - 0.8) / 0.2)))), C.bunLow, 0.06, [4, 1.2]));
  // lettuce: a ruffled band that hangs over the lower bun
  body.add(ring(220, 14, (a, t) => {
    const f = Math.sin(a * 10 + Math.sin(a * 3) * 0.9), out = (1 + Math.cos(t)) / 2;
    return [0.93 + 0.21 * out + 0.065 * f * out, -0.41 - 0.1 * out + Math.sin(t) * 0.08 + 0.045 * Math.cos(a * 10 + Math.sin(a * 3) * 0.9) * out];
  }, M.lettuce, (a, t) => grey(0.5 + 0.5 * ease((1 + Math.cos(t)) / 2) + 0.08 * Math.sin(a * 10 + Math.sin(a * 3) * 0.9))));
  // patty
  body.add(plush(ring(120, 20, (a, t) => {
    const k = 1 + 0.012 * Math.sin(a * 17) + 0.01 * Math.sin(a * 29 + t * 3);
    return [(0.72 + 0.4 * pow(Math.cos(t), 0.7)) * k, -0.2 + 0.25 * pow(Math.sin(t), 0.8)];
  }, M.patty, (a, t) => grey(0.72 + 0.3 * Math.max(0, Math.cos(t)) + 0.1 * Math.sin(a * 23 + t * 2) * Math.sin(a * 9))), C.patty, 0.05, [3, 0.8], 5));
  // cheese: six soft corners, one of them in front
  body.add(ring(240, 20, (a, t) => {
    const low = -0.02 - (0.32 + 0.05 * Math.sin(a * 2 + 0.7)) * Math.abs(Math.cos(a * 3 + 0.12 * Math.sin(a * 2))) ** 0.85; // no two corners alike
    const v = (1 + Math.sin(t)) / 2, y = low + (0.17 - low) * v;
    const belly = 1.12 + 0.05 * Math.sin(Math.PI * Math.min(1, v * 1.1)) + 0.03 * (1 - v);
    return [belly + 0.035 * pow(Math.cos(t), 0.6), y];
  }, M.cheese, (a, t) => grey(1 - 0.3 * clamp01(Math.sin(t) * 1.6 - 0.6))));
  body.add(ring(72, 16, (a, t) => [0.68 + 0.44 * Math.cos(t), 0.15 + 0.06 * Math.sin(t)], M.cheese, () => grey(0.7)));
  // mayonnaise
  body.add(plush(ring(120, 16, (a, t) => [0.62 + 0.49 * pow(Math.cos(t), 0.7), 0.27 + 0.02 * Math.sin(a * 7) + 0.16 * Math.sin(t)], M.mayo, (a, t) => grey(1 - 0.35 * Math.abs(Math.sin(t)) ** 2)), C.mayo, 0.04, [4, 0.6], 4));
  // pickle in front, a tomato slice on each side
  const mix = (a, b, k) => new T.Color(a).lerp(new T.Color(b), clamp01(k));
  body.add(plush(slice(0, 0.64, 1.04, 0.2, 0.19, 0.2, (u, v) => mix(C.pickle, C.pickleLight, 1.5 * Math.exp(-(((v - 0.97) % 1) ** 2) * 160) * Math.sin(Math.PI * u) + 0.12 * Math.sin(u * 60))), 0xffffff, 0.035, [1, 0.5], 4));
  for (const s of [-1, 1])
    body.add(slice(s * 1.5, 0.66, 1.05, 0.19, 0.18, 0.22, (u, v) => mix(C.tomato, C.tomatoLight, v > 0.1 && v < 0.42 ? Math.sin(Math.PI * u) * Math.sin(((v - 0.1) / 0.32) * Math.PI) : 0)));

  // upper bun with the face; it turns when Major looks around
  const head = new T.Group();
  head.position.set(0, 0.24, 0);
  body.add(head);
  const DOME = 0.7; // height of the upper bun above its widest line
  const bunR = (t) => 1.17 * pow(Math.cos(t), 0.8);
  const bunY = (t) => (t > 0 ? 0.36 + DOME * Math.sin(t) : 0.36 + 0.36 * pow(Math.sin(t), 0.9));
  head.add(plush(surf(150, 40, (u, v) => {
    const a = u * TAU - Math.PI, t = -Math.PI / 2 + v * Math.PI;
    // five plush panels: the fabric pinches in at each seam
    const d = Math.abs(((((a / TAU) * 5 + 0.5) % 1) + 1) % 1 ), e = Math.min(d, 1 - d);
    const pinch = 1 - 0.028 * Math.exp(-((e / 0.035) ** 2)) * clamp01(Math.sin(t) + 0.9);
    const r = bunR(t) * pinch * (1 + 0.009 * Math.sin(a * 2 + 1) + 0.007 * Math.sin(a * 3 + t * 2)); // hand-stuffed, not quite round
    return [Math.sin(a) * r, bunY(t) * (0.5 + 0.5 * pinch), Math.cos(a) * r];
  }, M.bun, (u, v) => {
    const d = (((u - 0.5) * 5 + 0.5) % 1 + 1) % 1, e = Math.min(d, 1 - d), t = -Math.PI / 2 + v * Math.PI;
    return grey((1 - 0.3 * Math.exp(-((e / 0.018) ** 2)) * clamp01(Math.sin(t) + 0.9)) * (1 - 0.4 * clamp01(-Math.sin(t))));
  }), C.bun, 0.06, [5, 2]));

  // eyes (blink by scaling y) with a small highlight, and the stitched smile; all lie on the bun
  const onBun = (x, y, lift = 0) => { const q = (y - 0.36) / (y > 0.36 ? DOME : 0.36), t = Math.asin(q > 0 ? q : -((-q) ** (1 / 0.9))), r = bunR(t) + lift; return [x, bunY(t), Math.sqrt(Math.max(0, r * r - x * x))]; };
  const eyes = [];
  for (const s of [-1, 1]) {
    const eye = new T.Group();
    eye.position.set(...onBun(s * 0.29, 0.51, 0.055));
    eye.rotation.y = s * 0.25;
    eye.add(mesh(sphere(0.078, 24), M.ink, [0, 0, 0], [0.92, 1.12, 0.7]));
    eye.add(mesh(sphere(0.019, 12), M.shine, [-0.024, 0.036, 0.05]));
    head.add(eye);
    eyes.push(eye);
  }
  const smile = [];
  for (let i = 0; i <= 14; i++) {
    const q = (i / 14) * 2 - 1;
    smile.push(new T.Vector3(...onBun(q * 0.17, 0.42 - 0.17 * Math.sqrt(1 - q * q * 0.98), 0.075)));
  }
  head.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(smile), 40, 0.019, 8), M.thread));
  for (const p of [smile[0], smile[14]]) head.add(mesh(sphere(0.019, 10), M.thread, p.toArray()));

  // corduroy arms with a thumb, hanging at the sides (raised when cheering)
  const paws = [];
  for (const s of [-1, 1]) {
    const arm = new T.Group();
    arm.position.set(s * 1.08, 0.3, 0.02);
    arm.rotation.order = 'YZX'; // roll around its own length first, then lift, then swing forward
    arm.add(surf(120, 26, (u, v) => {
      const a = u * TAU, end = v > 0.8 ? Math.sqrt(Math.max(0, 1 - ((v - 0.8) / 0.2) ** 2)) : 1;
      const r = (0.115 + 0.065 * ease(clamp01(v * 1.3))) * end * (1 + 0.035 * Math.cos(a * 20));
      return [s * v * 0.8, Math.cos(a) * r - 0.1 * v * v, s * Math.sin(a) * r * 0.8];
    }, M.arm, (u) => grey(0.95 + 0.17 * Math.cos(u * TAU * 20))));
    const thumb = mesh(sphere(0.085, 20), M.thumb, [s * 0.47, -0.2, 0.03], [0.85, 1.25, 0.85]);
    thumb.rotation.z = s * 0.35;
    arm.add(thumb);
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
 * Mounts Major in el (el gets a canvas filling it). opts.tap: react when tapped (default true).
 * Returns a promise for { hop(ms), cheer(), thumbs(), wiggle(), face(dir), destroy() }; actions resolve when done.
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
    return { hop: (ms = 520) => anim('hop', ms), cheer: () => anim('cheer', 900), wiggle: () => anim('wiggle', 500),
      async thumbs() {
        const show = (on) => { svg.querySelector('.arme').style.display = on ? 'none' : ''; svg.querySelector('.daumen').style.display = on ? '' : 'none'; };
        show(true); await anim('hop', 2000); show(false);
      },
      face() {}, destroy() { el.innerHTML = ''; } };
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

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  scene.add(new T.HemisphereLight(0xfffaf2, 0xf2dccb, 2.1));
  const key = new T.DirectionalLight(0xfff3e2, 2.5);
  key.position.set(1.8, 5, 4.5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -2.4, right: 2.4, top: 3.6, bottom: -2.4, near: 0.5, far: 14 });
  key.shadow.normalBias = 0.05;
  key.shadow.radius = 5;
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
    let y = 0, sy = 1, sxz = 1, spin = 0, tilt = 0, arms = 0, up = 0; // up: thumbs-up pose, 0 to 1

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
      } else if (action.type === 'thumbs') {
        // arms forward, thumbs up, two small nods, then back
        up = ease(clamp01(p / 0.2)) * (1 - ease(clamp01((p - 0.82) / 0.18)));
        const q = clamp01((p - 0.2) / 0.5);
        sy = 1 - 0.05 * Math.abs(Math.sin(Math.PI * 2 * q));
        sxz = 1 + 0.03 * Math.abs(Math.sin(Math.PI * 2 * q));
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
    pip.head.rotation.y = look.y * (1 - up);
    pip.head.rotation.x = -look.x * 0.4 * (1 - up); // only a little, or the bun would lift off
    for (const e of pip.eyes) e.scale.y = eyeY;
    pip.paws.forEach((a, i) => {
      const s2 = i ? 1 : -1;
      const rest = -0.42 + arms * 1.35 + Math.sin(s * 1.6 + i) * 0.04;
      a.rotation.set(-Math.PI * up, -s2 * 0.75 * up, s2 * (rest * (1 - up) - 0.06 * up)); // diagonal, so the fist does not hide the thumb; the arm turns over with the thumb passing in front, the thumb stays as sewn
      a.position.set(s2 * (1.08 - 0.1 * up), 0.3 - 0.12 * up, 0.02 + 0.42 * up);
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
    /** arms stretched forward, thumbs up */
    thumbs() { facing = 0; return start('thumbs', 2400); }, // always towards the viewer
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
      const z = Math.random();
      if (z < 0.4) api.thumbs(); else if (z < 0.65) api.cheer(); else api.wiggle();
      navigator.vibrate?.(8);
    });
  }
  return api;
}

/** Small cheering Major for end screens: <div class="pip-slot"></div> gets Major, who cheers once. */
export async function mountCheer(root) {
  const slot = root.querySelector('.pip-slot');
  if (!slot) return;
  const p = await createPip(slot);
  if (!slot.isConnected) return p.destroy();
  await p.drop?.();
  if (slot.isConnected) p.cheer().then(() => slot.isConnected && p.thumbs());
  const off = () => { if (!slot.isConnected) { p.destroy(); window.removeEventListener('hashchange', off); } };
  window.addEventListener('hashchange', () => setTimeout(off, 0));
}
