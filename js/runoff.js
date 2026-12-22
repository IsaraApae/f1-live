// The painted run-off of the circuits where it's more than one colour, traced from aerial photos (lettering left out: no brands).
// A band: [side (1 left, -1 right), paint, along, inner, outer, along, inner, outer ...], in metres: along the lap from the line, and out from the road's edge.
const C = {   // plain paints
  red: "#bf2a26", yellow: "#e3b423", orange: "#cf6232", pale: "#ece3ae", green: "#1c7352", tar: "#55565a",
  maroon: "#6b2630", flame: "#e0562f", royal: "#363d8c", navy: "#20254d", coral: "#d9504f", slate: "#3d465c", cream: "#dcd8a6" };
export const BANDS = {
  "Spa-Francorchamps": [
    // Eau Rouge and Raidillon
    [1, "red", 1072, 0, 0, 1090, .5, 6, 1105, .5, 9, 1130, .5, 12, 1150, 1, 12, 1165, 1, 10, 1180, .8, 4, 1187, 0, .8], [1, "yellow", 1078, 3, 3.5, 1090, 6, 10, 1105, 9, 16, 1130, 12, 17, 1150, 12, 18, 1165, 10, 17, 1180, 4, 16, 1190, .8, 12, 1200, .8, 7, 1215, .5, 3, 1250, .5, 1.5, 1258, 0, 0],
    [1, "tar", 1085, 2, 2.4, 1110, 2.5, 4.5, 1135, 3.5, 6.5, 1155, 2, 5, 1172, 1, 1.4], [1, "green", 1245, 8, 9, 1260, 6, 16, 1290, 2, 18, 1400, 2, 18, 1440, 2, 16, 1444, 2, 14],
    [-1, "yellow", 1255, 0, .5, 1265, .5, 3, 1290, 1, 8, 1310, 2, 10, 1350, 3, 11, 1390, 3, 10.5, 1420, 1.5, 9.5, 1440, 1, 7, 1470, .5, 3, 1505, 0, 0], [-1, "red", 1252, 0, 4, 1265, 3, 7, 1290, 8, 11.5, 1310, 10, 13.5, 1350, 11, 16, 1390, 10.5, 16, 1420, 9.5, 16, 1440, 7, 13, 1470, 3, 6.5, 1505, 0, 1],
    // the Bus Stop
    [1, "orange", 6628, 0, 3, 6690, 0, 3.5, 6710, 0, 4, 6725, 0, 4, 6745, 0, 3, 6760, 0, .8], [1, "yellow", 6628, 3, 7, 6690, 3.5, 7.5, 6705, 4, 11, 6725, 4, 17, 6740, 3, 13, 6755, 2, 8, 6762, 0, 2], [1, "red", 6694, 3.5, 3.6, 6710, 4, 8, 6725, 4, 11, 6738, 3.5, 7, 6747, 3, 3],
    [1, "pale", 6628, 7, 8.2, 6690, 7.5, 8.7, 6705, 11, 12.4, 6725, 17, 18.6, 6740, 13, 14.5, 6755, 8, 9.2, 6762, 2, 2.6],
    [-1, "green", 6660, .5, 1, 6700, .5, 9, 6725, .5, 18, 6735, .5, 18], [-1, "green", 6760, 1, 13, 6774, 1, 13],
    [-1, "yellow", 6790, 3, 10, 6800, 4.5, 12, 6850, 3.5, 10, 6900, 1, 4, 6922, 0, 0], [-1, "red", 6790, 10, 14, 6800, 12, 15.5, 6850, 10, 13.5, 6900, 4, 7, 6922, 0, 1],
    [-1, "green", 436, 2, 14, 448, 2, 14],   // La Source, on the way out
    // tarmac and gravel (the ground's own, under the paint)
    [1, "tarmac", 2990, 0, 5, 3010, 0, 13, 3088, 0, 13, 3166, 0, 10], [-1, "tarmac", 3256, 0, 2, 3276, 0, 16, 3306, 0, 8], [-1, "tarmac", 3700, 0, 2, 3768, 0, 5, 3820, 0, 14, 3980, 0, 14, 4060, 0, 15, 4168, 0, 12, 4350, 0, 18, 4420, 0, 10], [1, "tarmac", 5296, 0, 14, 5310, 0, 13, 5667, 0, 13, 5740, 0, 3], [-1, "tarmac", 5740, 0, 3, 5785, 0, 9, 6260, 0, 9, 6432, 0, 6],
    [1, "gravel", 402, 1, 11, 430, 1, 17, 500, 1, 17, 540, 1, 12, 586, 1, 1.5], [-1, "gravel", 2342, 1, 3, 2378, 1, 9, 2412, 1, 10, 2460, 1, 18, 2491, 1, 15, 2523, 1, 11, 2585, 1, 12, 2617, 1.5, 11, 2648, 1, 6, 2684, .6, 1], [1, "gravel", 2606, 1, 2, 2648, 1, 9, 2673, 1, 21, 2711, 1, 21, 2745, 1, 11, 2767, 1, 5, 2792, 1, 1.5],
    [1, "gravel", 3025, 14, 15, 3045, 13, 28, 3085, 12, 26, 3100, 9, 22, 3166, 9, 19], [-1, "gravel", 3306, 3, 10, 3345, 1, 7, 3400, 1, 3], [-1, "gravel", 3768, 2, 3, 3795, 9, 22, 3820, 13, 24, 3885, 12, 24, 3980, 14, 24, 4058, 14, 23, 4168, 11, 22, 4262, 13, 22, 4350, 18, 20],
    [1, "gravel", 4421, 2, 2.4, 4455, 2, 12, 4485, 2, 23, 4581, 2, 22], [-1, "gravel", 4570, 1, 6, 4607, 2, 15, 4640, 2, 18, 4680, 4, 19, 4740, 5, 16, 4766, 4, 8], [1, "gravel", 4905, 1, 5, 4930, 3, 24, 5006, 2, 21, 5120, 2, 19, 5200, 2, 17, 5302, 2, 17], [1, "gravel", 5302, 13, 17, 5480, 13, 16, 5610, 11, 15, 5667, 5, 14, 5728, 2, 10, 5740, 1, 5],
    [-1, "gravel", 5785, 8, 20, 5880, 6, 18, 5994, 7, 18, 6108, 5, 18, 6199, 7, 18, 6260, 8, 20, 6427, 5, 18, 6432, 5, 17] ],
  Lusail: [
    // the left, from the line round: blue braid, maroon, orange, royal blue, navy, coral, maroon again
    [1, "braid", 0, 0, 5, 528, 0, 5], [1, "maroon", 528, 0, 5, 640, 0, 5.5, 690, 0, 8, 711, 0, 2, 730, 0, 12, 750, 0, 19, 780, 0, 19, 800, 0, 10, 815, 0, 6.5, 832, 0, 4, 840, 0, .5], [1, "cream", 711, 2, 6, 730, 12, 17, 745, 18, 22, 765, 19, 23],
    [1, "rugGreen", 765, 19, 24, 780, 19, 24, 800, 10, 24, 815, 6.5, 22, 830, 5, 19, 860, 5, 13, 878, 5, 8], [1, "dashGreen", 864, 5, 12, 880, 4.5, 13, 935, 4.5, 13, 950, 4, 9, 962, 4, 4], [1, "gems", 736, 58, 66, 770, 44, 52, 800, 33, 41, 845, 20, 28, 929, 17, 25],
    [1, "flame", 818, 6, 6.5, 832, 4, 5.5, 840, 0, 5, 960, 0, 4, 990, 0, 3, 1100, 0, 3, 1160, 0, 5, 1180, 0, 6, 1300, 0, 6, 1360, 0, 3.5, 1505, 0, 4.5],
    [1, "royal", 1505, 0, 5, 1700, 0, 6, 1750, 0, 5, 1790, 0, 4, 1870, 0, 6, 1940, 0, 4, 2110, 0, 3.5, 2140, 0, 3, 2300, 0, 4.5, 2450, 0, 4.5, 2600, 0, 7, 2700, 0, 4.5, 2740, 0, 4],
    [1, "dashRed", 1690, 6, 6, 1710, 6, 18, 1722, 5.5, 23, 1765, 4.5, 23], [1, "rugRed", 1765, 4.5, 23, 1790, 4, 23, 1870, 6, 23, 1885, 5.6, 23], [1, "dashRed", 1885, 5.6, 23, 1940, 4, 23, 1965, 4, 20, 2000, 3.8, 3.8],
    [1, "navy", 2740, 0, 4, 2840, 0, 4, 2880, 0, 6, 2940, 0, 4, 3000, 0, 4, 3060, 0, 6, 3100, 0, 3, 3500, 0, 3, 3530, 0, 6, 3660, 0, 6, 3700, 0, 8, 3780, 0, 9, 3820, 0, 5, 3870, 0, 4, 3930, 0, 8, 3980, 0, 4, 4000, 0, 2.5, 4120, 0, 2.5],
    [1, "dashBlue", 2851, 5, 5, 2865, 5.5, 16, 2875, 6, 20, 2927, 4.5, 18], [1, "rugBlue", 2927, 4.5, 18, 3010, 4.2, 17], [1, "dashBlue", 3010, 4.2, 17, 3050, 5.6, 17, 3060, 6, 12, 3072, 5, 5],
    [1, "dashBlue", 3743, 8.5, 8.5, 3760, 9, 20, 3780, 9, 23, 3820, 5, 23, 3890, 5, 23], [1, "rugBlueGreen", 3890, 5, 23, 3930, 8, 23, 3980, 4, 23, 4000, 2.5, 23, 4119, 2.5, 23, 4121, 5, 23, 4142, 4, 23, 4180, 2.5, 22], [1, "dashBlue", 4180, 2.5, 22, 4320, 2.5, 20, 4342, 2.5, 15, 4350, 4.5, 12, 4383, 4, 4],
    [1, "coral", 4120, 0, 5, 4143, 0, 4], [1, "navy", 4143, 0, 2.5, 4342, 0, 2.5], [1, "coral", 4342, 0, 4.5, 4380, 0, 4.5, 4440, 0, 3, 4480, 0, 1.6, 4510, 0, 3, 4600, 0, 5, 4660, 0, 6, 4843, 0, 6],
    [1, "maroon", 4843, 0, 6, 4880, 0, 8, 4900, 0, 10, 4920, 0, 12, 4960, 0, 8, 4990, 0, 6, 5060, 0, 5, 5135, 0, 5], [1, "rugGreen", 4903, 10, 12, 4914, 11, 22, 4960, 8, 22, 4975, 7, 16, 5003, 6, 10], [1, "dashGreen", 5003, 6, 10, 5080, 5, 10, 5104, 5, 5], [1, "braid", 5135, 0, 5, 5386, 0, 5],
    // the right
    [-1, "maroon", 552, 0, 2.5, 682, 0, 2.5], [-1, "flame", 682, 0, 2.5, 810, 0, 2.2, 965, 0, 2, 985, 0, 4, 1010, 0, 10, 1033, 0, 10, 1045, 0, 6.5, 1180, 0, 6, 1230, 0, 5, 1270, 0, 3, 1350, 0, 3, 1365, 0, 5, 1395, 0, .5], [-1, "slate", 1265, 3, 24, 1330, 3, 24, 1358, 4, 6], [-1, "maroon", 1420, 0, 1.4, 1505, 0, 1.4],
    [-1, "royal", 1505, 0, 2, 1760, 0, 2, 1785, 0, 3, 1930, 0, 2.5, 2060, 0, 5.5, 2140, 0, 5], [-1, "navy", 2160, 0, 1, 2185, 0, 18, 2207, 0, 1], [-1, "rugRed", 2196, 12, 20, 2210, 6, 18, 2235, 4.5, 16, 2255, 4, 15], [-1, "dashRed", 2255, 4, 15, 2290, 4, 13, 2300, 4, 4], [-1, "royal", 2215, 0, 3, 2740, 0, 3],
    [-1, "navy", 2740, 0, 3, 3000, 0, 4, 3100, 0, 4, 3150, 0, 5, 3300, 0, 5, 3310, 0, 1.5, 3500, 0, 2.5, 3985, 0, 3], [-1, "dashGreen", 3100, 4.2, 4.2, 3115, 5, 18, 3135, 5, 23, 3165, 5, 23], [-1, "rugGreen", 3165, 5, 23, 3262, 5, 23], [-1, "dashGreen", 3262, 5, 23, 3301, 5, 6],
    [-1, "coral", 3985, 0, 4, 4010, 0, 3, 4100, 0, 2.5, 4200, 0, 3.5, 4300, 0, 3, 4390, 0, 4.5, 4440, 0, 6, 4470, 0, 7, 4495, 0, 5, 4502, 0, 2.5, 4678, 0, 2.5, 4680, 0, 11, 4760, 0, 10, 4843, 0, 8], [-1, "dashBlue", 4463, 7, 7, 4475, 6.5, 16, 4495, 5, 19, 4505, 2.5, 20], [-1, "rugBlue", 4505, 2.5, 20, 4600, 2.5, 22], [-1, "dashBlue", 4600, 2.5, 22, 4650, 2.5, 20, 4672, 2.5, 13, 4679, 2.5, 8],
    [-1, "maroon", 4843, 0, 8, 4900, 0, 6, 4950, 0, 4, 5000, 0, 3, 5060, 0, 2.5, 5140, 0, 2.5] ] };

// the patterns, each a picture of W x H metres that repeats: woven rugs in steps like stitches, their loose ends (dashes on cream), and the braid by the start
const RUG = { rugBlue: ["#4c9bd6", "#141d4c", "#c98672"], rugBlueGreen: ["#4c9bd6", "#141d4c", "#478a3a"], rugGreen: ["#378c38", "#1d3778", "#151e42"], rugRed: ["#cf3b45", "#6aa3c2", "#3b2a58"] };
const DASH = { dashBlue: ["#5fa6cd", "#1a2656", "#dc8a5e", "#1a2656"], dashGreen: ["#438c3c", "#1b2a42", "#de9d78", "#438c3c"], dashRed: ["#6fb6c0", "#d6573f", "#26363a", "#6fb6c0"] };
function pattern(name) {   // -> [width m, height m, painter(context, pixels a metre)]
  if (RUG[name]) { const [a, b, rim] = RUG[name], s = .75, nx = 32, ny = 24; return [nx * s, ny * s, (c, k) => {
    for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) {
      const dx = Math.abs(x + .5 - nx / 2), m = dx / 16 + Math.abs(y + .5 - ny / 2) / 11, zig = Math.abs((x % 4) - 1.5) < 1 ? 1 : 0;
      c.fillStyle = y < 1 + zig || y >= ny - 1 - zig ? rim : m < .2 ? a : m < .5 ? b : m < .8 ? a : m < 1.25 ? b : a; c.fillRect(x * s * k, y * s * k, s * k + 1, s * k + 1);
    } }]; }
  if (DASH[name]) return [48, 18, (c, k) => {
    c.fillStyle = C.cream; c.fillRect(0, 0, 48 * k, 18 * k); let seed = 7; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647, P = DASH[name];
    for (let y = .9; y < 18; y += 1.6) for (let x = r() * 6; x < 46; ) { const l = r() < .45 ? 1.8 : 3 + r() * 9, h = .7; if (x + l > 48) break; if (r() < .8) { c.fillStyle = P[l < 2 ? 1 : r() * 4 | 0]; c.beginPath(); [[0, 0], [.9, -h], [l - .9, -h], [l, 0], [l - .9, h], [.9, h]].forEach(([u, v], i) => c[i ? "lineTo" : "moveTo"]((x + u) * k, (y + v) * k)); c.fill(); } x += l + .6 + r() * 2; }
  }];
  if (name === "gems") return [42, 8, (c, k) => { c.fillStyle = C.tar; c.fillRect(0, 0, 42 * k, 8 * k); ["#79a9d6", "#2b3560", "#a94640"].forEach((col, i) => [[1, col], [.45, i === 1 ? "#56679c" : "#33406e"], [.2, col]].forEach(([f, q]) => { c.fillStyle = q; c.beginPath(); [[-1, 0], [0, -1], [1, 0], [0, 1]].forEach(([u, v], j) => c[j ? "lineTo" : "moveTo"]((7 + i * 14 + u * 6.8 * f) * k, (4 + v * 3.9 * f) * k)); c.fill(); })); }];
  if (name === "braid") return [6, 5, (c, k) => { c.fillStyle = "#4a6cae"; c.fillRect(0, 0, 6 * k, 5 * k); c.fillStyle = "#b98fa0"; c.fillRect(0, 0, 6 * k, .35 * k); c.fillRect(0, 4.65 * k, 6 * k, .35 * k); for (const [x, y, w, h, q] of [[3, 2.5, 2.7, 1.8, "#9cc3e6"], [3, 2.5, 1.7, 1.1, "#2b3a78"], [3, 2.5, .7, .45, "#dfe6ee"], [0, 2.5, .9, .7, "#2b3a78"], [6, 2.5, .9, .7, "#2b3a78"]]) { c.fillStyle = q; c.beginPath(); [[-w, 0], [0, -h], [w, 0], [0, h]].forEach(([u, v], j) => c[j ? "lineTo" : "moveTo"]((x + u) * k, (y + v) * k)); c.fill(); } }];
  return null;
}

// the tarmac and gravel of the lists above, as outlines (x, y in metres) to fill in on the ground's own picture
export const grounds = (name, road, kind) => (BANDS[name] || []).filter(b => b[1] === kind).map(([side, , ...P]) => {
  const near = [], far = []; for (let j = 0; j < P.length - 3; j += 3) for (let d = P[j]; d <= P[j + 3]; d += 2) { const f = (d - P[j]) / (P[j + 3] - P[j]), k = road.k(d >> 1), e = (side > 0 ? road.left : road.right)[k]; near.push(road.at(k, side * (e + P[j + 1] + (P[j + 4] - P[j + 1]) * f))); far.push(road.at(k, side * (e + P[j + 2] + (P[j + 5] - P[j + 2]) * f))); }
  return [...near, ...far.reverse()].map(([x, , z]) => [x, -z]);
});
// the barriers stand no nearer than the paint reaches (half a metre a sample back to where they were)
export function makeRoom(name, road) {
  for (const [side, , ...P] of BANDS[name] || []) {
    const off = side > 0 ? road.bl : road.br, edge = side > 0 ? road.left : road.right;
    for (let j = 0; j < P.length - 3; j += 3) for (let i = Math.floor(P[j] / 2) - (j ? 0 : 40), z = Math.ceil(P[j + 3] / 2) + (j < P.length - 6 ? 0 : 40); i <= z; i++) {
      const f = Math.max(0, Math.min(1, (i * 2 - P[j]) / (P[j + 3] - P[j]))), out = Math.max(0, P[j] / 2 - i, i - P[j + 3] / 2), k = road.k(i), need = edge[k] + P[j + 2] + (P[j + 5] - P[j + 2]) * f + 1 - out / 2;
      if (Math.abs(off[k]) < need) off[k] = (off[k] < 0 ? -1 : 1) * need;
    }
  }
}
// road: js/trackworld.js's ribbon (a sample every 2 m); off: how far its barriers are, on the left and right. -> [paint, geometry's lists] for each paint
export function runoff(name, road, picture, T, phone) {
  const paints = new Map(), n = road.n, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let up = .004, prev = 0;
  for (const [side, paint, ...P] of BANDS[name]) {
    if (paint === "tarmac" || paint === "gravel") continue;
    if (!paints.has(paint)) paints.set(paint, { pos: [], uv: [], idx: [] }); const G = paints.get(paint), edge = side > 0 ? road.left : road.right, off = side > 0 ? road.bl : road.br, [W, H] = pattern(paint) || [4, 4]; up += .0003;
    const a0 = P[0], a1 = P[P.length - 3]; let j = 0, last = -1, run = a0;   // run: how far along the band itself (longer than the road, outside a bend)
    for (let d = a0; ; d = Math.min(a1, d + 2)) {
      while (j < P.length - 6 && P[j + 3] < d) j += 3; const f = clamp((d - P[j]) / (P[j + 3] - P[j]), 0, 1), k = road.k(Math.floor(d / 2)), q = road.k(k + 1), t = d / 2 - Math.floor(d / 2), e = edge[k] + (edge[q] - edge[k]) * t, bend = side * road.K[k] > 0 ? .8 / (side * road.K[k]) : 1e3, room = Math.min(Math.abs(off[k]) - .4, bend);
      const v = G.pos.length / 3, low = P[j + 1] + (P[j + 4] - P[j + 1]) * f; if (last >= 0) run += Math.min(2, d - prev) * Math.max(.2, 1 - side * road.K[k] * (e + low + H / 2)); prev = d;
      for (const w of [low, P[j + 2] + (P[j + 5] - P[j + 2]) * f]) { const o = side * Math.max(e, Math.min(e + w, room)), A = road.at(k, o, up), B = road.at(q, o, up); G.pos.push(...A.map((x, i) => x + (B[i] - x) * t)); G.uv.push(run / W, (Math.abs(o) - e - low) / H); }
      if (last >= 0) side > 0 ? G.idx.push(last, last + 2, last + 1, last + 1, last + 2, v + 1) : G.idx.push(last, last + 1, last + 2, last + 1, v + 1, last + 2);
      last = v; if (d >= a1) break;
    }
  }
  const over = p => ["red", "tar"].indexOf(p) + 2;   // (what's painted on top of what)
  return [...paints].map(([paint, G]) => {
    const pat = pattern(paint), o = { roughness: .82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };
    if (pat) { const k = Math.min(phone ? 24 : 40, Math.floor((phone ? 1024 : 2048) / pat[0])); o.map = picture(Math.round(pat[0] * k), Math.round(pat[1] * k), c => pat[2](c, k)); o.color = new T.Color(.72, .72, .72); } else o.color = new T.Color(C[paint]);
    return [new T.MeshStandardMaterial(o), G, over(paint)];
  });
}
