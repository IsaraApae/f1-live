// What each part of the car is painted with: a 2026 team's own livery (js/liveries.js), wrapped round the body; an older
// season's car in its team's colour over black. One painter per renderer (its materials are shared by all the cars it draws).
import { hex, slug } from "./util.js";
import { AXIS, SEAMS, LIVERIES, HELMETS } from "./liveries.js";

const TEAM = [[/mclaren/, "mclaren"], [/mercedes/, "mercedes"], [/ferrari/, "ferrari"], [/racingbulls|alphatauri|visacashapp|^vcarb$|^rb$/, "racingbulls"], [/redbull/, "redbull"], [/astonmartin/, "astonmartin"],
              [/alpine/, "alpine"], [/williams/, "williams"], [/haas/, "haas"], [/audi/, "audi"], [/cadillac/, "cadillac"], [/sauber|alfaromeo/, "sauber"]];
// earlier seasons' own cars and helmets, each a file fetched only for a replay from then: paintsOf(season) before its first car is painted
const FILES = { 2025: () => import("./liveries-2025.js"), 2024: () => import("./liveries-2024.js"), 2023: () => import("./liveries-2023.js") }, EARLIER = {};
export const paintsOf = async season => { if (FILES[season] && !EARLIER[season]) try { EARLIER[season] = await FILES[season](); } catch (e) { console.warn("Liveries unavailable", e); } };
const DARK = "#121317";
const lum = c => { const n = parseInt(c.slice(1), 16); return (.3 * (n >> 16) + .59 * (n >> 8 & 255) + .11 * (n & 255)) / 255; };
// The liveries were drawn for 2026. A later season keeps a team's until its new one is drawn, unless the team comes in another
// colour (its timing colour far from 2026's): then plain in that colour, as for a team we've never drawn.
const OF_2026 = { mclaren: "#f47600", mercedes: "#00d7b6", ferrari: "#ed1131", racingbulls: "#6c98ff", redbull: "#4781d7", astonmartin: "#229971", alpine: "#00a1e8", williams: "#1868db", haas: "#9c9fa2", audi: "#f50537", cadillac: "#909090" };   // (OpenF1's, 2026)
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const drawn = ({ team, season, colour }) => {
  const m = TEAM.find(([p]) => p.test(slug(team))); if (!m) return null;
  if (season < 2026) return EARLIER[season]?.LIVERIES[m[1]] || null;
  const a = rgb(hex(colour)), b = rgb(OF_2026[m[1]] || hex(colour));
  return season === 2026 || Math.hypot(...a.map((v, i) => v - b[i])) < 110 ? LIVERIES[m[1]] : null;
};
export function liveryOf(d) {
  const own = drawn(d); if (own) return own;
  const { colour } = d;
  const base = hex(colour);
  const ink = { c: lum(base) > .55 ? "#111214" : "#ffffff", w: .32, k: .2, r: .2 };
  return { base, nose: ink, fin: ink, halo: DARK, mirrors: base, fwmain: DARK, flap: base, fend: DARK, rend: [base, DARK, .6], rwmain: DARK, rwflap: DARK, rim: "#1c1d20", finish: "gloss",
           paint: [[DARK, 0, [-170, 5, -120, -10, -40, -22, 40, -8, 90, 0, 90, -45, -170, -45]], [DARK, 0, [90, -10, 200, -8, 300, -6, 300, -45, 90, -45]]] };
}
// how the paint takes the light: most gloss; Red Bull's matte; McLaren's satin; Audi's bare titanium
const FINISH = {
  gloss: { roughness: .3, metalness: .05, clearcoat: .85, clearcoatRoughness: .1 }, satin: { roughness: .46, metalness: .05, clearcoat: .35, clearcoatRoughness: .35 },
  matte: { roughness: .62, metalness: .05, clearcoat: .12, clearcoatRoughness: .5 }, metal: { roughness: .36, metalness: .72, clearcoat: .5, clearcoatRoughness: .2 }
};
const LEFT = -2.6, LONG = 5.7, LOW = -45, ROUND = 140;   // the paint's sheet: metres along the car, degrees round it (each side a half)

function sheet(livery, W) {   // the livery drawn flat: the car's left side in the top half, its right in the bottom
  const H = W / 2, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const x = cv.getContext("2d"), X = cm => (cm / 100 - LEFT) / LONG * W;
  for (const right of [0, 1]) {
    const Y = a => right * H / 2 + (1 - (a - LOW) / ROUND) * H / 2;
    x.save(); x.beginPath(); x.rect(0, right * H / 2, W, H / 2); x.clip();
    x.fillStyle = livery.base; x.fillRect(0, right * H / 2, W, H / 2);
    for (const [c, line, p] of [...(right && livery.right || livery.paint), ...SEAMS]) {
      x.beginPath(); for (let i = 0; i < p.length; i += 2) x.lineTo(X(p[i]), Y(p[i + 1]));
      let ink = c; if (Array.isArray(c)) { ink = x.createLinearGradient(X(c[2] * 100), 0, X(c[3] * 100), 0); ink.addColorStop(0, c[0]); ink.addColorStop(1, c[1]); }
      if (line) { x.strokeStyle = ink; x.lineWidth = Math.max(1, line / 1000 / LONG * W); x.lineJoin = x.lineCap = "round"; x.stroke(); } else { x.closePath(); x.fillStyle = ink; x.fill(); }
    }
    x.restore();
  }
  return cv;
}
// a driver's helmet drawn flat: degrees round from the front (0 to 180: both sides alike) across, degrees up (-60 to 90) down
function helmetSheet(h) {
  const cv = document.createElement("canvas"); cv.width = 1024; cv.height = 768;
  const x = cv.getContext("2d"), X = a => a / 180 * 1024, Y = e => (90 - e) / 150 * 768;
  x.fillStyle = h.base; x.fillRect(0, 0, 1024, 768); x.lineJoin = x.lineCap = "round";
  for (const [c, line, p] of h.paint) {
    x.beginPath(); for (let i = 0; i < p.length; i += 2) x.lineTo(X(p[i]), Y(p[i + 1]));
    if (line) { x.strokeStyle = c; x.lineWidth = line * 768 / 150; x.stroke(); } else { x.closePath(); x.fillStyle = c; x.fill(); }
  }
  return cv;
}
// race numbers, drawn as strokes so each team's own style can be followed: how heavy (w), leaning (k), rounded (r) and wide (x)
// they are, their colour, an outline (o), hollow, or in a ring. Each digit on a grid 1 wide and 2 high
const DIGITS = {
  0: [[[0, 0], [1, 0], [1, 2], [0, 2], [0, 0]]], 1: [[[.1, .42], [.55, 0], [.55, 2]]], 2: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 2], [1, 2]]], 3: [[[0, 0], [1, 0], [1, 2], [0, 2]], [[.3, 1], [1, 1]]],
  4: [[[.1, 0], [0, 1.25], [1, 1.25]], [[.8, .55], [.8, 2]]], 5: [[[1, 0], [0, 0], [0, .95], [1, .95], [1, 2], [0, 2]]], 6: [[[1, 0], [0, 0], [0, 2], [1, 2], [1, .95], [0, .95]]],
  7: [[[0, 0], [1, 0], [.4, 2]]], 8: [[[0, 0], [1, 0], [1, 2], [0, 2], [0, 0]], [[0, 1], [1, 1]]], 9: [[[1, 1.05], [0, 1.05], [0, 0], [1, 0], [1, 2], [0, 2]]]
};
function drawNumber(x, num, st, box) {   // box: [x, y, width, height, how much wider a pixel there is on the car than it is high]
  const [bx, by, bw, bh, px] = box, weight = st.w || .3, wide = st.x || 1, chars = [...String(num)], gap = weight + .16 / wide;
  const across = chars.reduce((s, c) => s + (c === "1" ? .62 : 1) + gap, -gap) * wide + weight, high = 2 + weight, o = st.o ? .16 : 0, pad = st.ring ? .62 : .92;
  const k = Math.min(bw * px * pad / (across + 2 * o + (st.k || 0) * high), bh * pad / (high + 2 * o));
  x.save(); x.translate(bx + bw / 2, by + bh / 2); x.scale(k / px, k);
  if (st.ring) { x.strokeStyle = st.ring; x.lineWidth = .16; x.beginPath(); x.arc(0, 0, high * .82, 0, 7); x.stroke(); }
  x.transform(1, 0, -(st.k || 0), 1, 0, 0); x.translate(-across / 2 + weight / 2, -1);
  const stroke = (c, w) => {
    x.strokeStyle = c; x.lineWidth = w; x.lineJoin = st.r > .25 ? "round" : "miter"; x.lineCap = st.r > .35 ? "round" : "butt";
    let at = 0;
    for (const c of chars) {
      for (const line of DIGITS[c] || []) {
        const P = line.map(([a, b]) => [(at + a - (c === "1" ? .1 : 0)) * wide, b]), shut = P[0][0] === P.at(-1)[0] && P[0][1] === P.at(-1)[1];
        x.beginPath();
        if (shut) { const a = [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2]; x.moveTo(...a); for (let i = 1; i < P.length; i++) x.arcTo(...P[i], ...(P[i + 1] || P[1]), st.r || 0); x.closePath(); }
        else { x.moveTo(...P[0]); for (let i = 1; i < P.length - 1; i++) x.arcTo(...P[i], ...P[i + 1], c === "1" ? 0 : st.r || 0); x.lineTo(...P.at(-1)); }
        x.stroke();
      }
      at += (c === "1" ? .62 : 1) + gap;
    }
  };
  if (st.hollow) { stroke(st.hollow, weight + .26); x.globalCompositeOperation = "destination-out"; stroke("#000", weight); } else { if (st.o) stroke(st.o, weight + 2 * o); stroke(st.c, weight); }
  x.restore();
}
const f = n => n.toFixed(3);
const AXIS_GLSL = [...AXIS.keys()].slice(1).reverse().reduce((s, i) => { const [x0, y0] = AXIS[i - 1], [x1, y1] = AXIS[i]; return `(p.x < ${f(x1)} ? mix(${f(y0)}, ${f(y1)}, clamp((p.x - (${f(x0)})) / ${f(x1 - x0)}, 0., 1.)) : ${s})`; }, f(AXIS.at(-1)[1]));

export function painter(T, { size = 2048 } = {}) {
  const kept = {}, once = (k, make) => kept[k] ||= make();
  const paint = (colour, finish, extra) => { const m = new T.MeshPhysicalMaterial({ color: new T.Color(colour), vertexColors: true, ...FINISH[finish] || FINISH.gloss }); if (extra) extra(m); return m; };
  const where = (m, key, uniforms, code) => {   // code: GLSL that changes diffuseColor by p, the place on the car in metres
    m.customProgramCacheKey = () => key;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 onCar;").replace("#include <begin_vertex>", "#include <begin_vertex>\nonCar = position;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 onCar;\n${Object.entries(uniforms).map(([n, u]) => `uniform ${u.value.isTexture ? "sampler2D" : "vec3"} ${n};`).join("\n")}`)
        .replace("#include <color_fragment>", `{ vec3 p = onCar; ${code} }\n#include <color_fragment>`);
    };
  };
  const body = (key, l) => once("body" + key, () => paint("#ffffff", l.finish, m => {
    const t = new T.CanvasTexture(sheet(l, size)); t.colorSpace = T.SRGBColorSpace; t.flipY = false; t.anisotropy = 8;
    where(m, "livery", { livery: { value: t } }, `
      float axis = ${AXIS_GLSL};
      vec2 q = vec2((p.x - (${f(LEFT)})) / ${f(LONG)}, (degrees(atan(p.y - axis, max(abs(p.z), 1e-4))) - (${f(LOW)})) / ${f(ROUND)});
      vec2 dx = dFdx(q) * vec2(1., -.5), dy = dFdy(q) * vec2(1., -.5);
      diffuseColor.rgb = textureGrad(livery, vec2(q.x, (p.z < 0. ? 0. : .5) + clamp((1. - q.y) * .5, .002, .498)), dx, dy).rgb;`);
  }));
  const ring = c => once("ring" + c, () => {   // the compound's markings on the sidewall: two long arcs breaking into dashes
    const cv = document.createElement("canvas"); cv.width = 1024; cv.height = 32; const x = cv.getContext("2d"); x.fillStyle = "#fff";
    for (const at of [40, 552]) {
      x.fillRect(at, 9, 300, 13);
      for (let i = 0; i < 9; i++) { x.fillRect(at + 306 + i * 13, 5 + (i % 2) * 11, 11, 10); x.fillRect(at - 14 - i * 3, 9, 2, 13); }
      x.fillRect(at + 60, 25, 170, 3);
    }
    const t = new T.CanvasTexture(cv); t.wrapS = T.RepeatWrapping; t.anisotropy = 4;
    return new T.MeshStandardMaterial({ color: new T.Color(c || "#d8d9dc"), alphaMap: t, transparent: true, depthWrite: false, side: T.DoubleSide, roughness: .6, polygonOffset: true, polygonOffsetFactor: -2 });
  });
  const number = (num, l) => once("n" + num + JSON.stringify([l.nose, l.fin]), () => {   // the sheet's top half: on the nose; its bottom half: on the fin (for the teams that have one there)
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 448; const x = cv.getContext("2d");
    drawNumber(x, num, l.nose, [0, 0, 256, 224, (.23 / 256) / (.20 / 224)]);
    if (l.fin) drawNumber(x, num, l.fin, [0, 224, 256, 224, (.20 / 256) / (.115 / 224)]);
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.flipY = false; t.anisotropy = 8;
    return new T.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: .4, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  });
  // how far round from the front (0 to 180) and up a point on the helmet is, from the shell's middle (models/build-car.py: HC)
  const ON_SHELL = "vec3 h = p - vec3(-.008, .752, 0.); float up = degrees(atan(h.y, length(h.xz)));";
  const helmet = (key, h) => once("helmet" + key, () => {
    const m = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: .22, clearcoat: 1, clearcoatRoughness: .05, vertexColors: true }), t = new T.CanvasTexture(helmetSheet(h));
    t.colorSpace = T.SRGBColorSpace; t.flipY = false; t.anisotropy = 8;
    where(m, "helmet", { shell: { value: t } }, `${ON_SHELL}
      vec2 q = vec2(degrees(atan(abs(h.z), h.x)) / 180., (90. - up) / 150.); diffuseColor.rgb = textureGrad(shell, q, dFdx(q), dFdy(q)).rgb;`);
    return m;
  });
  const visor = h => once("visor" + h.visor + h.strip, () => {
    const m = new T.MeshPhysicalMaterial({ color: new T.Color(h.visor).multiplyScalar(.45), roughness: .05, metalness: .85, clearcoat: 1, side: T.DoubleSide });
    where(m, "visor", { strip: { value: new T.Color(h.strip).multiplyScalar(1 / .85) } }, `${ON_SHELL} if (up > 19.) diffuseColor.rgb = strip;`);
    m.customProgramCacheKey = () => "visor"; return m;
  });
  // the ring round a wheel: plain, or in a team's colours (rainbow, dashes, a coloured edge)
  const HOOPS = {
    rainbow: "float t = fract(turn + .1) * 6.; diffuseColor.rgb = pow(clamp(abs(mod(t + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.) * .95 + .02, vec3(1.6));",
    dash: "diffuseColor.rgb = abs(fract(turn * 2.) - .5) < .27 ? (fract(turn * 26.) < .5 ? inkA : inkB) : vec3(.012);",
    edge: "if (far > .215) diffuseColor.rgb = inkA;"
  };
  const hoop = l => once("hoop" + (l.hoop || l.rim), () => {
    const [kind, a, b] = (l.hoop || "").split(":"), own = HOOPS[kind];
    const m = new T.MeshPhysicalMaterial({ color: new T.Color(own ? "#17181b" : l.hoop || l.rim), roughness: .36, metalness: own || l.hoop ? .1 : .8, clearcoat: .5, vertexColors: true });
    if (own) where(m, "hoop" + kind, { inkA: { value: new T.Color(a || "#fff") }, inkB: { value: new T.Color(b || "#fff") } }, `vec2 w = vec2(abs(p.x) - 1.7, p.y - .355); float far = length(w), turn = atan(w.y, w.x) / 6.2831853; ${own}`);
    return m;
  });
  const mates = {};
  // the material for part k of car d, or null for a part every car has alike
  return (k, d) => {
    const l = liveryOf(d), key = `${d.season}${slug(d.team)}${drawn(d) ? "" : d.colour}`, plain = (c, fin = l.finish) => once(`${k}${c}${fin}`, () => paint(c, fin));
    switch (k) {
      case "team": case "nose": return body(key, l);
      case "halo": case "mirrors": case "fwmain": case "flap": case "fend": case "rwmain": case "rwflap": return plain(l[k], l[k] === l.base ? l.finish : "gloss");
      case "rend": return once("rend" + key, () => paint(l.rend[0], l.finish === "metal" ? "gloss" : l.finish, m => where(m, "rend" + l.rend[2], { under: { value: new T.Color(l.rend[1]) } }, `if (p.y < ${f(l.rend[2])}) diffuseColor.rgb = under;`)));
      case "helmet": case "visor": {
        const own = (d.season >= 2026 ? HELMETS : EARLIER[d.season]?.HELMETS || {})[d.tla], h = own || { base: l.base, visor: "#2a3a5a", strip: "#101216", paint: [] };
        return k === "visor" ? visor(h) : helmet(own ? d.season + d.tla : key, h);
      }
      case "hoop": return hoop(l);
      case "rim": return once("rim" + l.rim, () => new T.MeshStandardMaterial({ color: new T.Color(l.rim), roughness: .38, metalness: .8, vertexColors: true }));
      case "ring": return ring(d.tyre);
      case "number": return number(d.num, l);
      case "cam": {   // the camera on the roll hoop: black on one of a team's cars, yellow on the other, as on the real ones
        const m = (mates[slug(d.team)] ||= new Set()).add(+d.num); return plain([...m].sort((a, b) => a - b).indexOf(+d.num) > 0 ? "#d9ec1f" : "#141518", "gloss");
      }
    }
    return null;
  };
}
