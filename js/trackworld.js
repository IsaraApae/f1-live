// The real circuit for the Heli, Road and Driver views: its road (true edges, heights and banking), kerbs, run-off, barriers,
// pit lane with its garages and boxes, stands, buildings, bridges, trees and water, built from tracks/<circuit key>.json
// (models/build-tracks.py makes those from F1's own outline and car positions and from OpenStreetMap). js/onboard.js draws it;
// where a circuit has no such file, or the season's layout is another one, its generated surroundings (buildWorld) stay.
// Metres in F1's own frame: x east, y north; three.js gets (x, height, -y).
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const points = a => { const P = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) P.push([(x += a[i]) / 10, (y += a[i + 1]) / 10]); return P; };
const seeded = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const GARAGE = ["#ff8000", "#27f4d2", "#1e41ff", "#e8002d", "#1868db", "#6692ff", "#229971", "#dee1e2", "#ff2d00", "#ff87bc", "#c5a24b"];   // the 2026 pit lane, in last year's order
const CREWS = ["mclaren", "mercedes", "red bull racing", "ferrari", "williams", "racing bulls", "aston martin", "haas", "audi", "alpine", "cadillac"];
// what grows there, how built-up it looks, and the kerbs
const PALMS = new Set(["Yas Marina Circuit", "Sakhir", "Jeddah", "Lusail", "Miami", "Las Vegas", "Singapore", "Kuala Lumpur"]);
const FIRS = { "Spa-Francorchamps": .7, Spielberg: .75, Suzuka: .3, Hungaroring: .15, Montreal: .2 };
const WALLS = { "Monte Carlo": ["#efdcb8", "#f3e8d2", "#e8c9a0", "#f1d9c6", "#e3d3bd", "#f7f1e6"], Baku: ["#d9c7a3", "#cdb78e", "#e2d5ba", "#bda77e", "#d6cbb5"], default: ["#d9dadd", "#c4c8ce", "#e8e6e1", "#b4b8bf", "#cfc7bb", "#a9b3bf", "#dcd2c4"] };

// the colours of each place, set by eye against aerial photographs: land (the open ground), kerbs, the painted run-off beside them
// (and how wide it is, m), tiled roofs (how many of the smaller buildings have one)
import { BANDS, grounds, makeRoom, runoff } from "./runoff.js";
const LOOK = {
  Silverstone: { land: "#6d6f43" }, Hungaroring: { land: "#827a55", paint: ["#2f8468", 4], roofs: .3 }, Imola: { land: "#566a3d", paint: ["#2f8468", 1.6], roofs: .8 },
  "Spa-Francorchamps": { land: "#46603a", kerb: ["#c8323a", "#e9bd45"] }, Austin: { land: "#8e8068", kerb: ["#cf4f2a", "#eeeeea"], paint: ["#c4522f", 9] }, Melbourne: { land: "#53703a", roofs: .5 },
  "Kuala Lumpur": { land: "#707c49" }, Interlagos: { land: "#7c7a46", paint: ["#3f8573", 3], roofs: .75 }, Catalunya: { land: "#6d7050", paint: ["#2f8f76", 5], roofs: .4 }, Spielberg: { land: "#5b6f44", roofs: .4 },
  "Monte Carlo": { land: "#8b8880", roofs: .7 }, Montreal: { land: "#526c3b" }, Monza: { land: "#5d633d", paint: ["#2f7f64", 3], roofs: .8 }, Suzuka: { land: "#717550", paint: ["#2c8a6c", 4] }, Shanghai: { land: "#8f8763", paint: ["#2f7f64", 1.6] },
  Zandvoort: { land: "#b3a886" }, Singapore: { land: "#5a6e40", roofs: .15 }, Sakhir: { land: "#cdbd97" }, "Mexico City": { land: "#74714e", paint: ["#2c8a5c", 6], roofs: .5 }, "Yas Marina Circuit": { land: "#bdb39a", paint: ["#1f5cb3", 12] },
  Baku: { land: "#8f8c84", roofs: .35 }, Jeddah: { land: "#a59a84" }, Lusail: { land: "#c2b594", kerb: ["#23263a", "#eeeeea"] }, Miami: { land: "#707452", paint: ["#36a9bd", 5], roofs: .3 }, "Las Vegas": { land: "#97908a", roofs: .3 }, Madring: { land: "#b09a74", roofs: .2 }
};
const TILES = ["#b5694a", "#a85c42", "#c07a58", "#96513c"], FLAT = ["#b9bab8", "#a3a5a6", "#cfcdc6", "#8f9295", "#c4bdb0", "#dcdcd8"];

// a recorded drive through the pits (F1's units) put on the lane's middle S (metres): always forwards and evenly, the points the satellites threw
// off the lane (up to 15 m, now and then) left out
export function evenDrive(S, raw) {
  const c = [0]; for (let i = 1; i < S.length; i++) c.push(c[i - 1] + Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1]));
  const at = raw.map(([x, y]) => { let b = 0, bd = Infinity; S.forEach((q, i) => { const e = Math.hypot(q[0] - x / 10, q[1] - y / 10); if (e < bd) { bd = e; b = i; } }); return bd < 5 ? c[b] : null; }), n = at.length, ok = at.flatMap((v, i) => v == null ? [] : [i]);
  if (ok.length < 2) return raw;
  let v = at.map((w, i) => { if (w != null) return w; const b = ok.find(j => j > i), a = ok.findLast(j => j < i); return a == null ? at[b] : b == null ? at[a] : at[a] + (at[b] - at[a]) * (i - a) / (b - a); });
  const up = v.slice(), down = v.slice(); for (let i = 1; i < n; i++) up[i] = Math.max(up[i], up[i - 1]); for (let i = n - 2; i >= 0; i--) down[i] = Math.min(down[i], down[i + 1]);
  v = v.map((_, i) => (up[i] + down[i]) / 2);
  for (let pass = 0; pass < 8; pass++) v = v.map((w, i) => i && i < n - 1 ? (v[i - 1] + 2 * w + v[i + 1]) / 4 : w);
  let k = 1; return v.map(w => { while (k < S.length - 1 && c[k] < w) k++; const u = Math.max(0, Math.min(1, (w - c[k - 1]) / (c[k] - c[k - 1] || 1))); return [0, 1].map(j => (S[k - 1][j] + (S[k][j] - S[k - 1][j]) * u) * 10); });
}
export const packUrl = key => `tracks/${key}.json`;

// a road: its middle, edges and heights every 2 m (the file has every 4 m: a smooth curve through its points)
function ribbon(P, arrays, closed) {
  const n = P.length, k = i => closed ? (i + n) % n : clamp(i, 0, n - 1);
  const mid = f => { const out = []; for (let i = 0; i < n; i++) { out.push(f(i)); if (closed || i < n - 1) out.push((9 * (f(i) + f(k(i + 1))) - f(k(i - 1)) - f(k(i + 2))) / 16); } return out; };
  const x = mid(i => P[i][0]), y = mid(i => P[i][1]), m = x.length, j = i => closed ? (i + m) % m : clamp(i, 0, m - 1);
  const S = x.map((v, i) => [v, y[i]]), T = S.map((_, i) => { const a = S[j(i - 1)], b = S[j(i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; });
  const R = { S, T, N: T.map(([a, b]) => [-b, a]), n: m, closed, k: j };
  for (const [name, a] of Object.entries(arrays)) R[name] = name === "bl" || name === "br" || name === "bi" || name === "bo" ? a.flatMap((v, i) => { const w = a[k(i + 1)]; return [v / 10, (Math.sign(v) === Math.sign(w) ? (v + w) / 2 : v) / 10]; }).slice(0, m) : mid(i => a[i] / 10);
  let K = T.map((_, i) => { const a = T[j(i - 3)], b = T[j(i + 3)]; return (a[0] * b[1] - a[1] * b[0]) / 12; });
  K = K.map((_, i) => { let s = 0; for (let q = -5; q <= 5; q++) s += K[j(i + q)]; return s / 11; });
  R.K = K;
  R.tilt = R.bank ? R.bank.map(b => Math.tan(b * Math.PI / 180)) : null;
  R.at = (i, off, up = 0) => { const q = j(i), lie = R.tilt ? R.tilt[q] * clamp(off, -9, 9) : 0; return [S[q][0] + R.N[q][0] * off, R.z[q] + lie + up, -(S[q][1] + R.N[q][1] * off)]; };
  return R;
}

export function realWorld(T, tx, d, { phone = false } = {}) {
  const g = new T.Group(), mats = {}, own = [], rnd = seeded(d.name.length * 977 + d.line.length);
  const night = [];   // materials that light up after dark: [material, how strongly]
  const road = ribbon(points(d.line), { left: d.left, right: d.right, z: d.z, bl: d.bl, br: d.br, ...(d.bank ? { bank: d.bank } : {}) }, true);
  makeRoom(d.name, road);
  const p = d.pit, s = p.side, lane = ribbon(points(p.line), { inn: p.inn, out: p.out, z: p.z, bi: p.bi, bo: p.bo }, false), [g0, g1] = p.garages.map(v => v * 2), [l0, l1] = (p.drawn || p.main).map(v => v * 2);
  const look = LOOK[d.name] || {}, { n, K } = road, street = d.street === 2, desert = d.ground === "sand";

  // ---------- pieces ----------
  const buffer = (pos, uv, idx, col) => { const b = new T.BufferGeometry(); b.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); if (uv) b.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); if (col) b.setAttribute("color", new T.Float32BufferAttribute(col, 3)); b.setIndex(idx); b.computeVertexNormals(); return b; };
  const mesh = (geo, mat, { cast = false, receive = true, order } = {}) => { const m = new T.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = receive; if (order != null) m.renderOrder = order; g.add(m); return m; };
  const each = R => R.closed ? R.n + 1 : R.n;
  const val = (o, k) => typeof o === "function" ? o(k) : o;
  function strip(R, o1, o2, up, use = () => true, vPer = 14, from = 0, to = each(R)) {   // lying along a road between two offsets
    const pos = [], uv = [], idx = []; let run = -1;
    for (let i = from; i < to; i++) {
      const k = R.k(i); if (!use(k)) { run = -1; continue; }
      let a = val(o1, k), b = val(o2, k), u = 0; if (a > b) [a, b, u] = [b, a, 1];
      const v = pos.length / 3; pos.push(...R.at(k, a, up), ...R.at(k, b, up)); uv.push(u, i * 2 / vPer, 1 - u, i * 2 / vPer);
      if (run >= 0) idx.push(v - 2, v, v - 1, v - 1, v, v + 1); run = v;
    }
    return buffer(pos, uv, idx);
  }
  function upright(R, off, h0, h1, use = () => true, uPer = 16, from = 0, to = each(R)) {   // standing along a road
    const pos = [], uv = [], idx = []; let run = -1;
    for (let i = from; i < to; i++) {
      const k = R.k(i); if (!use(k)) { run = -1; continue; }
      const v = pos.length / 3, o = val(off, k); pos.push(...R.at(k, o, h0), ...R.at(k, o, h1)); uv.push(i * 2 / uPer, 0, i * 2 / uPer, 1);
      if (run >= 0) idx.push(v - 2, v, v - 1, v - 1, v, v + 1); run = v;
    }
    return buffer(pos, uv, idx);
  }
  const picture = (w, h, draw, srgb = true) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; own.push(t); return t; };
  const many = (geo, mat, list, { cast = false } = {}) => { if (!list.length) return null; const m = new T.InstancedMesh(geo, mat, list.length); list.forEach((x, i) => m.setMatrixAt(i, x)); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; g.add(m); return m; };
  const place = (pos, yaw = 0, sx = 1, sy = 1, sz = 1) => new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(sx, sy, sz)).setPosition(...pos);
  const yawOf = ([a, b]) => Math.atan2(b, a);

  // ---------- the ground's heights: the road's own near it, easing out over the land between ----------
  const xs = road.S.map(q => q[0]), ys = road.S.map(q => q[1]), M = 330, X0 = Math.min(...xs) - M, X1 = Math.max(...xs) + M, Y0 = Math.min(...ys) - M, Y1 = Math.max(...ys) + M;
  const CELL = 12, W = Math.ceil((X1 - X0) / CELL) + 1, H = Math.ceil((Y1 - Y0) / CELL) + 1, hgt = new Float32Array(W * H), fixed = new Uint8Array(W * H), low = Math.min(...road.z);
  {
    const best = new Float32Array(W * H).fill(1e9), press = (R, reach, sink, top = R.z) => { for (let i = 0; i < R.n; i += 2) {
      const [x, y] = R.S[i], r = reach(i), cx = (x - X0) / CELL, cy = (y - Y0) / CELL, c = Math.ceil(r / CELL) + 1;
      for (let b = Math.max(0, Math.floor(cy - c)); b <= Math.min(H - 1, cy + c); b++) for (let a = Math.max(0, Math.floor(cx - c)); a <= Math.min(W - 1, cx + c); a++) {
        const e = Math.hypot(a - cx, b - cy) * CELL, q = b * W + a, z = top[i] - sink; if (e > r) continue;
        if (!fixed[q] || e < best[q] - 14 || (e < best[q] + 14 && z < hgt[q] - 2.5) || (e < best[q] && Math.abs(z - hgt[q]) < 2.5)) { hgt[q] = z; best[q] = Math.min(e, best[q]); fixed[q] = 1; }
      }
    } };
    press(road, i => Math.max(Math.abs(road.bl[i]), Math.abs(road.br[i])) + 13, .5);
    // (by the pit lane, no higher than the track beside it: they aren't always level)
    press(lane, i => i >= l0 && i < l1 ? 26 : 0, .5, lane.z.map((z, i) => { const [x, y] = lane.S[i]; let m = z; for (let k = 0; k < n; k += 3) if (Math.abs(road.S[k][0] - x) < 34 && Math.abs(road.S[k][1] - y) < 34) m = Math.min(m, road.z[k]); return m; }));
    const far = []; for (let i = 0; i < n; i += 24) far.push([...road.S[i], road.z[i] - .5]);
    for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) if (!fixed[b * W + a]) { let w = 0, z = 0; for (const [x, y, h] of far) { const e = 1 / ((X0 + a * CELL - x) ** 2 + (Y0 + b * CELL - y) ** 2 + 400) ** 1.5; w += e; z += e * h; } hgt[b * W + a] = z / w; }
    for (let pass = 0; pass < 50; pass++) for (let b = 1; b < H - 1; b++) for (let a = 1; a < W - 1; a++) { const q = b * W + a; if (!fixed[q]) hgt[q] = (hgt[q - 1] + hgt[q + 1] + hgt[q - W] + hgt[q + W]) / 4; }
  }
  const land = (x, y) => { const a = clamp((x - X0) / CELL, 0, W - 1.001), b = clamp((y - Y0) / CELL, 0, H - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j, q = j * W + i; return lerp(lerp(hgt[q], hgt[q + 1], u), lerp(hgt[q + W], hgt[q + W + 1], u), v); };

  // ---------- what the ground is made of: a picture of the whole place (red: tarmac, green: gravel, blue: water, yellow: grass,
  // magenta: woods, cyan: painted run-off) ----------
  const size = Math.max(X1 - X0, Y1 - Y0), px = phone ? 2048 : 4096;
  const map = document.createElement("canvas"); map.width = map.height = px;
  {
    const c = map.getContext("2d"), k = px / size; c.fillStyle = "#000"; c.fillRect(0, 0, px, px);
    const trace = P => { P.forEach(([x, y], i) => c[i ? "lineTo" : "moveTo"]((x - X0) * k, (y - Y0) * k)); c.closePath(); };
    const fill = (list, colour) => { c.fillStyle = colour; for (const rings of list) { c.beginPath(); for (const r of rings) trace(points(r)); c.fill("evenodd"); } };
    fill(d.green, "#ff0"); fill(d.wood || [], "#f0f"); fill(d.asphalt, "#f00"); fill(d.water, "#00f");
    c.fillStyle = "#f00";   // beside the road: tarmac to the walls on a street circuit, a strip past the white line elsewhere
    for (let i = 0; i < n; i++) { const a = i, b = (i + 1) % n, w = (q, e, o) => d.apron ? Math.abs(o) : Math.abs(e) + 1.4; c.beginPath(); trace([road.at(a, w(a, road.left[a], road.bl[a])), road.at(b, w(b, road.left[b], road.bl[b])), road.at(b, -w(b, road.right[b], road.br[b])), road.at(a, -w(a, road.right[a], road.br[a]))].map(q => [q[0], -q[2]])); c.fill(); }
    // ... and behind wide painted run-off, a good way further out
    if (d.apron) for (const [side, , ...P] of BANDS[d.name] || []) for (let j = 0; j < P.length - 3; j += 3) if (Math.max(P[j + 2], P[j + 5]) > 12 && P[j + 2] < 30) for (let i = P[j] >> 1; i <= P[j + 3] >> 1; i += 2) { const q = road.k(i), [x, , y] = road.at(q, side * ((side > 0 ? road.left : road.right)[q] + 24)); c.beginPath(); c.arc((x - X0) * k, (-y - Y0) * k, 24 * k, 0, 7); c.fill(); }
    for (let i = l0; i < l1 - 1; i++) { c.beginPath(); trace([lane.at(i, s * (lane.inn[i] + .8)), lane.at(i + 1, s * (lane.inn[i + 1] + .8)), lane.at(i + 1, -s * (lane.out[i + 1] + (i >= g0 && i < g1 ? 26 : .8))), lane.at(i, -s * (lane.out[i] + (i >= g0 && i < g1 ? 26 : .8)))].map(q => [q[0], -q[2]])); c.fill(); }
    const lay = (kind, colour) => { c.fillStyle = colour; for (const P of grounds(d.name, road, kind)) { c.beginPath(); trace(P); c.fill(); } };
    lay("tarmac", "#f00"); fill(d.gravel.map(r => [r]), "#0f0"); lay("gravel", "#0f0");
    if (look.paint) {   // the painted run-off, outside each corner and a little on past it
      c.fillStyle = "#0ff"; const [, wide] = look.paint;
      for (const [side, edge, off] of [[1, road.left, road.bl], [-1, road.right, road.br]]) {
        const w = Float32Array.from(K, (_, i) => { let v = 0; for (let q = -14; q <= 14; q++) v += clamp((-side * K[road.k(i + q)] * 260 - 1) / .5, 0, 1); return Math.min(1, v / 20) * wide; });
        for (let i = 0; i < n; i++) { const a = i, b = (i + 1) % n, r = k => side * (edge[k] + Math.max(0, Math.min(w[k] * 1.1, off[k] > 0 ? off[k] - edge[k] - .5 : 99))); if (w[a] < .1 && w[b] < .1) continue; c.beginPath(); trace([road.at(a, side * edge[a]), road.at(b, side * edge[b]), road.at(b, r(b)), road.at(a, r(a))].map(q => [q[0], -q[2]])); c.fill(); }
      }
    }
  }
  const mask = new T.CanvasTexture(map); mask.flipY = false; mask.anisotropy = 4; own.push(mask);
  const speck = (r, gr, b, k) => picture(256, 256, (c, w, h) => { const im = c.createImageData(w, h); for (let i = 0; i < w * h; i++) { const v = 1 + (rnd() - .5) * k; im.data.set([r * v, gr * v, b * v, 255], i * 4); } c.putImageData(im, 0, 0); });
  const paving = speck(112, 114, 117, .16), tar = speck(80, 78, 74, .3), base = { grass: tx.grass, sand: tx.sand, paved: paving }[d.ground];
  const lin = c => new T.Color(c), over = (c, by) => { const a = lin(c), b = lin(by); return new T.Vector3(a.r / b.r, a.g / b.g, a.b / b.b).multiplyScalar(.86); }, LAWN = "#345127", MEAN = { grass: LAWN, sand: "#937e5d", paved: "#707275" }[d.ground];   // (a texture's own average, and what it should be)
  const tint = look.land ? over(look.land, MEAN) : new T.Vector3(1, 1, 1), lawn = over(d.ground === "grass" && look.land ? look.land : "#5a7040", LAWN), spray = lin(look.paint?.[0] || "#2f8468");
  const earth = o => { const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, ...o });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { mask: { value: mask }, tBase: { value: base }, tGreen: { value: tx.grass }, tTar: { value: tar }, tGravel: { value: tx.gravel }, box: { value: new T.Vector3(X0, Y0, size) }, tint: { value: tint }, lawn: { value: lawn }, spray: { value: spray } });
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vW; uniform sampler2D mask, tBase, tGreen, tTar, tGravel; uniform vec3 box, tint, lawn, spray; float wetland = 0.;")
        .replace("#include <map_fragment>", `vec2 w = vec2(vW.x, -vW.z), q = (w - box.xy) / box.z; vec3 k = smoothstep(.3, .7, texture2D(mask, q).rgb) * step(abs(q.x - .5), .5) * step(abs(q.y - .5), .5);
          float grass = min(k.r, k.g), woods = min(k.r, k.b), sprayed = min(k.g, k.b), tarmac = max(0., k.r - grass - woods), stones = max(0., k.g - grass - sprayed); wetland = max(0., k.b - woods - sprayed); float rest = max(0., 1. - max(k.r, max(k.g, k.b)));
          float broad = texture2D(tGreen, w / 97.).g * 1.6 + texture2D(tGreen, w / 31.).g * .9; broad = clamp(.62 + broad, .7, 1.25);
          diffuseColor.rgb = (texture2D(tBase, w / 8.).rgb * tint * rest + texture2D(tGreen, w / 8.).rgb * (lawn * grass + vec3(.55, .62, .5) * woods)) * broad + spray * (.45 + texture2D(tTar, w / 5.).g * 2.5) * sprayed + texture2D(tTar, w / 5.).rgb * tarmac + texture2D(tGravel, w / 4.).rgb * stones + vec3(.010, .026, .024) * wetland;`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(roughness, .22, wetland);");
    };
    return m; };
  mats.earth = earth({}); mats.near = earth({ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  {
    const pos = [], idx = []; for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) { pos.push(X0 + a * CELL, hgt[b * W + a], -(Y0 + b * CELL)); if (a && b) { const q = b * W + a; idx.push(q - W - 1, q - W, q, q - W - 1, q, q - 1); } }
    mesh(buffer(pos, null, idx), mats.earth);
    // on to the horizon: drawn first, leaving no depth behind
    mats.horizon = new T.MeshStandardMaterial({ map: base, color: new T.Color(tint.x * .85, tint.y * .85, tint.z * .85), roughness: 1, depthWrite: false }); const plane = new T.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2).translate((X0 + X1) / 2, low - 1.5, -(Y0 + Y1) / 2), u = plane.getAttribute("uv"); for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i) * 1100, u.getY(i) * 1100);
    const wasRepeat = base.repeat.clone(); base.repeat.set(1, 1); own.push({ dispose() { base.repeat.copy(wasRepeat); } }); mesh(plane, mats.horizon).renderOrder = -1;
  }

  // ---------- the road, its kerbs and lines ----------
  mats.asphalt = new T.MeshStandardMaterial({ map: tx.asphalt, roughnessMap: tx.asphaltRough, normalMap: tx.asphaltNormal, normalScale: new T.Vector2(.6, .6), roughness: 1 });
  mesh(strip(road, k => -road.right[k], k => road.left[k], 0), mats.asphalt);
  const sides = [{ side: 1, edge: road.left, off: road.bl }, { side: -1, edge: road.right, off: road.br }];
  for (const { side, edge, off } of sides) mesh(strip(road, k => side * (edge[k] - .02), k => side * Math.max(edge[k] + .3, Math.abs(off[k]) + (off[k] > 0 ? 2.5 : 0)), -.015), mats.near);
  const paint = new T.MeshStandardMaterial({ color: 0xf0f0ee, roughness: .6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }); mats.paint = paint;
  mats.kerb = new T.MeshStandardMaterial({ map: tx.kerb, normalMap: tx.kerbNormal, roughness: .55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  if (look.kerb) mats.kerb.onBeforeCompile = sh => {   // its red and white blocks in this circuit's own two colours
    const [a, b] = look.kerb.map(lin); Object.assign(sh.uniforms, { kerbA: { value: a }, kerbB: { value: b } });
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 kerbA, kerbB;").replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb = mix(kerbA, kerbB, smoothstep(.1, .5, diffuseColor.g / max(diffuseColor.r, .01))) * (.75 + .25 * diffuseColor.r);");
  };
  mats.verge = new T.MeshStandardMaterial({ map: tx.verge, roughness: .9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); tx.verge.repeat.set(1, 1);
  const wideLane = k => { const [x, y] = road.S[k]; for (let i = l0; i < l1; i += 4) if (Math.hypot(lane.S[i][0] - x, lane.S[i][1] - y) < 11) return true; return false; };   // (where the pit lane joins: no kerb)
  const joins = Array.from({ length: n }, (_, k) => wideLane(k));
  for (const { side, edge } of sides) {
    const on = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (side * K[i] > 1 / 210) for (let q = -5; q <= 6; q++) on[road.k(i + q)] = 1;                                                        // the inside
      if (side * K[i] < -1 / 210 && side * K[road.k(i + 1)] >= -1 / 210) for (let q = -14; q <= 22; q++) on[road.k(i + q)] = 1;                 // the outside, on the way out
    }
    const use = k => on[k] && !(joins[k] && side === pitSideAt(k)), w = street ? .8 : 1.35;
    const kerb = strip(road, k => side * (edge[k] - .05), k => side * (edge[k] + w), .03, use, 2.4), uv = kerb.getAttribute("uv"); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));   // (red and white by turns along it)
    mesh(kerb, mats.kerb);
    if (!street && !look.paint && !BANDS[d.name]) mesh(strip(road, k => side * (edge[k] + w), k => side * (edge[k] + w + 1.6), .004, use, 4), mats.verge);
  }
  function pitSideAt(k) { const [x, y] = road.S[k]; let b = 1e9, q = 0; for (let i = l0; i < l1; i += 4) { const e = Math.hypot(lane.S[i][0] - x, lane.S[i][1] - y); if (e < b) { b = e; q = i; } } return Math.sign((lane.S[q][0] - x) * road.N[k][0] + (lane.S[q][1] - y) * road.N[k][1]) || 1; }
  if (BANDS[d.name]) for (const [mat, G, order] of runoff(d.name, road, picture, T, phone)) { mats["run" + g.children.length] = mat; mesh(buffer(G.pos, G.uv, G.idx), mat, { order }); }
  // the start line and the grid: 22 boxes, 8 m apart, each side in turn
  const flat = (R, i, o1, o2, len, up = .012) => { const a = Math.round(i), f = v => { const q = R.at(a, v, up), t = R.T[R.k(a)]; return [[q[0] - t[0] * len / 2, q[1], q[2] + t[1] * len / 2], [q[0] + t[0] * len / 2, R.at(a, v, up)[1], q[2] - t[1] * len / 2]]; }; const [a0, a1] = f(Math.min(o1, o2)), [b0, b1] = f(Math.max(o1, o2)); return [a0, a1, b0, b1]; };
  const marks = (list, mat) => { const pos = [], idx = []; for (const q of list) { const v = pos.length / 3; for (const c of q) pos.push(...c); idx.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); } if (pos.length) mesh(buffer(pos, null, idx), mat); };
  {
    const list = [flat(road, 0, -road.right[0] + .3, road.left[0] - .3, .5)];
    for (let q = 0; q < 22; q++) { const i = -4 - q * 4, k = road.k(i), c = (road.left[k] - road.right[k]) / 2, o = c + (q % 2 ? -1 : 1) * (road.left[k] + road.right[k]) / 4.4; list.push(flat(road, i, o - 1.35, o + 1.35, .16), ...[-1.35, 1.35].map(e => flat(road, i - .5, o + e - .07, o + e + .07, 1.1))); }
    marks(list, paint);
  }

  // ---------- barriers: concrete with blank boards by the streets, straights and pits; steel rails; padding outside corners ----------
  const rail = picture(256, 64, (c, w, h) => { c.fillStyle = "#6f7378"; c.fillRect(0, 0, w, h); for (let b = 0; b < 3; b++) { const y = 3 + b * 20, k = c.createLinearGradient(0, y, 0, y + 17); [["0", "#9ea3a8"], [".25", "#dfe2e5"], [".5", "#878c92"], [".75", "#dfe2e5"], ["1", "#8d9297"]].forEach(([o, v]) => k.addColorStop(+o, v)); c.fillStyle = k; c.fillRect(0, y, w, 17); } c.fillStyle = "#4e5257"; for (let x = 0; x < w; x += 64) c.fillRect(x, 0, 5, h); });
  tx.wall.repeat.set(1, 1); tx.tecpro.repeat.set(1, 1); tx.fence.repeat.set(1 / .24, 1 / .24 * 3.4);
  mats.wall = new T.MeshStandardMaterial({ map: tx.wall, roughness: .85, side: T.DoubleSide }); mats.tecpro = new T.MeshStandardMaterial({ map: tx.tecpro, roughness: .7, side: T.DoubleSide }); mats.rail = new T.MeshStandardMaterial({ map: rail, roughness: .5, metalness: .4, side: T.DoubleSide });
  mats.cap = new T.MeshStandardMaterial({ color: 0x9c9c98, roughness: .9 }); mats.fence = new T.MeshStandardMaterial({ color: 0x9da1a8, map: tx.fence, transparent: true, alphaTest: .02, depthWrite: false, side: T.DoubleSide, metalness: .6, roughness: .45 }); mats.post = new T.MeshStandardMaterial({ color: 0x6c7077, metalness: .7, roughness: .4 });
  const stands = d.stands.map(([x, y, fx, fy, w, dp]) => ({ x: x / 10, y: y / 10, f: [fx / 1000, fy / 1000], w: w / 10, d: dp / 10 })), posts = [], towers = [];
  for (const { side, edge, off } of sides) {
    const ok = k => off[k] > 0, bend = k => side * K[k] < -1 / 260 && ok(k) && off[k] - edge[k] > 5, seen = Uint8Array.from({ length: n }, (_, k) => { const q = road.at(k, side * off[k]); return stands.some(v => Math.hypot(v.x - q[0], v.y + q[2]) < 34 + v.w / 2) ? 1 : 0; });
    const straight = k => Math.min(k, n - k) < 150, conc = k => ok(k) && !bend(k) && (street || straight(k) || seen[k]), steel = k => ok(k) && !bend(k) && !conc(k), high = k => ok(k) && (street || straight(k) || seen[k]);
    const o = k => side * off[k];
    mesh(upright(road, o, -.4, 1, conc), mats.wall, { cast: true }); mesh(upright(road, o, -.1, 1.05, steel, 8), mats.rail, { cast: true }); mesh(upright(road, o, -.1, 1.1, bend, 6), mats.tecpro, { cast: true });
    mesh(strip(road, o, k => side * (off[k] + .45), 1, k => conc(k) || bend(k), 4), mats.cap); mesh(upright(road, k => side * (off[k] + .3), 1, 4.2, high, 1), mats.fence, { receive: false });
    for (let i = 0; i < n; i += 2) if (high(i)) posts.push(place(road.at(i, side * (off[i] + .3), 1)));
    for (let i = side > 0 ? 0 : 16; i < n; i += 32) if (ok(i)) towers.push(road.at(i, side * (off[i] + 6), -.5));
  }

  // ---------- the pit lane ----------
  const from = clamp(l0, 0, lane.n - 2), to = clamp(l1, from + 2, lane.n), main = k => k >= g0 && k <= g1;
  mats.lane = mats.asphalt.clone(); mats.lane.map = tar; mats.lane.normalMap = mats.lane.roughnessMap = null; mats.lane.roughness = .92; mats.lane.polygonOffset = true; mats.lane.polygonOffsetFactor = -1; mats.lane.polygonOffsetUnits = -2;
  mesh(strip(lane, k => -s * lane.out[k], k => s * lane.inn[k], .012, undefined, 5, from, to), mats.lane);
  mesh(strip(lane, k => -s * (lane.out[k] - .02), k => -s * Math.max(lane.out[k] + .3, (lane.bo[k] || lane.out[k]) + 2), -.02, k => !main(k), 6, from, to), mats.near);
  const inn = lane.inn, out = lane.out, F = p.front, wallAt = p.wall;
  // white edges, the line between the fast lane and the working lane, and the lines where the speed limit starts and ends
  mesh(strip(lane, k => s * (inn[k] - .32), k => s * (inn[k] - .2), .02, undefined, 5, from, to), paint);
  mesh(strip(lane, k => -s * (out[k] - .32), k => -s * (out[k] - .2), .02, k => !main(k), 5, from, to), paint);
  mesh(strip(lane, -s * 1.9, -s * 2.05, .02, main, 5, from, to), paint);
  marks([g0 - 12, g1 + 12].map(i => clamp(i, from, to - 1)).map(i => flat(lane, i, -s * out[i] * .96, s * inn[i] * .92, .35, .024)), paint);
  // the walls: concrete along the box stretch, rails on the way in and out
  const wallOn = k => lane.bi[k] > 0 && k >= g0 - 20 && k <= g1 + 20, railOn = k => lane.bi[k] > 0 && !wallOn(k);
  mesh(upright(lane, k => s * lane.bi[k], -.3, 1.05, wallOn), mats.wall, { cast: true }); mesh(strip(lane, k => s * lane.bi[k], k => s * (lane.bi[k] + .4), 1.05, wallOn, 4), mats.cap); mesh(upright(lane, k => s * (lane.bi[k] + .35), 1.05, 3.2, wallOn, 1), mats.fence, { receive: false });
  mesh(upright(lane, k => s * lane.bi[k], -.1, 1, railOn, 8), mats.rail, { cast: true }); mesh(upright(lane, k => -s * lane.bo[k], -.1, 1.05, k => lane.bo[k] > 0 && k >= from && k < to && !main(k), 8), mats.rail, { cast: true });
  const stops = [];   // each team's box: where along the lane its car stops (F1's units)
  // garages: eleven teams, each its own stretch: doors open on a lit garage, its colour over them, its box on the ground and its stand at the pit wall
  {
    const bay = clamp((g1 - g0) / 11, 3, 18), teams = Math.min(11, Math.floor((g1 - g0) / bay)), tall = 3.6;
    const inside = picture(1024, 256, (c, w, h) => {
      c.fillStyle = "#15171b"; c.fillRect(0, 0, w, h); const k = c.createLinearGradient(0, 0, 0, h); k.addColorStop(0, "#c9ced6"); k.addColorStop(.16, "#7d838d"); k.addColorStop(.6, "#3a3e46"); k.addColorStop(1, "#8d9198");
      for (let q = 0; q < 2; q++) { const x = 26 + q * 500; c.fillStyle = k; c.fillRect(x, 10, 472, h - 10); c.fillStyle = "#f4f8ff"; for (let l = 0; l < 4; l++) c.fillRect(x + 30 + l * 112, 22, 76, 7); c.fillStyle = "#1d2026"; for (let l = 0; l < 7; l++) c.fillRect(x + 14 + l * 65, 118 + (l % 3) * 12, 44, h - 128 - (l % 3) * 12); c.fillStyle = "#e7e9ec"; for (let l = 0; l < 3; l++) c.fillRect(x + 60 + l * 150, 74, 74, 34); }
      c.fillStyle = "#d9dbdf"; c.fillRect(0, 0, w, 12); c.fillRect(0, 0, 26, h); c.fillRect(498, 0, 28, h); c.fillRect(998, 0, 26, h);
    });
    mats.garage = new T.MeshStandardMaterial({ map: inside, emissiveMap: inside, emissive: 0xffffff, emissiveIntensity: .35, roughness: .8, side: T.DoubleSide }); night.push([mats.garage, 1.1, .35]);
    mats.pitwall = new T.MeshStandardMaterial({ color: 0xdfe1e5, roughness: .8, side: T.DoubleSide });
    const face = -s * (F - .1), end = g0 + Math.round(teams * bay), solid = k => k >= g0 && k <= end;
    mesh(upright(lane, face, 0, tall, solid, bay * 2), mats.garage); 
    mesh(upright(lane, face, tall + .9, 7.4, solid, 16), mats.pitwall, { cast: true }); mesh(strip(lane, face, -s * (F + 9), 7.4, solid, 12), mats.pitwall, { cast: true }); mesh(strip(lane, -s * (F - 1.7), face, tall + .95, solid, 12), mats.pitwall, { cast: true });
    const perch = [], box = (o1, o2, i, len) => flat(lane, i, o1, o2, len, .026), seat = new T.BoxGeometry(5.2, .25, 1.7).translate(0, 2.5, 0);
    for (let t = 0; t < teams; t++) {
      const a = Math.round(g0 + t * bay), b = Math.round(g0 + (t + 1) * bay), mid = (a + b) >> 1, col = new T.Color(GARAGE[t]), mat = new T.MeshStandardMaterial({ color: col, roughness: .55, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }); mats["team" + t] = mat;
      mesh(upright(lane, face, tall, tall + .95, k => k >= a && k <= b, 8), mat);
      stops.push([CREWS[t], lane.S[mid][0] * 10, lane.S[mid][1] * 10]);
      const o = F - 3.3, L = 5.8, c0 = -s * (o - 1.15), c1 = -s * (o + 1.15);   // where the car stops
      marks([box(c0, c0 + Math.sign(c1 - c0) * .14, mid, L), box(c1, c1 - Math.sign(c1 - c0) * .14, mid, L)], mat); marks([box(c0, c1, mid + 1.3, .14), box(c0, c1, mid - 1.3, .14)], paint);
      if (wallAt > 2 && t < teams) perch.push(place(lane.at(mid, s * (wallAt - .2), 0), yawOf(lane.T[mid])));
    }
    many(seat, mats.pitwall, perch, { cast: true }); many(new T.BoxGeometry(4.6, .95, .5).translate(0, 1.5, 0), mats.post, perch);
    many(new T.BoxGeometry(.12, 2.5, .12).translate(-2.4, 1.25, 0), mats.post, perch); many(new T.BoxGeometry(.12, 2.5, .12).translate(2.4, 1.25, 0), mats.post, perch);
  }
  many(new T.BoxGeometry(.08, 3.2, .08).translate(0, 1.6, 0), mats.post, posts, { cast: true });

  // ---------- stands: rows of people rising away from the track, a roof over the big ones ----------
  if (stands.length) {
    const seat = { pos: [], uv: [], idx: [] }, shell = { pos: [], uv: [], idx: [] }, roof = { pos: [], uv: [], idx: [] };
    const quad = (o, a, b, c, e, u = 1, v = 1) => { const q = o.pos.length / 3; o.pos.push(...a, ...b, ...c, ...e); o.uv.push(0, 0, u, 0, 0, v, u, v); o.idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); };
    for (const v of stands) {
      const [fx, fy] = v.f, ux = -fy, uy = fx, y0 = land(v.x, v.y) + .2, rise = Math.min(13, v.d * .52), top = y0 + 1.6 + rise, P = (a, b, h) => [v.x + ux * a + fx * b, h, -(v.y + uy * a + fy * b)], w = v.w / 2, e = v.d / 2, rows = clamp(Math.round(v.d / .85), 4, 26);
      for (let r = 0; r < rows; r++) { const b0 = e - v.d * r / rows, b1 = e - v.d * (r + 1) / rows, h = y0 + 1.6 + rise * r / rows, h1 = y0 + 1.6 + rise * (r + 1) / rows, t = (r % 16) / 16, q = seat.pos.length / 3; seat.pos.push(...P(w, b0, h), ...P(-w, b0, h), ...P(w, b0 - .05, h1), ...P(-w, b0 - .05, h1), ...P(w, b1, h1), ...P(-w, b1, h1)); const u = v.w / 32; seat.uv.push(0, t, u, t, 0, t + .05, u, t + .05, 0, t + .0625, u, t + .0625); seat.idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3, q + 2, q + 3, q + 4, q + 4, q + 3, q + 5); }
      quad(shell, P(w, e, y0 - 2), P(-w, e, y0 - 2), P(w, e, y0 + 1.6), P(-w, e, y0 + 1.6)); quad(shell, P(-w, -e, y0 - 3), P(w, -e, y0 - 3), P(-w, -e, top + .8), P(w, -e, top + .8));
      for (const a of [w, -w]) quad(shell, P(a, e, y0 - 2), P(a, -e, y0 - 3), P(a, e, y0 + 1.6), P(a, -e, top));
      if (v.d > 14) { quad(roof, P(w, e - 1, top + 5.2), P(-w, e - 1, top + 5.2), P(w, -e, top + 4), P(-w, -e, top + 4)); quad(shell, P(-w, -e, top), P(w, -e, top), P(-w, -e, top + 4), P(w, -e, top + 4)); }
    }
    tx.crowd.repeat.set(1, 1); mats.crowd = new T.MeshStandardMaterial({ map: tx.crowd, roughness: .9, side: T.DoubleSide }); mats.shell = new T.MeshStandardMaterial({ color: 0xb9bdc4, roughness: .8, side: T.DoubleSide }); mats.roof = new T.MeshStandardMaterial({ color: 0xe4e7eb, roughness: .55, metalness: .25, side: T.DoubleSide });
    for (const [o, m] of [[seat, mats.crowd], [shell, mats.shell], [roof, mats.roof]]) if (o.pos.length) mesh(buffer(o.pos, o.uv, o.idx), m, { cast: true });
  }

  // ---------- buildings: walls with rows of windows (lit after dark), flat roofs ----------
  // from the helicopter, whatever stands between the camera and its car opens up there (a tall pit building, Monaco's streets and tunnel)
  const seen = { value: new T.Vector4() };   // that car, and how wide an opening (0: none)
  const opens = m => m.onBeforeCompile = sh => {
    sh.uniforms.seen = seen; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSee;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSee = (modelMatrix * vec4(position, 1.)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vSee; uniform vec4 seen;").replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (seen.w > 0.) { vec3 a = seen.xyz - cameraPosition; float t = clamp(dot(vSee - cameraPosition, a) / dot(a, a), 0., 1.); if (t < .97 && distance(vSee, cameraPosition + a * t) < seen.w * (.35 + .65 * t)) discard; }");
  };
  {
    const walls = { pos: [], uv: [], idx: [], col: [] }, tops = { pos: [], idx: [], col: [] }, tones = WALLS[d.name] || WALLS.default, C = new T.Color();
    for (const [h, b, ...r] of d.blds) {
      const P = points(r); if (P.length < 3) continue; let area = 0; P.forEach((q, i) => { const w = P[(i + 1) % P.length]; area += q[0] * w[1] - w[0] * q[1]; }); if (area < 0) P.reverse();
      const base = Math.min(...P.map(q => land(q[0], q[1]))), y0 = b ? base + .5 + b / 10 : base - 1, y1 = base + .5 + h / 10, glass = h > 420; C.set(glass ? ["#8fa3b5", "#a9b8c4", "#7e92a6"][rnd() * 3 | 0] : tones[rnd() * tones.length | 0]); const m = .88 + rnd() * .16, c = [C.r * m, C.g * m, C.b * m];
      let ground = 0; P.forEach((q, i) => { const w = P[(i + 1) % P.length]; ground += (q[0] * w[1] - w[0] * q[1]) / 2; }); const tiled = h < 420 && Math.abs(ground) < 1500 && rnd() < (look.roofs || 0), R = new T.Color(tiled ? TILES[rnd() * TILES.length | 0] : FLAT[rnd() * FLAT.length | 0]), top = glass ? c.map(v => v * .8) : [R.r * m, R.g * m, R.b * m];
      let run = 0; P.forEach((q, i) => { const w = P[(i + 1) % P.length], L = Math.hypot(w[0] - q[0], w[1] - q[1]), v = walls.pos.length / 3; if (L < .1) return; walls.pos.push(q[0], y0, -q[1], w[0], y0, -w[1], q[0], y1, -q[1], w[0], y1, -w[1]); const small = h < 45, u0 = small ? 0 : run / 25.6, u1 = small ? 0 : (run + Math.round(L / 3.2) * 3.2) / 25.6, v1 = small ? 0 : Math.round((y1 - y0) / 3.3) * 3.3 / 26.4; walls.uv.push(u0, 0, u1, 0, u0, v1, u1, v1); for (let k = 0; k < 4; k++) walls.col.push(...c); walls.idx.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); run += L; });
      const v = tops.pos.length / 3; for (const q of P) { tops.pos.push(q[0], y1, -q[1]); tops.col.push(...top); } for (const f of T.ShapeUtils.triangulateShape(P.map(q => new T.Vector2(...q)), [])) tops.idx.push(v + f[0], v + f[1], v + f[2]);
      if (b) { const v2 = tops.pos.length / 3; for (const q of P) { tops.pos.push(q[0], y0, -q[1]); tops.col.push(.3, .3, .32); } for (const f of T.ShapeUtils.triangulateShape(P.map(q => new T.Vector2(...q)), [])) tops.idx.push(v2 + f[0], v2 + f[2], v2 + f[1]); }
    }
    const lit = [], panes = picture(256, 256, (c, w) => { c.fillStyle = "#fff"; c.fillRect(0, 0, w, w); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { if (!x && !y) continue; const v = 60 + rnd() * 50; c.fillStyle = `rgb(${v * .8},${v * .95},${v * 1.1})`; c.fillRect(x * 32 + 7, y * 32 + 7, 18, 18); lit.push(rnd() < .4); } });
    const glow = picture(256, 256, (c, w) => { c.fillStyle = "#000"; c.fillRect(0, 0, w, w); let i = 0; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { if (!x && !y) continue; if (lit[i++]) { c.fillStyle = ["#ffd9a0", "#ffe9c9", "#cfe0ff"][rnd() * 3 | 0]; c.fillRect(x * 32 + 7, y * 32 + 7, 18, 18); } } });
    panes.flipY = glow.flipY = false;
    mats.building = new T.MeshStandardMaterial({ map: panes, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true, roughness: .8 }); night.push([mats.building, .9, 0]); mats.rooftop = new T.MeshStandardMaterial({ vertexColors: true, roughness: .95 });
    [mats.building, mats.rooftop].forEach(opens);
    if (walls.pos.length) { mesh(buffer(walls.pos, walls.uv, walls.idx, walls.col), mats.building, { cast: true }); mesh(buffer(tops.pos, null, tops.idx, tops.col), mats.rooftop); }
  }

  // ---------- bridges over the road, and Monaco's tunnel ----------
  const nearRoad = (x, y) => { let b = 1e9, q = 0; for (let i = 0; i < n; i += 3) { const e = (road.S[i][0] - x) ** 2 + (road.S[i][1] - y) ** 2; if (e < b) { b = e; q = i; } } return [q, Math.sqrt(b)]; };
  mats.deck = new T.MeshStandardMaterial({ color: 0xb7b9bc, roughness: .85, side: T.DoubleSide });
  for (const [w, ...r] of d.bridges) {
    const P = points(r), h = Math.max(...P.map(q => nearRoad(...q)).filter(q => q[1] < 60).map(q => road.z[q[0]]), low) + 6.2, half = w / 20, pos = [], idx = [];
    P.forEach((q, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L * half, ny = (b[0] - a[0]) / L * half, v = pos.length / 3; for (const [sx, y] of [[1, 1.1], [1, -1], [-1, -1], [-1, 1.1]]) pos.push(q[0] + nx * sx, h + y, -(q[1] + ny * sx)); for (const [sx, y] of [[1, 0], [-1, 0]]) pos.push(q[0] + nx * sx, h + y, -(q[1] + ny * sx)); if (i) for (const [a0, b0] of [[0, 1], [1, 2], [2, 3], [5, 4]]) idx.push(v - 6 + a0, v + a0, v - 6 + b0, v - 6 + b0, v + a0, v + b0); });
    mesh(buffer(pos, null, idx), mats.deck, { cast: true });
    for (const q of [P[0], P.at(-1)]) { const y = land(...q), m = new T.Mesh(new T.BoxGeometry(2, Math.max(.5, h - y), w / 10), mats.deck); m.position.set(q[0], (h + y) / 2, -q[1]); const o = q === P[0] ? P[1] : P.at(-2); m.rotation.y = Math.atan2(o[1] - q[1], o[0] - q[0]); m.castShadow = true; g.add(m); }
  }
  if (d.tunnels.length) {
    const a = d.tunnels[0][0] * 2, b = d.tunnels.at(-1)[1] * 2, inT = k => k >= a && k <= b, up = 5.4;
    mats.tunnel = new T.MeshStandardMaterial({ color: 0xc9c4b8, roughness: .7, side: T.DoubleSide }); opens(mats.tunnel); mats.lamps = new T.MeshBasicMaterial({ color: new T.Color(1, .93, .78).multiplyScalar(5), toneMapped: false, side: T.DoubleSide });
    const l = k => road.left[k] + 1.6, r = k => -road.right[k] - 1.6;
    mesh(upright(road, l, 0, up, inT), mats.tunnel, { cast: true }); mesh(upright(road, r, 0, up, inT), mats.tunnel, { cast: true }); mesh(strip(road, r, l, up, inT), mats.tunnel, { cast: true });
    for (const o of [-2.6, 2.6]) mesh(strip(road, o - .25, o + .25, up - .1, k => inT(k) && k % 6 < 4), mats.lamps, { receive: false });
  }

  // ---------- trees ----------
  if (d.trees.length) {
    const T0 = points(d.trees).slice(0, phone ? 900 : 2600), palm = PALMS.has(d.name), firs = FIRS[d.name] || 0, kinds = [[], [], []], trunk = [];
    for (const [x, y] of T0) { const k = palm ? 2 : rnd() < firs ? 1 : 0, h = [6.5 + rnd() * 5, 9 + rnd() * 8, 6 + rnd() * 3][k], w = [1, .34, 1][k] * h * (.42 + rnd() * .12), y0 = land(x, y) - .3; kinds[k].push(place([x, y0, -y], rnd() * 6.3, w, h, w)); trunk.push(place([x, y0, -y], 0, 1, h * [.4, .2, .92][k], 1)); }
    const blob = (() => { const a = new T.IcosahedronGeometry(1, 2), q = a.getAttribute("position"), col = []; for (let i = 0; i < q.count; i++) { const v = 1 + Math.sin(q.getX(i) * 7.1 + q.getY(i) * 5.3) * Math.cos(q.getZ(i) * 6.7) * .16; const y = q.getY(i); q.setXYZ(i, q.getX(i) * v * .62, .62 + y * v * .4, q.getZ(i) * v * .62); const s = .55 + .45 * (y * .5 + .5); col.push(s, s, s); } a.setAttribute("color", new T.Float32BufferAttribute(col, 3)); a.computeVertexNormals(); return a; })();
    const fir = (() => { const pos = [], idx = [], col = []; for (let l = 0; l < 4; l++) { const y = .12 + l * .2, r = 1 - l * .22, v = pos.length / 3; pos.push(0, y + .36, 0); col.push(1, 1, 1); for (let a = 0; a < 9; a++) { const q = a / 9 * 6.2832; pos.push(Math.cos(q) * r, y - (a % 2) * .03, Math.sin(q) * r); col.push(.5, .5, .5); idx.push(v, v + 1 + (a + 1) % 9, v + 1 + a); } } return buffer(pos, null, idx, col); })();
    const frond = (() => { const pos = [], idx = [], col = []; for (let a = 0; a < 13; a++) { const q = a / 13 * 6.2832 + (a % 2) * .2, c = Math.cos(q), w = Math.sin(q), v = pos.length / 3; [[0, .93], [.3, 1.03], [.6, .98], [.85, .82]].forEach(([r, y], i) => { const e = [.03, .1, .085, .01][i]; pos.push(c * r - w * e, y, w * r + c * e, c * r + w * e, y, w * r - c * e); col.push(...Array(6).fill(.7 + r * .3)); if (i) { const b = v + i * 2; idx.push(b - 2, b, b - 1, b - 1, b, b + 1); } }); } return buffer(pos, null, idx, col); })();
    mats.leaves = new T.MeshStandardMaterial({ color: desert ? 0x5f7a3c : 0x4f7a36, vertexColors: true, roughness: 1, side: T.DoubleSide }); mats.needles = new T.MeshStandardMaterial({ color: 0x32543a, vertexColors: true, roughness: 1, side: T.DoubleSide }); mats.bark = new T.MeshStandardMaterial({ color: 0x5f5142, roughness: 1 });
    many(blob, mats.leaves, kinds[0], { cast: true }); many(fir, mats.needles, kinds[1], { cast: true }); many(frond, mats.leaves, kinds[2], { cast: true }); many(new T.CylinderGeometry(.14, .22, 1, 6).translate(0, .5, 0), mats.bark, trunk);
  }

  // ---------- the start gantry, braking boards and floodlights ----------
  {
    const w0 = Math.abs(road.bl[0]) + .4, w1 = Math.abs(road.br[0]) + .4, steel = mats.steel = new T.MeshStandardMaterial({ color: 0x24262b, metalness: .6, roughness: .5 }), a = new T.Group(), add = (x, y, z, px_, py, pz) => { const m = new T.Mesh(new T.BoxGeometry(x, y, z), steel); m.position.set(px_, py, pz); m.castShadow = true; a.add(m); };
    const pits = pitSideAt(0), wl = Math.min(w0, road.left[0] + (pits > 0 ? 1.6 : 9)), wr = Math.min(w1, road.right[0] + (pits < 0 ? 1.6 : 9));   // (never a leg in the pit lane)
    add(1, 1.2, wl + wr, 0, 7, (wr - wl) / 2); add(.5, 7.6, .5, 0, 3.8, -wl); add(.5, 7.6, .5, 0, 3.8, wr); for (let k = -2; k <= 2; k++) add(.5, 1.6, .7, -.6, 6.4, k * 1.4);
    a.position.set(...road.at(1, 0)); a.rotation.y = yawOf(road.T[0]); g.add(a);
  }
  for (let i = 0; i < n; i++) {
    if (!(Math.abs(K[i]) > 1 / 180 && Math.abs(K[road.k(i - 1)]) <= 1 / 180)) continue;
    let run = 0; while (run < 150 && Math.abs(K[road.k(i - run - 1)]) < 1 / 550) run++; if (run < 90) continue;
    const { side, off, edge } = sides[K[i] > 0 ? 1 : 0];
    for (const [m, label] of [[75, "150"], [50, "100"], [25, "50"]]) { const k = road.k(i - m), o = Math.min(off[k] > 0 ? off[k] - .6 : 99, edge[k] + 3.4); if (o > 98) continue; const b = new T.Mesh(new T.PlaneGeometry(.9, 1.35), new T.MeshStandardMaterial({ map: tx.board(label), roughness: .6, side: T.DoubleSide })); b.position.set(...road.at(k, side * o, 1.1)); b.rotation.y = yawOf(road.T[k]) - Math.PI / 2; b.castShadow = true; g.add(b); }
  }
  const lampMat = new T.MeshBasicMaterial({ color: new T.Color(1, .97, .9).multiplyScalar(14), toneMapped: false });
  lampMat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= mix(.07, 1., smoothstep(25., 130., 1. / gl_FragCoord.w));"); };   // (one right by the camera would white the picture out)
  const flood = new T.Group(), pole = many(new T.CylinderGeometry(.2, .34, 22, 8).translate(0, 11, 0), mats.post, towers.map(q => place(q))), lamp = many(new T.BoxGeometry(3.2, 1.5, .4).translate(0, 22.6, 0), lampMat, towers.map(q => place(q)));
  if (pole) flood.add(pole, lamp); flood.visible = false; g.add(flood);
  for (const m of Object.values(mats)) if (m.isMeshStandardMaterial && m.metalness < .5) m.envMapIntensity = .5;

  // ---------- where a car stands: the road under it (height, slope, camber); m remembers where on the lap it was ----------
  function under(x, y, hx, hy, pitting, m) {
    const look = (R, last, a = 0, b = R.n) => { let best = -1, bd = Infinity; const test = i => { const q = R.k(i), e = (R.S[q][0] - x) ** 2 + (R.S[q][1] - y) ** 2; if (e < bd && R.T[q][0] * hx + R.T[q][1] * hy > .3) { bd = e; best = q; } }; if (last != null) for (let i = last - 40; i <= last + 40; i++) test(i); if (bd > 300) for (let i = a; i < b; i += 2) test(i); return [best, bd]; };
    let R = road, [i, e] = look(road, m.i); m.i = i < 0 ? null : i;
    if (pitting) { const [j, f] = look(lane, m.j, from, to); m.j = j < 0 ? null : j; if (j >= from && j < to && f < e + 9) { R = lane; i = j; } }
    if (i < 0) return { y: m.y ?? land(x, y), pitch: 0, roll: 0 };
    const t = (x - R.S[i][0]) * R.T[i][0] + (y - R.S[i][1]) * R.T[i][1], o = (x - R.S[i][0]) * R.N[i][0] + (y - R.S[i][1]) * R.N[i][1], b = R.k(i + (t > 0 ? 1 : -1)), z = R.z[i] + (R.z[b] - R.z[i]) * Math.min(1, Math.abs(t) / 2), tilt = R.tilt ? R.tilt[i] : 0;
    m.y = z + tilt * o; return { y: m.y, pitch: Math.atan2(R.z[R.k(i + 2)] - R.z[R.k(i - 2)], 8), roll: -Math.atan(tilt), lane: R === lane ? i : -1 };
  }
  // a point of a car's recorded drive through the pits -> the lane's middle there (its swerve into its own garage left out)
  function onLane(x, y) {
    let b = 0, bd = Infinity; for (let i = 0; i < lane.n; i++) { const e = (lane.S[i][0] - x) ** 2 + (lane.S[i][1] - y) ** 2; if (e < bd) { bd = e; b = i; } }
    const [hx, hy] = lane.T[b], t = clamp((x - lane.S[b][0]) * hx + (y - lane.S[b][1]) * hy, -1.5, 1.5); return { x: lane.S[b][0] + hx * t, y: lane.S[b][1] + hy * t, hx, hy };
  }
  // a car standing at its garage: from the lane's middle out into its box
  const boxed = (i, k) => { const o = -s * (F - 3.3) * k; return [lane.N[i][0] * o, lane.N[i][1] * o]; };
  return { group: g, flood, desert, street, mats, seen, under, onLane, boxed, stops, drive: raw => evenDrive(lane.S, raw), dusk(f) { for (const [m, on, off] of night) m.emissiveIntensity = lerp(off, on, f); }, dispose() { g.traverse(o => { o.geometry?.dispose(); }); for (const m of Object.values(mats)) m.dispose(); for (const t of own) t.dispose(); } };
}
