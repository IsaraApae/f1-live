// The Driver view's own renderer: the broadcast onboard drawn by three.js on its own canvas, so it can do what drawing inside
// MapLibre can't: shadows from the real sun (worked out from the session's time and the circuit's place) or floodlights at
// night, a sky that the paint and visor reflect, asphalt with a rubbered line, painted edges and kerbs, barriers with
// hoardings, catch fencing, grandstands, the pit wall and garages, braking boards and a start gantry, all built from the
// circuit's outline; then a camera's look: motion blur from the camera's own movement (worked out from depth, and never
// on the cockpit, which moves with the lens), bloom, a lens's fall-off, fringing and grain.
// The car is the same Blender model, split so its body rolls and pitches on its suspension while the wheels stay on the
// road and the front ones steer. Everything is generated here: nothing more to download than three.js and the model.
// The Road and Heli views use it too (rig.chase): the same world from a camera behind or above the car, which is drawn whole,
// stays sharp (only the world beyond it smears) and has a tag over every car in sight, as the map's tags were.
// If anything here can't load, js/geomap.js keeps drawing these views on the map as before.
import { painter, paintsOf } from "./cockpit-paint.js";
import { realWorld, packUrl } from "./trackworld.js";
import { loadModel, GIVEN, WHEEL_PARTS, WHEEL_DETAIL, driverDisplay } from "./car3d.js";

const CDN = "https://cdn.jsdelivr.net/npm/three@0.187.0/";
const THREE = CDN + "+esm", addon = p => CDN + "examples/jsm/" + p + "/+esm";   // (the same three as js/car3d.js)

const ROAD = 7;          // half the track's width (metres)
const STEP = 2;          // the outline is rebuilt every 2 m
const SHUTTER = 1 / 120; // a broadcast onboard's exposure (s): how far the world smears in one frame
const COCKPIT = 2.3;     // closer than this (m) is the car itself: it moves with the camera, so it never blurs
// circuits whose walls stand right at the track's edge, and ones with walls close in places
const STREET = /monaco|azerbaijan|baku|singapore|marina bay|saudi|jeddah|las vegas|madrid|madring/i;
const SEMI = /miami|australia|albert park|canad|montr/i;
const DESERT = /bahrain|sakhir|saudi|jeddah|qatar|losail|abu dhabi|yas|las vegas/i;

// ---------- small tools ----------
function seeded(seed) { return () => { seed |= 0; seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// smooth noise that wraps at the edges (so textures tile): cells across, fractal octaves
function noise(w, h, cells, octaves, rnd) {
  const out = new Float32Array(w * h);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++, cells *= 2, amp *= .5) {
    const cw = cells, ch = Math.max(1, Math.round(cells * h / w)), g = new Float32Array(cw * ch).map(rnd);
    for (let y = 0; y < h; y++) {
      const fy = y / h * ch, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < w; x++) {
        const fx = x / w * cw, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
        const a = g[y0 % ch * cw + x0 % cw], b = g[y0 % ch * cw + (x0 + 1) % cw], c = g[(y0 + 1) % ch * cw + x0 % cw], d = g[(y0 + 1) % ch * cw + (x0 + 1) % cw];
        out[y * w + x] += amp * ((a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy);
      }
    }
    total += amp;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

// ---------- textures, all drawn here ----------
const breathe = () => new Promise(done => setTimeout(done));   // (lets the page draw and answer taps between two pieces of work)
async function textures(T, size) {
  const made = [];
  const tex = (canvas, { srgb = true, wrapS = true, wrapT = true } = {}) => {
    const t = new T.CanvasTexture(canvas);
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    t.wrapS = wrapS ? T.RepeatWrapping : T.ClampToEdgeWrapping; t.wrapT = wrapT ? T.RepeatWrapping : T.ClampToEdgeWrapping;
    t.anisotropy = 8; made.push(t); return t;
  };
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const pixels = (w, h, fill) => {   // fill(i, x, y) -> [r, g, b, a] (0..255)
    const c = canvas(w, h), x = c.getContext("2d"), img = x.createImageData(w, h), d = img.data;
    for (let y = 0, i = 0; y < h; y++) for (let k = 0; k < w; k++, i++) { const p = fill(i, k, y); d[i * 4] = p[0]; d[i * 4 + 1] = p[1]; d[i * 4 + 2] = p[2]; d[i * 4 + 3] = p[3] ?? 255; }
    x.putImageData(img, 0, 0); return c;
  };
  const normalFrom = (hgt, w, h, k) => pixels(w, h, (i, x, y) => {   // a normal map from a height field (k: how steep)
    const l = hgt[y * w + (x + w - 1) % w], r = hgt[y * w + (x + 1) % w], u = hgt[(y + h - 1) % h * w + x], dn = hgt[(y + 1) % h * w + x];
    const nx = (l - r) * k, ny = (u - dn) * k, L = Math.hypot(nx, ny, 1);
    return [(nx / L * .5 + .5) * 255, (ny / L * .5 + .5) * 255, (1 / L * .5 + .5) * 255];
  });
  const rnd = seeded(20261203), N = size;

  // asphalt across the whole track (u: one edge to the other, 14 m; v: 14 m along): stones, a rubbered racing line in the
  // middle with tyre streaks, a painted white line at each edge
  const blot = noise(N, N, 6, 4, rnd); await breathe();
  const fine = noise(N, N, 96, 2, rnd); await breathe();
  const streak = noise(N, 8, 220, 1, rnd), wear = noise(N, N, 40, 2, rnd); await breathe();
  const aHeight = new Float32Array(N * N), aRough = [];
  const asphalt = pixels(N, N, (i, x, y) => {
    const u = x / N, stone = rnd(), lit = stone > .93 ? .07 : stone < .05 ? -.05 : 0;
    const line = u < .022 || u > .978, worn = wear[i] > .62;
    const rubber = smooth(.24, .36, u) * (1 - smooth(.64, .76, u)) * (.6 + .4 * blot[i]);
    let v = .25 + (blot[i] - .5) * .07 + (fine[i] - .5) * .09 + lit;
    v *= 1 - rubber * (.32 + .25 * streak[x]);
    if (line) v = worn ? .62 : .8;
    aHeight[i] = line ? .3 : (fine[i] + (stone > .9 ? .6 : 0)) * (1 - rubber * .6);
    aRough[i] = line ? .55 : .92 - rubber * .2;
    return [v * 255 * 1.02, v * 255, v * 255 * .97];   // (a touch warm: the sky's own blue comes in from the light)
  });
  await breathe();
  const asphaltRough = pixels(N, N, i => [255, aRough[i] * 255, 255]);
  await breathe();
  const asphaltNormal = normalFrom(aHeight, N, N, 2.2);

  await breathe();
  // the painted verge outside the white line (permanent circuits): green on asphalt, grimy
  const verge = pixels(N / 2, N / 2, (i, x, y) => { const n = fine[(y * 2) * N + x * 2], v = .5 + (n - .5) * .3; return [44 * v * 1.4, 112 * v * 1.4, 64 * v * 1.4]; });
  await breathe();
  // a kerb: one red and one white block (2 m along), ridged across
  const kerbH = new Float32Array(256 * 64);
  const kerb = pixels(256, 64, (i, x, y) => {
    const red = x < 128, ridge = Math.abs(((y / 64) * 6) % 1 - .5);
    kerbH[i] = ridge;
    const dirt = .85 + .15 * fine[(y * 8) * N + x * 2 % N];
    return red ? [205 * dirt, 32 * dirt, 40 * dirt] : [238 * dirt, 238 * dirt, 234 * dirt];
  });
  const kerbNormal = normalFrom(kerbH, 256, 64, 3);
  await breathe();
  const grassBase = noise(256, 256, 8, 4, rnd), grassFine = noise(256, 256, 64, 2, rnd);
  const grass = (desert) => pixels(256, 256, i => {
    const v = .75 + (grassBase[i] - .5) * .4 + (grassFine[i] - .5) * .3;
    return desert ? [196 * v, 168 * v, 124 * v] : [70 * v, 108 * v, 52 * v];
  });
  await breathe();
  const gravel = pixels(256, 256, i => { const s = rnd(), v = .8 + (grassFine[i] - .5) * .3 + (s > .8 ? .15 : s < .2 ? -.15 : 0); return [214 * v, 196 * v, 160 * v]; });

  await breathe();
  // the concrete wall's face, 16 m by 1 m: stained concrete with a band of blank hoardings along its top (plain coloured
  // panels: no brands, real or made up)
  const BOARDS = ["#0d2a6b", "#f2f2f2", "#101113", "#c8102e", "#00785c", "#ffffff", "#1b1b1d", "#f36f21"];
  const wallCanvas = canvas(1024, 64), wx = wallCanvas.getContext("2d");
  wx.fillStyle = "#a9a9a4"; wx.fillRect(0, 0, 1024, 64);
  for (let i = 0; i < 2000; i++) { wx.fillStyle = `rgba(${rnd() < .5 ? "40,40,38" : "230,230,225"},${rnd() * .08})`; wx.fillRect(rnd() * 1024, rnd() * 64, 2 + rnd() * 30, 1 + rnd() * 6); }
  wx.fillStyle = "rgba(30,30,28,.35)"; wx.fillRect(0, 60, 1024, 4);   // grime at the foot
  for (let k = 0; k < 4; k++) {   // four 4 m hoardings
    wx.fillStyle = BOARDS[Math.floor(rnd() * BOARDS.length)]; wx.fillRect(k * 256 + 2, 4, 252, 30);
  }
  const wall = tex(wallCanvas);
  // TecPro-style blocks on the outside of corners: blue, white and red, 1.5 m each
  const tecCanvas = canvas(256, 64), tx = tecCanvas.getContext("2d");
  ["#1f4fb8", "#f1f1ef", "#cf2027", "#f1f1ef"].forEach((c, k) => { tx.fillStyle = c; tx.fillRect(k * 64, 0, 64, 64); tx.fillStyle = "rgba(0,0,0,.25)"; tx.fillRect(k * 64, 0, 2, 64); tx.fillRect(k * 64, 30, 64, 2); });
  const tecpro = tex(tecCanvas);
  // diamond wire mesh (alpha), 24 cm square
  const meshCanvas = pixels(64, 64, (i, x, y) => { const a = Math.abs(((x + y) % 32) - 16) < 1.6 || Math.abs(((x - y + 64) % 32) - 16) < 1.6; return [190, 192, 196, a ? 255 : 0]; });
  const fence = tex(meshCanvas);
  await breathe();
  // a grandstand: rows of seats and people
  const crowdCanvas = canvas(512, 256), cx = crowdCanvas.getContext("2d");
  cx.fillStyle = "#30333b"; cx.fillRect(0, 0, 512, 256);
  const shirts = ["#e10600", "#ff8000", "#27f4d2", "#3671c6", "#ffffff", "#111111", "#f5c400", "#229971", "#c0c0c0", "#ff87bc"];
  for (let r = 0; r < 16; r++) for (let s = 0; s < 64; s++) {
    if (rnd() < .18) continue;
    cx.fillStyle = shirts[Math.floor(rnd() * shirts.length)]; cx.fillRect(s * 8 + 1, r * 16 + 6, 6, 8);
    cx.fillStyle = ["#e0b49a", "#a87458", "#6b4532", "#f1d0b5"][Math.floor(rnd() * 4)]; cx.fillRect(s * 8 + 2, r * 16 + 2, 4, 4);
  }
  const crowd = tex(crowdCanvas);
  // carbon twill (a normal map, 2 cm repeat): drawn across the bodywork's own coordinates by the carbon material
  const carbonH = new Float32Array(64 * 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const t = ((Math.floor(x / 8) + Math.floor(y / 8)) % 2), f = t ? (x % 8) / 8 : (y % 8) / 8; carbonH[y * 64 + x] = Math.sin(f * Math.PI) * .5 + t * .2; }
  const carbon = tex(normalFrom(carbonH, 64, 64, 1.2), { srgb: false });

  const out = {
    asphalt: tex(asphalt, { wrapS: false }), asphaltRough: tex(asphaltRough, { srgb: false, wrapS: false }), asphaltNormal: tex(asphaltNormal, { srgb: false, wrapS: false }),
    verge: tex(verge), kerb: tex(kerb), kerbNormal: tex(kerbNormal, { srgb: false }), grass: tex(grass(false)), sand: tex(grass(true)), gravel: tex(gravel),
    wall, tecpro, fence, crowd, carbon,
    board(text) {   // a braking-distance board
      const c = canvas(64, 96), x = c.getContext("2d");
      x.fillStyle = "#f4f4f4"; x.fillRect(0, 0, 64, 96); x.fillStyle = "#111"; x.fillRect(4, 4, 56, 88); x.fillStyle = "#f4f4f4";
      x.font = "900 34px system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, 32, 48);
      return tex(c);
    },
    dispose() { for (const t of made) t.dispose(); }
  };
  return out;
}

// ---------- where the sun is (degrees above the horizon, and which way) for a moment and a place ----------
export function sunAt(t, lat, lng) {
  const d = (t - 946728000000) / 864e5, rad = Math.PI / 180;   // days since 1 Jan 2000, 12:00 UTC
  const g = (357.529 + .98560028 * d) * rad, q = 280.459 + .98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * rad, e = (23.439 - .00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  const H = (gmst * 15 + lng) * rad - ra, la = lat * rad;
  const alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(H));   // from north, clockwise
  return { alt: alt / rad, az: az / rad, dir: [Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)] };   // (east, up, south)
}

// ---------- the circuit, in metres: an even, smooth centreline with what's beside it ----------
export function circuitPath(P, closed = true) {
  const n0 = P.length, pts = closed ? [...P, P[0]] : P, R = [];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (; carry < L; carry += STEP) R.push([a[0] + (b[0] - a[0]) * carry / L, a[1] + (b[1] - a[1]) * carry / L]);
    carry -= L;
  }
  if (n0 < 3 || R.length < 10) return null;
  const n = R.length;
  let S = R;
  // smoothed lightly: the cars run on the outline itself, and three passes over ±6 m pulled tight corners up to 2.4 m inside
  // them (a car on the kerb at Yas Marina); two over ±2 m smooth the outline's kinks and stay within 0.7 m of it
  for (let pass = 0; pass < 2; pass++) S = S.map((_, i) => { let x = 0, y = 0; for (let j = -1; j <= 1; j++) { const q = S[(i + j + n) % n]; x += q[0]; y += q[1]; } return [x / 3, y / 3]; });
  const T = S.map((_, i) => { const a = S[(i - 1 + n) % n], b = S[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; });
  const N = T.map(([x, y]) => [-y, x]);   // to the left
  // signed curvature (1/m, left turns positive), then smoothed over about 40 m
  let K = T.map((t, i) => { const a = T[(i - 3 + n) % n], b = T[(i + 3) % n]; return (a[0] * b[1] - a[1] * b[0]) / (6 * STEP); });
  for (let pass = 0; pass < 2; pass++) K = K.map((_, i) => { let s = 0; for (let j = -10; j <= 10; j++) s += K[(i + j + n) % n]; return s / 21; });
  return { S, T, N, K, n };
}

// the map's metres -> F1's own frame in metres: the straight-line fit between the same outline in both
function frameOf(P, { x, y }) {
  const n = Math.min(P.length, x.length), mean = f => { let s = 0; for (let i = 0; i < n; i++) s += f(i); return s / n; };
  const ax = mean(i => P[i][0]), ay = mean(i => P[i][1]), bx = mean(i => x[i] / 10), by = mean(i => y[i] / 10);
  const c = (f, g) => mean(i => f(i) * g(i)), px = i => P[i][0] - ax, py = i => P[i][1] - ay, qx = i => x[i] / 10 - bx, qy = i => y[i] / 10 - by;
  const xx = c(px, px), xy = c(px, py), yy = c(py, py), D = xx * yy - xy * xy, row = q => { const u = c(px, q), v = c(py, q); return [(u * yy - v * xy) / D, (v * xx - u * xy) / D]; }, [a, b] = row(qx), [e, f] = row(qy);
  return (u, v) => [bx + a * (u - ax) + b * (v - ay), by + e * (u - ax) + f * (v - ay)];
}
// is this season's layout the one the file was made from? (on average within 12 m of it)
function fits(line, { x, y }) {
  const Q = []; let u = 0, v = 0; for (let i = 0; i < line.length; i += 2) Q.push([u += line[i], v += line[i + 1]]);
  let sum = 0, m = 0; for (let i = 0; i < x.length; i += 6) { let b = Infinity; for (const q of Q) b = Math.min(b, (q[0] - x[i]) ** 2 + (q[1] - y[i]) ** 2); sum += Math.min(1500, Math.sqrt(b)); m++; }
  return sum / m < 120;
}

// ---------- the circuit's surroundings, as meshes in circuit metres (three.js: x east, z south, y up) ----------
export function buildWorld(T, tx, path, { name = "", pit = null, quality = 1 } = {}) {
  const { S, T: Tan, N, K, n } = path, g = new T.Group();
  const street = STREET.test(name), semi = !street && SEMI.test(name), desert = DESERT.test(name);
  const at = (i, off, y = 0) => { const k = (i % n + n) % n; return [S[k][0] + N[k][0] * off, y, -(S[k][1] + N[k][1] * off)]; };
  // finding nearby things fast: a 20 m grid of the centreline (and the pit lane)
  const grid = new Map(), key = (x, y) => Math.floor(x / 20) + "," + Math.floor(y / 20);
  S.forEach(([x, y], i) => { const k = key(x, y); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
  const otherTrackWithin = (x, y, i, r) => {   // another part of the circuit (more than 100 m along it) within r metres?
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of grid.get(key(x + a * 20, y + b * 20)) || []) {
      const along = Math.min(Math.abs(i - j), n - Math.abs(i - j));
      if (along > 50 && Math.hypot(S[j][0] - x, S[j][1] - y) < r) return true;
    }
    return false;
  };
  const lane = pit?.lane || [], laneGrid = new Map();
  let pitSide = 1;   // which side of the track the pit lane is on (1: to the left of the way cars go)
  if (lane.length) {
    const [mx, my] = lane[lane.length >> 1]; let best = 0, bd = Infinity;
    S.forEach(([x, y], i) => { const d = (x - mx) ** 2 + (y - my) ** 2; if (d < bd) { bd = d; best = i; } });
    pitSide = Math.sign((mx - S[best][0]) * N[best][0] + (my - S[best][1]) * N[best][1]) || 1;
  }
  lane.forEach(([x, y], i) => { const k = key(x, y); (laneGrid.get(k) || laneGrid.set(k, []).get(k)).push(i); });
  const laneWithin = (x, y, r) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of laneGrid.get(key(x + a * 20, y + b * 20)) || []) if (Math.hypot(lane[j][0] - x, lane[j][1] - y) < r) return true; return false; };

  // how much each point is the outside of a corner, per side (1 left, -1 right), and where the kerbs are
  const outside = (i, side) => side * K[i] < 0 ? smooth(1 / 450, 1 / 120, Math.abs(K[i])) : 0;
  const corner = K.map(k => Math.abs(k) > 1 / 160);
  const kerbAt = corner.map((_, i) => { for (let j = -8; j <= 8; j++) if (corner[(i + j + n) % n]) return true; return false; });
  // where the barrier stands, per side
  const barrier = side => S.map((_, i) => street ? ROAD + 1.3 : semi ? ROAD + 3.5 + 4 * outside(i, side) : ROAD + 11 + 16 * outside(i, side));
  const sides = [1, -1].map(side => {
    const off = barrier(side), ok = off.map((o, i) => {
      const [x, , z] = at(i, o), y = -z;
      return !otherTrackWithin(x, y, i, ROAD + 2.5) && !(lane.length && laneWithin(x, y, 9));
    });
    for (let i = 0; i < n; i++) {   // the inside of a tight corner: a line pushed out this far would fold back on itself
      const a = at(i, off[i]), b = at(i + 1, off[(i + 1) % n]);
      if ((b[0] - a[0]) * Tan[i][0] - (b[2] - a[2]) * Tan[i][1] < STEP * .25) ok[i] = ok[(i + 1) % n] = false;
    }
    return { side, off, ok };
  });

  // a strip lying along the circuit between two offsets (per point), split where `use` says no
  function strip(off1, off2, y, use, { vPer = 14 } = {}) {
    const pos = [], uv = [], idx = [];
    let run = -1, s = 0;
    for (let i = 0; i <= n; i++) {
      const k = i % n, on = use(k);
      if (on) {
        let o1 = typeof off1 === "function" ? off1(k) : off1, o2 = typeof off2 === "function" ? off2(k) : off2, u1 = 0, u2 = 1;
        if (o1 > o2) [o1, o2, u1, u2] = [o2, o1, 1, 0];   // right edge first, so the faces look up
        const v = pos.length / 3;
        pos.push(...at(k, o1, y), ...at(k, o2, y)); uv.push(u1, s / vPer, u2, s / vPer);
        if (run >= 0) idx.push(v - 2, v, v - 1, v - 1, v, v + 1);
        run = v;
      } else run = -1;
      s += STEP;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  }
  // a wall standing along an offset line, from h0 to h1 high (u along, v up)
  function upright(off, h0, h1, use, uPer) {
    const pos = [], uv = [], idx = [];
    let run = -1, s = 0;
    for (let i = 0; i <= n; i++) {
      const k = i % n, on = use(k);
      if (on) {
        const v = pos.length / 3;
        pos.push(...at(k, off[k], h0), ...at(k, off[k], h1)); uv.push(s / uPer, 0, s / uPer, 1);
        if (run >= 0) idx.push(v - 2, v, v - 1, v - 1, v, v + 1);
        run = v;
      } else run = -1;
      s += STEP;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  }
  const mesh = (geo, mat, { cast = false, receive = true } = {}) => { const m = new T.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = receive; g.add(m); return m; };
  const mats = {};

  // the ground: grass (or sand at the desert circuits) out to the horizon
  const ground = tx[desert ? "sand" : "grass"]; ground.repeat.set(1 / 8, 1 / 8);
  const xs = S.map(p => p[0]), ys = S.map(p => p[1]), cxm = (Math.min(...xs) + Math.max(...xs)) / 2, cym = (Math.min(...ys) + Math.max(...ys)) / 2;
  // (drawn first and leaving no depth behind, so the track and everything on it always land over it: a plane this big can't
  // be trusted to stay a few centimetres under the track in the depth buffer, on some GPUs not even when cut into tiles)
  const plane = new T.PlaneGeometry(8000, 8000, 40, 40).rotateX(-Math.PI / 2).translate(cxm, -.06, -cym);
  const uvA = plane.getAttribute("uv"), pA = plane.getAttribute("position");
  for (let i = 0; i < uvA.count; i++) uvA.setXY(i, pA.getX(i), -pA.getZ(i));
  mats.ground = new T.MeshStandardMaterial({ map: ground, roughness: 1, depthWrite: false });
  mesh(plane, mats.ground).renderOrder = -1;

  // the track
  mats.asphalt = new T.MeshStandardMaterial({ map: tx.asphalt, roughnessMap: tx.asphaltRough, normalMap: tx.asphaltNormal, normalScale: new T.Vector2(.6, .6), roughness: 1 });
  mesh(strip(-ROAD, ROAD, 0, () => true), mats.asphalt);
  // beside it: a painted verge (permanent circuits) or a paved strip to the wall (street circuits)
  mats.verge = new T.MeshStandardMaterial({ map: tx.verge, roughness: .9, color: street ? 0x6f6f72 : 0xffffff });
  tx.verge.repeat.set(1, 1);
  for (const { side, off } of sides) {
    mesh(strip(side * ROAD, street ? k => side * off[k] : side * (ROAD + 2.6), 0, () => true, { vPer: 4 }), mats.verge);
  }
  // gravel on the outside of corners, to the barrier
  if (!street) {
    mats.gravel = new T.MeshStandardMaterial({ map: tx.gravel, roughness: 1 });
    for (const s of sides) mesh(strip(k => s.side * (ROAD + 2.6), k => s.side * (s.off[k] - .6), .005, k => outside(k, s.side) > .35, { vPer: 6 }), mats.gravel);
  }
  // kerbs: red and white, ridged, a little proud of the road
  mats.kerb = new T.MeshStandardMaterial({ map: tx.kerb, normalMap: tx.kerbNormal, roughness: .55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  for (const side of [1, -1]) mesh(strip(side * (ROAD - .05), side * (ROAD + (street ? .8 : 1.25)), .025, k => kerbAt[k], { vPer: 2 }), mats.kerb);

  // barriers: concrete with hoardings, or TecPro on the outside of corners at permanent circuits; catch fencing on top
  tx.wall.repeat.set(1, 1); tx.tecpro.repeat.set(1, 1);
  mats.wall = new T.MeshStandardMaterial({ map: tx.wall, roughness: .85, side: T.DoubleSide });
  mats.tecpro = new T.MeshStandardMaterial({ map: tx.tecpro, roughness: .7, side: T.DoubleSide });
  mats.cap = new T.MeshStandardMaterial({ color: 0x9c9c98, roughness: .9 });
  mats.fence = new T.MeshStandardMaterial({ color: 0x9da1a8, map: tx.fence, transparent: true, alphaTest: .02, depthWrite: false, side: T.DoubleSide, metalness: .6, roughness: .45 });
  tx.fence.repeat.set(1 / .24, 1 / .24 * 3.4);
  mats.post = new T.MeshStandardMaterial({ color: 0x6c7077, metalness: .7, roughness: .4 });
  const postGeo = new T.BoxGeometry(.08, 3.4, .08).translate(0, 1.7, 0), posts = [];
  for (const s of sides) {
    const tec = k => s.ok[k] && !street && outside(k, s.side) > .5, conc = k => s.ok[k] && !tec(k);
    const off = s.off.map(o => s.side * o), back = s.off.map(o => s.side * (o + .3)), ok = k => s.ok[k];
    mesh(upright(off, 0, 1, conc, 16), mats.wall, { cast: true });
    mesh(upright(off, 0, 1.1, tec, 6), mats.tecpro, { cast: true });
    mesh(strip(k => s.side * s.off[k], k => s.side * (s.off[k] + .6), 1, ok, { vPer: 4 }), mats.cap);
    mesh(upright(back, 1, 4.4, ok, 1), mats.fence, { receive: false });
    for (let i = 0; i < n; i += 2) if (s.ok[i]) posts.push(at(i, back[i], 1));
  }
  const postMesh = new T.InstancedMesh(postGeo, mats.post, posts.length);
  posts.forEach((p, i) => postMesh.setMatrixAt(i, new T.Matrix4().makeTranslation(...p)));
  postMesh.castShadow = true; g.add(postMesh);

  // the pit lane: its road, the pit wall and fence on the track's side, garages with a roof on the other
  if (lane.length > 10) {
    const L = lane.length, W = 6;
    const lt = lane.map((_, i) => { const a = lane[Math.max(0, i - 2)], b = lane[Math.min(L - 1, i + 2)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; });
    const lat = (i, off, y = 0) => [lane[i][0] - lt[i][1] * off, y, -(lane[i][1] + lt[i][0] * off)];
    const laneStrip = (o1, o2, y, vPer, vertical = false) => {
      const pos = [], uv = [], idx = [];
      for (let i = 0; i < L; i++) {
        const v = pos.length / 3;
        if (vertical) pos.push(...lat(i, o1, y[0]), ...lat(i, o1, y[1])); else pos.push(...lat(i, Math.min(o1, o2), y), ...lat(i, Math.max(o1, o2), y));
        if (vertical) uv.push(i * 2 / vPer, 0, i * 2 / vPer, 1); else uv.push(0, i * 2 / vPer, 1, i * 2 / vPer);
        if (i) idx.push(v - 2, v, v - 1, v - 1, v, v + 1);   // (right edge first: the faces look up)
      }
      const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      return geo;
    };
    const w = -pitSide;   // the track's side of the lane (1: its left)
    mats.lane = mats.asphalt.clone(); mats.lane.polygonOffset = true; mats.lane.polygonOffsetFactor = -1; mats.lane.polygonOffsetUnits = -2;
    // the road: along the whole lane, so a car coming in or going out is on tarmac (Yas Marina 2026: a car at the exit stood on
    // the sand, the road having been drawn only along the main stretch)
    const road = pit.road && pit.road.length > L ? pit.road : lane, R = road.length;
    const rt = road.map((_, i) => { const a = road[Math.max(0, i - 2)], b = road[Math.min(R - 1, i + 2)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; });
    const rpos = [], ruv = [], ridx = [];
    for (let i = 0; i < R; i++) {
      const v = rpos.length / 3, [x, y] = road[i], [tx0, ty0] = rt[i];
      rpos.push(x + ty0 * W, .01, -(y - tx0 * W), x - ty0 * W, .01, -(y + tx0 * W));
      ruv.push(0, i * 2 / 12, 1, i * 2 / 12);
      if (i) ridx.push(v - 2, v, v - 1, v - 1, v, v + 1);
    }
    const rg = new T.BufferGeometry(); rg.setAttribute("position", new T.Float32BufferAttribute(rpos, 3)); rg.setAttribute("uv", new T.Float32BufferAttribute(ruv, 2)); rg.setIndex(ridx); rg.computeVertexNormals();
    mesh(rg, mats.lane);
    mesh(laneStrip(w * (W + 1), 0, [0, 1.1], 16, true), mats.wall, { cast: true });
    mesh(laneStrip(w * (W + 1.15), 0, [1.1, 3.8], 1, true), mats.fence, { receive: false });
    mats.garage = new T.MeshStandardMaterial({ color: 0xe8e9ec, roughness: .8, side: T.DoubleSide });
    mats.inside = new T.MeshStandardMaterial({ color: 0x2a2c31, roughness: .9, side: T.DoubleSide });
    mesh(laneStrip(-w * (W + 13), 0, [0, 7], 12, true), mats.inside);
    mesh(laneStrip(-w * (W + 1.6), -w * (W + 13.4), 6.6, 12), mats.garage, { cast: true });
    mesh(laneStrip(-w * (W + 1.6), 0, [5.2, 6.6], 12, true), mats.garage, { cast: true });
    const div = new T.BoxGeometry(.25, 5.2, 11).translate(0, 2.6, 0), divs = [];
    for (let i = 0; i < L; i += 6) { const p = lat(i, -w * (W + 7.5)); divs.push(new T.Matrix4().makeRotationY(Math.atan2(lt[i][1], lt[i][0])).setPosition(...p)); }
    const dm = new T.InstancedMesh(div, mats.garage, divs.length); divs.forEach((m, i) => dm.setMatrixAt(i, m)); dm.castShadow = true; g.add(dm);
  }

  // grandstands facing the start line, on the side away from the pits, rising in rows of people under a roof
  {
    const side = -pitSide, s = sides.find(x => x.side === side);
    const rows = 16, prof = 2 * rows, pos = [], uv = [], idx = [];   // a stepped profile: riser, tread, riser, tread ...
    let prev = -1;
    for (let i = -70; i <= 70; i++) {
      const k = (i + n) % n;
      if (!s.ok[k]) { prev = -1; continue; }
      const v0 = pos.length / 3, u = (i + 70) * STEP / 16;
      for (let p = 0; p < prof; p++) {
        const r = p >> 1, o = s.off[k] + 5 + r * .85, y = 1.2 + r * .5 - (p & 1 ? 0 : .5);
        pos.push(...at(k, side * o, y)); uv.push(u, p / prof);
      }
      if (prev >= 0) for (let p = 0; p + 1 < prof; p++) idx.push(prev + p, v0 + p, prev + p + 1, prev + p + 1, v0 + p, v0 + p + 1);
      prev = v0;
    }
    if (pos.length) {
      const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      tx.crowd.repeat.set(1, 1);
      mats.crowd = new T.MeshStandardMaterial({ map: tx.crowd, roughness: .9, side: T.DoubleSide });
      mesh(geo, mats.crowd, { cast: true });
      const roofOff = s.off.map(o => o + 5), roofOut = s.off.map(o => o + 5 + rows * .85);
      mats.roof = new T.MeshStandardMaterial({ color: 0xdfe2e7, roughness: .6, metalness: .3, side: T.DoubleSide });
      mesh(strip(k => side * roofOff[k], k => side * roofOut[k], 1.2 + rows * .5 + 3.5, k => { const d = Math.min(k, n - k); return d <= 70 && s.ok[k]; }), mats.roof, { cast: true });
    }
  }

  // the start gantry over the line, its five red lights dark
  {
    const span = sides.map(s => s.off[0]), w = span[0] + span[1] + .6, mid = (span[0] - span[1]) / 2;
    const gantry = new T.Group(), steel = new T.MeshStandardMaterial({ color: 0x24262b, metalness: .6, roughness: .5 });
    const beam = new T.Mesh(new T.BoxGeometry(1, 1.2, w), steel); beam.position.set(0, 7, -mid); gantry.add(beam);
    for (const o of [span[0] + .3, -span[1] - .3]) { const post = new T.Mesh(new T.BoxGeometry(.6, 7.6, .6), steel); post.position.set(0, 3.8, -o); gantry.add(post); }
    for (let k = -2; k <= 2; k++) { const pod = new T.Mesh(new T.BoxGeometry(.5, 1.6, .7), steel); pod.position.set(-.6, 6.4, k * 1.4); gantry.add(pod); }
    gantry.traverse(m => { m.castShadow = true; });
    gantry.position.set(S[0][0], 0, -S[0][1]); gantry.rotation.y = Math.atan2(Tan[0][1], Tan[0][0]);
    g.add(gantry);
  }

  // braking boards (150, 100, 50 m) before corners at the end of a straight, on the outside
  for (let i = 0; i < n; i++) {
    const turn = Math.abs(K[i]) > 1 / 200 && Math.abs(K[(i - 1 + n) % n]) <= 1 / 200;
    if (!turn) continue;
    let straight = 0; while (straight < 150 && Math.abs(K[(i - straight - 1 + n) % n]) < 1 / 600) straight++;
    if (straight < 120) continue;
    const side = K[i] > 0 ? -1 : 1, s = sides.find(x => x.side === side);
    for (const [m, label] of [[75, "150"], [50, "100"], [25, "50"]]) {
      const k = (i - m + n) % n; if (!s.ok[k]) continue;
      const board = new T.Mesh(new T.PlaneGeometry(.9, 1.35), new T.MeshStandardMaterial({ map: tx.board(label), roughness: .6, side: T.DoubleSide }));
      board.position.set(...at(k, side * (s.off[k] - 1.2), 1.2));
      board.rotation.y = Math.atan2(Tan[k][1], Tan[k][0]) - Math.PI / 2;
      board.castShadow = true; g.add(board);
    }
  }

  // floodlight towers behind the fences (lit at night)
  const towers = [];
  for (const s of sides) for (let i = 0; i < n; i += 24) if (s.ok[i]) towers.push(at(i, s.side * (s.off[i] + 7)));
  const poleMesh = new T.InstancedMesh(new T.CylinderGeometry(.22, .35, 24, 8).translate(0, 12, 0), mats.post, towers.length);
  const lampMat = new T.MeshBasicMaterial({ color: new T.Color(1, .97, .9).multiplyScalar(14), toneMapped: false });
  const lampMesh = new T.InstancedMesh(new T.BoxGeometry(3.2, 1.6, .4).translate(0, 24.5, 0), lampMat, towers.length);
  towers.forEach((p, i) => { const m = new T.Matrix4().makeTranslation(...p); poleMesh.setMatrixAt(i, m); lampMesh.setMatrixAt(i, m); });
  const flood = new T.Group(); flood.add(poleMesh, lampMesh); flood.visible = false; g.add(flood);

  // the sky's fill on the trackside's rough, dull surfaces: half, or the whole circuit goes pale blue
  for (const m of Object.values(mats)) if (m.isMeshStandardMaterial && m.metalness < .5) m.envMapIntensity = .5;
  return { group: g, flood, desert, street, mats, dispose() { g.traverse(o => { o.geometry?.dispose(); }); for (const m of Object.values(mats)) m.dispose(); } };
}

// ---------- the cars: the Blender model with its wheels split off, so the body rides on them ----------
const UNSPRUNG = new Set(["tyre", "rim", "ring", "hoop", "nut"]);
function carKit(T, model, tx) {
  const { geometries, materials, steering } = model;
  // each wheel part split into front left, front right and the rears, the fronts about their own hubs
  const split = geo => {
    const g = geo.index ? geo.toNonIndexed() : geo, pos = g.getAttribute("position"), parts = { fl: [], fr: [], r: [] };
    for (let t = 0; t < pos.count; t += 3) {
      const x = (pos.getX(t) + pos.getX(t + 1) + pos.getX(t + 2)) / 3, z = (pos.getZ(t) + pos.getZ(t + 1) + pos.getZ(t + 2)) / 3;
      parts[x < 0 ? "r" : z < 0 ? "fl" : "fr"].push(t);
    }
    const pick = list => {   // (read through the attribute: the model's may be interleaved or quantised)
      const out = new T.BufferGeometry();
      for (const [name, a] of Object.entries(g.attributes)) {
        const arr = new Float32Array(list.length * 3 * a.itemSize);
        list.forEach((t, k) => { for (let v = 0; v < 3; v++) for (let c = 0; c < a.itemSize; c++) arr[(k * 3 + v) * a.itemSize + c] = a.getComponent(t + v, c); });
        out.setAttribute(name, new T.BufferAttribute(arr, a.itemSize));
      }
      return out;
    };
    return { fl: pick(parts.fl), fr: pick(parts.fr), r: pick(parts.r) };
  };
  const wheels = {};
  for (const k of UNSPRUNG) if (geometries[k]) wheels[k] = split(geometries[k]);
  const hub = {};
  for (const side of ["fl", "fr"]) { wheels.tyre[side].computeBoundingBox(); hub[side] = wheels.tyre[side].boundingBox.getCenter(new T.Vector3()); }

  const paintFor = painter(T, { size: matchMedia("(pointer: coarse)").matches ? 1536 : 2048 });
  tx.carbon.repeat.set(26, 26);
  const mats = {
    ...Object.fromEntries(Object.entries(materials).filter(([k]) => GIVEN.has(k))),
    carbon: new T.MeshPhysicalMaterial({ color: 0x1b1c20, roughness: .44, metalness: .1, clearcoat: .8, clearcoatRoughness: .12, normalMap: tx.carbon, normalScale: new T.Vector2(.3, .3), side: T.DoubleSide }),
    tyre: new T.MeshStandardMaterial({ color: 0x1b1b1d, roughness: .88, envMapIntensity: .5 }),
    nut: new T.MeshStandardMaterial({ color: 0xc9992e, roughness: .35, metalness: .9 }),
    metal: new T.MeshStandardMaterial({ color: 0x8d8078, roughness: .32, metalness: .95, side: T.DoubleSide }),
    visor: new T.MeshPhysicalMaterial({ color: 0x0b0c10, roughness: .04, metalness: .9, iridescence: .6, iridescenceIOR: 1.6 }),
    mirrorGlass: new T.MeshStandardMaterial({ color: 0xbfc4cc, roughness: .02, metalness: 1 }),
    screen: new T.MeshBasicMaterial({ color: 0x3fd0ff }),
    light: new T.MeshBasicMaterial({ color: new T.Color(1, .1, .12).multiplyScalar(6), toneMapped: false })
  };
  for (const [k, g] of Object.entries(geometries)) if (mats[k] && g.hasAttribute("color")) mats[k].vertexColors = true;   // the car's own shading in its corners, from the model
  mats.wheelCarbon = new T.MeshPhysicalMaterial({ color: 0x15161a, roughness: .42, metalness: .1, clearcoat: 1, clearcoatRoughness: .07 });
  const lcd = geometries.screen?.getAttribute("uv") ? driverDisplay(T) : null;

  function make() {
    // root (where the car is, which way it points) > body (rolls and pitches about its roll centre) > the car, the steering
    // wheel and, on the onboard, the camera; the wheels hang off the root
    const c = { root: new T.Group(), body: new T.Group(), sprung: new T.Group(), wheel: new T.Group(), fronts: {}, spins: [], parts: [], key: "" };
    c.body.position.y = .3; c.sprung.position.y = -.3;
    c.root.add(c.body); c.body.add(c.sprung);
    c.wheel.position.copy(steering.centre); c.sprung.add(c.wheel);
    const add = (parent, geo, k, at) => { const m = new T.Mesh(geo, mats[k] || mats.carbon); m.userData.k = k; if (at) m.position.copy(at).negate(); m.castShadow = m.receiveShadow = true; parent.add(m); c.parts.push(m); return m; };
    for (const [k, geo] of Object.entries(geometries)) {
      if (UNSPRUNG.has(k)) continue;
      if (WHEEL_PARTS.has(k)) add(c.wheel, geo, k, steering.centre);
      else add(c.sprung, geo, k);
    }
    const axle = new T.Vector3(hub.fl.x * -1, hub.fl.y, 0), rear = new T.Group(); rear.position.copy(axle); c.root.add(rear); c.spins.push(rear);   // (both rears turn about one axle)
    for (const k of Object.keys(wheels)) add(rear, wheels[k].r, k, axle);
    for (const side of ["fl", "fr"]) {
      const f = new T.Group(); f.position.copy(hub[side]); c.root.add(f); c.fronts[side] = f;
      const turn = new T.Group(); f.add(turn); c.spins.push(turn);
      for (const k of Object.keys(wheels)) add(turn, wheels[k][side], k, hub[side]);
    }
    c.rig = c.parts.filter(m => ["cam", "spine", "number"].includes(m.userData.k));
    c.detail = c.parts.filter(m => WHEEL_DETAIL.has(m.userData.k));
    c.screen = c.parts.find(m => m.userData.k === "screen");
    return c;
  }
  function dress(c, d) {
    const key = [d.team, d.season, d.colour, d.num, d.tla, d.tyre].join();
    if (c.key === key) return;
    c.key = key;
    for (const m of c.parts) m.material = paintFor(m.userData.k, d) || m.material;
  }
  return { make, dress, lcd, mats };
}

// ---------- the camera's look: motion blur from depth, then (after bloom) tone, lens fall-off, fringing and grain ----------
const QUAD_VERT = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";
const BLUR_FRAG = `
  uniform sampler2D tColor, tDepth; uniform mat4 projInv, viewInv, prevViewProj; uniform float strength, cockpit; varying vec2 vUv;
  vec3 viewAt(vec2 uv) { vec4 p = projInv * vec4(uv * 2. - 1., texture2D(tDepth, uv).x * 2. - 1., 1.); return p.xyz / p.w; }
  void main() {
    vec4 c = texture2D(tColor, vUv);
    vec3 v = viewAt(vUv);
    if (strength <= 0. || -v.z < cockpit) { gl_FragColor = c; return; }
    // where this point was on screen when the shutter opened: the world stood still, the camera moved
    vec4 was = prevViewProj * (viewInv * vec4(v, 1.));
    vec2 move = (vUv - (was.xy / was.w * .5 + .5)) * strength;
    float L = length(move); if (L > .06) move *= .06 / L;
    vec4 sum = c; float n = 1.;
    for (int i = 0; i < 10; i++) {
      vec2 uv = vUv + move * (float(i) / 9. - .5);
      if (-viewAt(uv).z < cockpit) continue;   // (never smear the cockpit into the world)
      sum += texture2D(tColor, uv); n += 1.;
    }
    gl_FragColor = sum / n;
  }`;
const FINAL_FRAG = `
  uniform sampler2D tColor; uniform float exposure, time, grain, fringe; varying vec2 vUv;
  vec3 aces(vec3 c) {   // ACES filmic (Hill's fit)
    c *= exposure / .6;
    mat3 i = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777), o = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602);
    c = i * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); return clamp(o * c, 0., 1.);
  }
  vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
  void main() {
    vec2 d = vUv - .5; float r2 = dot(d, d);
    vec2 off = d * r2 * fringe;
    vec3 c = vec3(texture2D(tColor, vUv + off).r, texture2D(tColor, vUv).g, texture2D(tColor, vUv - off).b);
    c = srgb(aces(c)) * (1. - .42 * smoothstep(.12, .62, r2 * 1.5));
    float n = fract(sin(dot(vUv * 1000. + time, vec2(12.9898, 78.233))) * 43758.5453);
    gl_FragColor = vec4(c + (n - .5) * grain, 1.);
  }`;

// Everything a 3D view needs that doesn't depend on the screen, fetched and drawn once: three.js, the car, the pictures on the
// ground and walls, and each circuit's file. js/geomap.js calls warm() once the map is up and cars are on it, so a view opens in
// well under a second instead of starting to download when it's tapped.
let kitP = null;
const packs = {};
const parts = () => kitP ||= (async () => {
  const [T, { Sky }, { UnrealBloomPass }, model] = await Promise.all([import(THREE), import(addon("objects/Sky.js")), import(addon("postprocessing/UnrealBloomPass.js")), loadModel()]);
  if (!model) throw new Error("The car model didn't load");
  return { T, Sky, UnrealBloomPass, model, tx: await textures(T, 1024) };
})().catch(e => { kitP = null; throw e; });
const packOf = key => packs[key] ||= fetch(packUrl(key)).then(r => r.ok ? r.json() : null).catch(() => null).then(p => { if (!p) delete packs[key]; return p; });
export function warm(key, season) { if (key) packOf(key); paintsOf(season); parts().catch(() => {}); }

export async function createOnboard(box, season) {
  await paintsOf(season);
  const { T, Sky, UnrealBloomPass, model, tx } = await parts();
  const canvas = document.createElement("canvas"); canvas.className = "onboard"; canvas.hidden = true;
  const tag = document.createElement("div"); tag.className = "obtag"; tag.hidden = true;
  box.append(canvas, tag);
  const tags = new Map();   // the chase views' tags, one per car (each pinned over its car every frame)
  const tagOf = n => { let e = tags.get(n); if (!e) { e = document.createElement("div"); e.className = "obtag"; e.hidden = true; box.append(e); tags.set(n, e); } return e; };
  const hideTags = () => { for (const e of tags.values()) e.hidden = true; };
  box._onboard = canvas._debug = {};   // (handy from the browser console, like the map's el._map)
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  renderer.debug.checkShaderErrors = false;
  const hdr = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  const type = hdr ? T.HalfFloatType : T.UnsignedByteType;
  tx.asphalt.anisotropy = tx.asphaltNormal.anisotropy = tx.asphaltRough.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const kit = carKit(T, model, tx);

  const scene = new T.Scene(), camera = new T.PerspectiveCamera(60, 1.78, .08, 4000);
  const sky = new Sky(); sky.scale.setScalar(6000); sky.renderOrder = -2; scene.add(sky);
  // the sky as bright as a real one beside sunlit ground (three's is about four times that: it washed every colour out), its sun
  // held back so it doesn't spread a white veil over the picture
  const dimmed = f => f.replace("#include <tonemapping_fragment>", "gl_FragColor.rgb = min(gl_FragColor.rgb * .25, vec3(6.));\n#include <tonemapping_fragment>");
  sky.material.fragmentShader = dimmed(sky.material.fragmentShader);   // (the sky, then the ground: under everything)
  const night = new T.Mesh(new T.SphereGeometry(3500, 32, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false,
    vertexShader: "varying vec3 p; void main() { p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: "varying vec3 p; void main() { float h = clamp(p.y, 0., 1.); vec3 c = mix(vec3(.11, .09, .12), vec3(.008, .012, .03), pow(h, .35)); gl_FragColor = vec4(c + vec3(.2, .1, .05) * exp(-abs(p.y) * 30.), 1.); }" }));
  night.visible = false; night.renderOrder = -2; scene.add(night);
  const sun = new T.DirectionalLight(0xffffff, 3), hemi = new T.HemisphereLight(0xbcd3f0, 0x5a5246, .6);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0003; sun.shadow.normalBias = .03; sun.shadow.radius = 2.5;
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 300 });
  scene.add(sun, sun.target, hemi);
  const pmrem = new T.PMREMGenerator(renderer);
  let env = null;

  // the pictures between passes
  const rt = (opts = {}) => new T.WebGLRenderTarget(1, 1, { type, ...opts });
  const sceneRT = rt({ samples: 4 }); sceneRT.depthTexture = new T.DepthTexture(1, 1, T.FloatType);   // (32-bit: at 16 the ground plane 3 cm down wins over the track 50 m out)
  const blurRT = rt();
  const quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2));
  const blurMat = new T.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: BLUR_FRAG, depthTest: false, depthWrite: false, uniforms: {
    tColor: { value: null }, tDepth: { value: null }, projInv: { value: new T.Matrix4() }, viewInv: { value: new T.Matrix4() }, prevViewProj: { value: new T.Matrix4() },
    strength: { value: 0 }, cockpit: { value: COCKPIT } } });
  const finalMat = new T.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: FINAL_FRAG, depthTest: false, depthWrite: false, uniforms: {
    tColor: { value: null }, exposure: { value: 1 }, time: { value: 0 }, grain: { value: .022 }, fringe: { value: .01 } } });
  const pass = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(quad, quadCam); };
  const bloom = new UnrealBloomPass(new T.Vector2(256, 256), .3, .5, 4);

  let world = null, path = null, circuit = null, place = [0, 0], real = null;
  Object.assign(box._onboard, { renderer, scene, camera, sceneRT, blurRT }); Object.defineProperty(box._onboard, "world", { get: () => world });
  let ready = null, building = null; canvas.style.visibility = "hidden";   // (until its first picture)
  const cars = new Map();
  let scale = 1, most = 1, w = 0, h = 0;
  function resize() {
    const cw = box.clientWidth, ch = box.clientHeight; if (!cw || !ch) return;
    const pr = Math.min(devicePixelRatio || 1, 2) * scale;
    renderer.setPixelRatio(pr); renderer.setSize(cw, ch, false);
    w = Math.round(cw * pr); h = Math.round(ch * pr);
    sceneRT.setSize(w, h); sceneRT.depthTexture.image.width = w; sceneRT.depthTexture.image.height = h;
    blurRT.setSize(w, h); bloom.setSize(w, h);
    camera.aspect = cw / ch;
  }
  const ro = new ResizeObserver(resize); ro.observe(box);

  // light: the sun where it really is for this moment and place, or floodlights after dark; overcast in the wet
  let lit = "", sunDir = new T.Vector3(0, 1, 0);
  const fog = scene.fog = new T.FogExp2(0xc9d6e3, .0011);   // (one fog, retuned: a new one would rebuild every material)
  function light(t, wet) {
    const s = sunAt(t || Date.now(), place[1], place[0]), mode = (s.alt < -4 ? "night" : s.alt < 7 ? "dusk" : "day") + (wet ? "-wet" : "");
    const keyNow = mode + Math.round(s.alt) + Math.round(s.az / 5);
    if (keyNow === lit) return;
    lit = keyNow;
    const dark = s.alt < -4, low = smooth(-4, 14, s.alt);
    sky.visible = !dark; night.visible = dark;
    if (world) world.flood.visible = s.alt < 8, world.dusk?.(1 - smooth(-1, 6, s.alt));   // (on well before sunset, as for an evening race)
    // the floodlights' share of the light: none in daylight, all of it from just before sunset (they're on for an evening race)
    const f = 1 - smooth(-1, 6, s.alt);
    if (!dark) {
      const u = sky.material.uniforms;
      u.sunPosition.value.set(...s.dir); u.turbidity.value = wet ? 10 : 4; u.rayleigh.value = wet ? 3 : 1.2 + (1 - low) * 1.5;
      u.mieCoefficient.value = .005; u.mieDirectionalG.value = .8; u.cloudCoverage.value = wet ? .92 : .28; u.cloudDensity.value = wet ? .8 : .35;
    }
    if (f < .5) {   // the sun
      sunDir.set(...s.dir);
      sun.color.setRGB(1, .82 + .16 * low, .62 + .33 * low); sun.intensity = (wet ? 1.1 : 3.9) * (.25 + .75 * low);
      hemi.color.set(wet ? 0x9aa3ad : 0xbcd3f0); hemi.groundColor.set(world?.desert ? 0x8a7656 : 0x4e5a3a); hemi.intensity = (wet ? .8 : .55 + .4 * (1 - low)) + 4.5 * (1 - smooth(6, 24, s.alt));   // (a low sun only grazes the road: the sky lights it, or a race that starts at sunset is nearly black)
    } else {        // floodlights: overhead, a little to one side, with what's left of the sky
      sunDir.set(.25, 1, .18).normalize();
      sun.color.set(0xeef2ff); sun.intensity = wet ? 1.8 : 2.3;
      hemi.color.set(dark ? 0x4a5470 : 0x6a6478); hemi.groundColor.set(0x1a1a20); hemi.intensity = dark ? .45 : .55;
    }
    finalMat.uniforms.exposure.value = (wet ? .72 : .86) * (1 - f) + 1.45 * f;   // (opening up as the light goes)
    fog.color.set(wet ? 0xa8b0b8 : 0xc9d6e3).lerp(new T.Color(dark ? 0x0d1018 : 0x2c2a34), f); fog.density = (wet ? .0028 : .0011) * (1 - f) + .0016 * f;
    bloom.threshold = 2.4 / finalMat.uniforms.exposure.value; bloom.strength = (wet ? .2 : .14) * (1 - f) + .38 * f;   // (only what would burn out: the sun's glints, lamps, a bright sky)
    if (world) world.mats.asphalt.color.setScalar(wet ? .55 : 1), world.mats.asphalt.roughness = wet ? .4 : 1, world.mats.asphalt.envMapIntensity = wet ? 1 : .5, world.mats.asphalt.normalScale.setScalar(wet ? .12 : .6);   // (wet: a mirror of the sky, its grain filled with water)
    // what the paint, visor and mirrors reflect: this sky, or a night sky with banks of floodlights
    const envScene = new T.Scene();
    if (dark) {
      envScene.add(night.clone());
      const lamp = new T.MeshBasicMaterial({ color: new T.Color(1, .97, .9).multiplyScalar(18) });
      for (let k = 0; k < 10; k++) { const p = new T.Mesh(new T.PlaneGeometry(40, 8), lamp); const a = k / 10 * Math.PI * 2; p.position.set(Math.cos(a) * 300, 120, Math.sin(a) * 300); p.lookAt(0, 0, 0); envScene.add(p); }
    } else { const s2 = new Sky(); s2.scale.setScalar(4000); s2.material = sky.material; envScene.add(s2); }
    env?.dispose(); env = pmrem.fromScene(envScene, .02, 1, 6000).texture;
    scene.environment = env; scene.environmentIntensity = dark ? .7 : .62;
  }

  let prevVP = null, lastT = null, frames = 0, since = performance.now(), jolt = [0, 0, 0];
  const viewProj = new T.Matrix4(), look = new T.Matrix4(), eye = new T.Vector3(), aim = new T.Vector3(), up = new T.Vector3(0, 1, 0), p3 = new T.Vector3();
  let fix = null;   // from the map's metres to the real circuit's (F1's own frame): js/trackworld.js
  const slips = new Map();   // each car's way still to make up after joining or leaving the pit lane
  function frame({ list, fov, t, wet }) {
    if (!world || !w) return;
    light(t, wet);
    // into and out of the pit lane: the timing's own entry isn't quite where the lane leaves the track, so what's between the two is
    // made up over a second or so instead of in one frame
    const ease = d => {
      const was = slips.get(d.n), gone = was && t != null ? (t - was.t) / 1000 : 9; let ox = 0, oy = 0;
      if (gone >= 0 && gone < .6) { const k = Math.exp(-gone / .45); ox = was.ox * k; oy = was.oy * k; if ((was.lane !== !!d.pit || d.pit && Math.hypot(was.rx - d.x, was.ry - d.y) > 8 + gone * 60) && Math.hypot(was.x - d.x, was.y - d.y) < 130) { ox = was.x - d.x; oy = was.y - d.y; } }
      slips.set(d.n, { x: d.x + ox, y: d.y + oy, ox, oy, rx: d.x, ry: d.y, t, lane: !!d.pit }); return { ...d, x: d.x + ox, y: d.y + oy };
    };
    if (fix) list = list.map(d => {
      const lane = d.pit && world.onLane(d.pit[0] / 10, d.pit[1] / 10); if (lane) return ease({ ...d, ...lane });   // in the pit lane: the real one, not the line drawn beside the track on the map
      const [x, y] = fix(d.x, d.y), [a, b] = fix(d.x + d.hx, d.y + d.hy), L = Math.hypot(a - x, b - y) || 1; return ease({ ...d, x, y, hx: (a - x) / L, hy: (b - y) / L });
    });
    let own = null;
    const rig = list.find(d => d.own)?.rig, chase = !!rig?.chase;   // chase: Road or Heli, the camera behind or above the car
    const on = new Set(), me = list.find(d => d.own) || list[0]; let fresh = 0;
    if (list.some(d => !cars.has(d.n))) list = [...list].sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
    for (const d of list) {
      let c = cars.get(d.n);
      if (!c && fresh++ >= 2) continue;   // two new cars a frame, the nearest first: all 22 at once was a long stall
      if (!c) { c = kit.make(); cars.set(d.n, c); scene.add(c.root); }
      kit.dress(c, d); on.add(d.n);
      c.root.visible = true;
      if (c.at) { const run = Math.hypot(d.x - c.at[0], d.y - c.at[1]); if (run < 12) c.turned = ((c.turned || 0) + run / .355) % (2 * Math.PI); for (const s of c.spins) s.rotation.z = -(c.turned || 0); }   // the wheels turn as far as the car went
      c.at = [d.x, d.y];
      const lie = world.under?.(d.x, d.y, d.hx, d.hy, d.pitting, c.lap ||= {}), out = lie?.lane >= 0 && d.box > .01 ? world.boxed(lie.lane, d.box) : [0, 0];
      c.root.position.set(d.x + out[0], lie?.y || 0, -d.y - out[1]);
      c.pitch = lerp(c.pitch ?? lie?.pitch ?? 0, lie?.pitch || 0, .25); c.root.rotation.set(lie?.roll || 0, Math.atan2(d.hy, d.hx), c.pitch, "YZX");   // up and down the hills, leaning on a banked corner
      const steer = d.own ? d.steer || 0 : 0;
      c.wheel.quaternion.setFromAxisAngle(model.steering.axis, steer);
      for (const f of Object.values(c.fronts)) f.rotation.y = -clamp(steer, -1.8, 1.8) / 10 * 2.2;   // (the road wheels turn about a tenth as far, a little more for the eye)
      for (const m of c.rig) m.visible = !d.own || chase;   // (from the cockpit the pod under the lens isn't drawn; from outside it is)
      for (const m of c.detail) m.visible = !!d.own && !chase;
      if (c.screen && kit.lcd) { if (d.own) kit.lcd.update(d); c.screen.material = d.own ? kit.lcd.material : kit.mats.screen; }
      if (d.own) {
        own = c; c.hx = d.hx; c.hy = d.hy;
        // the body on its springs: roll and pitch, and the chassis' judder (stronger with speed); the camera rides on it
        const b = d.body || {}, shake = (b.shake || 0) / 1.4;
        jolt = jolt.map(j => j * .5 + (Math.random() * 2 - 1) * .5 * shake);
        c.body.rotation.set((b.roll || 0) + jolt[0] * .0016, 0, (b.pitch || 0) + jolt[1] * .0022);
        c.body.position.y = .3 + jolt[2] * .0025;
      } else c.body.rotation.set(0, 0, 0);
    }
    for (const [n, c] of cars) if (!on.has(n)) c.root.visible = false;
    if (!own) return;

    // the camera on the car (in the car's metres: x forward, y up, z to its right)
    const { from, to } = rig;
    const mount = chase ? own.root : own.sprung;   // a chase camera doesn't roll with the body
    if (camera.parent !== mount) mount.add(camera);
    eye.set(from[0], from[2], -from[1]); aim.set(to[0], to[2], -to[1]);
    if (chase) {   // it follows the car round a corner a moment later, so the car is seen turning in
      const yaw = Math.atan2(own.hy, own.hx), gone = own.swungAt == null || t == null ? 9e9 : t - own.swungAt, turn = a => Math.atan2(Math.sin(a), Math.cos(a));
      own.swing = gone >= 0 && gone < 400 ? own.swing + turn(yaw - own.swing) * (1 - Math.exp(-gone / 180)) : yaw; own.swungAt = t;
      const lag = clamp(turn(own.swing - yaw), -.16, .16); eye.applyAxisAngle(up, lag); aim.applyAxisAngle(up, lag);
    }
    camera.position.copy(eye); camera.quaternion.setFromRotationMatrix(look.lookAt(eye, aim, up));
    camera.fov = fov; camera.updateProjectionMatrix();
    scene.updateMatrixWorld();
    // the shadows: a box about 48 m across around the car, from the sun (or the floodlights)
    const reach = rig.high ? 44 : 24;   // from the helicopter: shadows over more of the ground
    if (sun.shadow.camera.right !== reach) { Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, far: reach * 6 + 150 }); sun.shadow.camera.updateProjectionMatrix(); }
    own.root.getWorldPosition(p3); world?.seen?.value.set(p3.x, p3.y + .6, p3.z, reach > 24 ? 13 : 0); sun.target.position.copy(p3); sun.position.copy(p3).addScaledVector(sunDir, 150); sun.target.updateMatrixWorld();

    // the first time in a new world: its shaders are built in the background, with the map still showing, instead of in one freeze
    if (ready !== world) {
      if (building !== world) {
        const w0 = building = world; renderer.setRenderTarget(sceneRT);
        renderer.compileAsync(scene, camera).catch(() => {}).then(() => { if (world === w0) { ready = w0; frames = 0; since = performance.now(); } });
      }
      return;
    }
    canvas.style.visibility = "";

    // draw: the scene (multisampled, with depth), the motion blur, bloom, then the lens to the screen
    renderer.setRenderTarget(sceneRT); renderer.render(scene, camera);
    viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const dt = lastT == null || t == null ? 0 : (t - lastT) / 1000; lastT = t;
    const u = blurMat.uniforms;
    u.tColor.value = sceneRT.texture; u.tDepth.value = sceneRT.depthTexture;
    u.projInv.value.copy(camera.projectionMatrixInverse); u.viewInv.value.copy(camera.matrixWorld);
    u.prevViewProj.value.copy(prevVP || viewProj); u.strength.value = dt > 0 && dt < .5 ? clamp(SHUTTER / dt, 0, 1.5) : 0;
    u.cockpit.value = chase ? Math.hypot(...from) + 4 : COCKPIT;   // the followed car moves with the camera: sharp, like the cockpit
    pass(blurMat, blurRT);
    prevVP = (prevVP || new T.Matrix4()).copy(viewProj);
    bloom.render(renderer, null, blurRT, 0, false);
    finalMat.uniforms.tColor.value = blurRT.texture; finalMat.uniforms.time.value = (performance.now() % 1e5) / 1000;
    pass(finalMat, null);

    if (chase) {   // a tag over every car in sight, pinned to it
      tag.hidden = true;
      const far = rig.high ? 400 : 200, seen = new Set(), spots = [];
      camera.getWorldPosition(eye);
      for (const d of list) {
        const c = cars.get(d.n); if (!c?.root.visible) continue;
        c.root.getWorldPosition(p3); const dist = p3.distanceTo(own.root.position), lens = p3.distanceTo(eye); p3.y += rig.high ? 2 : 1.25;
        const s = p3.clone().project(camera);
        if (s.z >= 1 || Math.abs(s.x) > 1 || Math.abs(s.y) > 1 || dist > far) continue;
        spots.push({ d, lens, x: (s.x * .5 + .5) * box.clientWidth, y: (-s.y * .5 + .5) * box.clientHeight });
      }
      // two tags in one spot: the car nearer the lens hides the other (a car just ahead, behind the one you follow), and the
      // followed car's tag always shows
      spots.sort((a, b) => (b.d.own ? 1 : 0) - (a.d.own ? 1 : 0) || a.lens - b.lens);
      const kept = [];
      for (const t of spots) if (!kept.some(k => Math.abs(k.x - t.x) < 34 && Math.abs(k.y - t.y) < 18)) kept.push(t);
      for (const { d, x, y } of kept) {
        const e = tagOf(d.n), label = (d.tla || d.num || "").toString();
        seen.add(e); e.hidden = false; e.classList.toggle("own", !!d.own);
        if (e.dataset.k !== label) { e.dataset.k = label; e.textContent = label; e.style.setProperty("--tc", d.colour || "#888"); }
        e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      }
      for (const e of tags.values()) if (!seen.has(e)) e.hidden = true;
    } else hideTags();

    // the car ahead: its name over it, as on TV
    let best = null, bd = 160;
    for (const d of list) if (!d.own && cars.get(d.n)?.root.visible) {
      const c = cars.get(d.n); c.root.getWorldPosition(p3);
      const dist = p3.distanceTo(own.root.position); p3.y += 1.25;
      const s = p3.clone().project(camera);
      if (s.z < 1 && Math.abs(s.x) < .9 && s.y < .95 && dist > 4 && dist < bd) { bd = dist; best = { d, s, dist }; }
    }
    tag.hidden = chase || !best;
    if (best && !chase) {
      const label = (best.d.tla || best.d.num || "").toString();
      if (tag.dataset.k !== label) { tag.dataset.k = label; tag.textContent = label; tag.style.setProperty("--tc", best.d.colour || "#888"); }
      tag.style.transform = `translate(${((best.s.x * .5 + .5) * box.clientWidth).toFixed(1)}px, ${((-best.s.y * .5 + .5) * box.clientHeight).toFixed(1)}px) translate(-50%, -100%)`;
    }

    // keep it smooth: render fewer pixels if frames come slower than about 40 a second, more again when there's room
    const now = performance.now();
    if (!box._onboard.hold && ++frames >= 45) {   // (hold: a fixed size, for screenshots)
      const ms = (now - since) / frames; frames = 0; since = now;
      // (17.5: a 60 Hz screen never shows one sooner than 16.7. The size that proved too much isn't tried again, or it would go back and forth)
      if (ms > 25 && scale > .5) most = Math.max(.5, scale - .06);
      const next = ms > 25 ? Math.max(.5, scale - .12) : ms < 17.5 ? Math.min(most, scale + .06) : scale;
      if (next !== scale) { scale = next; resize(); }
    }
  }

  return {
    // the circuit as metres east and north (closed), its name (street circuits have their walls at the edge), where it is,
    // and the pit lane's middle line in metres
    // raw: the same outline in F1's own numbers with the circuit's key, for the real circuit's file (js/trackworld.js)
    pits: () => world?.stops && world,
    async setCircuit({ P, name, origin, pit, raw }) {
      const key = [P.length, P[0], name, pit?.lane?.length, pit?.road?.length, raw?.key].join();
      if (key === circuit) return;
      circuit = key; place = origin || place;
      const pack = raw?.key ? await packOf(raw.key) : null;
      if (key !== circuit) return;   // another circuit was picked meanwhile
      if (pack && real === raw.key) return;   // (only the pit lane arrived: the real one is drawn already)
      if (world) { scene.remove(world.group); world.dispose(); }
      const same = pack && fits(pack.line, raw); real = same ? raw.key : null; fix = same ? frameOf(P, raw) : null; world = null;
      if (same) try { world = realWorld(T, tx, pack, { phone: matchMedia("(pointer: coarse)").matches }); } catch (e) { console.warn("Real circuit unavailable", e); fix = real = null; }
      if (!world) { path = circuitPath(P); world = path ? buildWorld(T, tx, path, { name, pit }) : null; }
      if (world) scene.add(world.group);
      for (const c of cars.values()) c.lap = c.at = null;
      lit = "";
    },
    frame,
    show(on) { canvas.hidden = !on; if (!on) { tag.hidden = true; hideTags(); prevVP = null; lastT = null; } else { frames = 0; since = performance.now(); resize(); } },
    destroy() {
      ro.disconnect(); world?.dispose(); tx.dispose(); env?.dispose(); pmrem.dispose(); sceneRT.dispose(); blurRT.dispose(); bloom.dispose();
      renderer.dispose(); canvas.remove(); tag.remove(); for (const e of tags.values()) e.remove();
    }
  };
}
