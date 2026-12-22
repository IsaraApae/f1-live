// Downloads what models/build-tracks.py builds the circuits from:  node models/fetch-tracks.mjs RAW_DIR [circuit key ...]
// (what RAW_DIR already has is kept, so a stopped run can go on). Per circuit: F1's outline (MultiViewer), a few laps and a pit stop with
// heights (OpenF1: 30 requests a minute, closed during sessions) and everything mapped around it (OpenStreetMap, by Overpass).
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { georef } from "../js/geomap.js";
const [DIR, ...only] = process.argv.slice(2); if (!DIR) { console.error("node models/fetch-tracks.mjs RAW_DIR [circuit key ...]"); process.exit(1); }
mkdirSync(DIR, { recursive: true });
const pits = JSON.parse(readFileSync(new URL("../pitlanes.json", import.meta.url))), keys = Object.keys(pits).filter(k => !only.length || only.includes(k));
const sleep = ms => new Promise(r => setTimeout(r, ms)), save = (f, d) => writeFileSync(join(DIR, f), JSON.stringify(d)), has = f => existsSync(join(DIR, f)), load = f => JSON.parse(readFileSync(join(DIR, f)));
const iso = t => new Date(t).toISOString();

async function of1(path) {
  for (let i = 0; i < 5; i++) {
    await sleep(2150);
    const r = await fetch("https://api.openf1.org/v1/" + path, { signal: AbortSignal.timeout(40000) }).catch(() => null);
    if (r?.ok) return r.json();
    if (r?.status === 404) return [];
    if (r?.status === 401) throw new Error("OpenF1 is closed (a session is on)");
    await sleep(6000 * (i + 1));
  }
  throw new Error("OpenF1 didn't answer " + path);
}
async function overpass(q) {
  for (let i = 0; i < 6; i++) {
    const r = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", headers: { "User-Agent": "track-builder", "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(q), signal: AbortSignal.timeout(180000) }).catch(e => ({ status: e.message }));
    if (r.ok) return (await r.json()).elements;
    console.log("  Overpass:", r.status); await sleep(15000 * (i + 1));
  }
  throw new Error("Overpass didn't answer");
}
const race = async (session, n) => {   // its driver's four fastest laps: [x, y, z] all the way round
  const laps = (await of1(`laps?session_key=${session}&driver_number=${n}`)).filter(l => l.lap_duration && !l.is_pit_out_lap && l.date_start).sort((a, b) => a.lap_duration - b.lap_duration).slice(0, 4), runs = [];
  for (const l of laps) { const t = Date.parse(l.date_start); runs.push((await of1(`location?session_key=${session}&driver_number=${n}&date>=${iso(t - 500)}&date<=${iso(t + l.lap_duration * 1000 + 500)}`)).map(q => [q.x, q.y, q.z])); }
  return runs;
};
async function heights(k) {
  if (has(k + "-z.json")) return;
  const s = pits[k].session_key, p = (await of1(`pit?session_key=${s}`)).find(p => p.lane_duration > 12 && p.lane_duration < 45), n = p.driver_number, at = Date.parse(p.date);
  const pit = (await of1(`location?session_key=${s}&driver_number=${n}&date>=${iso(at - (p.lane_duration + 15) * 1000)}&date<=${iso(at + 15000)}`)).map(q => [q.x, q.y, q.z]), good = r => r.filter(l => l.length > 100).length > 1;
  let runs = await race(s, n);
  if (!good(runs)) for (const o of (await of1(`sessions?circuit_key=${k}&session_name=Race`)).reverse()) if (good(runs = await race(o.session_key, 16))) break;   // (Monaco's latest race has no positions)
  save(k + "-z.json", { pit, runs });
}
async function outline(k) {
  if (has(k + "-line.json")) return;
  for (const y of [pits[k].year, 2026, 2025, 2024]) { const r = await fetch(`https://api.multiviewer.app/api/v1/circuits/${k}/${y}`).catch(() => null); if (r?.ok) return save(k + "-line.json", await r.json()); }
  const run = load(k + "-z.json").runs.find(r => r.length > 200).filter((q, i, a) => !i || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > 20);   // none there: a lap's own path
  save(k + "-line.json", { x: run.map(q => q[0]), y: run.map(q => q[1]), rotation: 0, corners: [], marshalSectors: [] });
}
async function map(k) {
  if (!has(k + "-osm.json")) {
    const c = load(k + "-line.json"), g = await georef(c.x, c.y); if (!g) throw new Error("can't place it on the map");
    const ll = c.x.map((x, i) => g.toLngLat(x, c.y[i])), lat = ll.map(p => p[1]), lon = ll.map(p => p[0]), m = .0027, ml = m / Math.cos(lat[0] * Math.PI / 180);
    const b = `(${(Math.min(...lat) - m).toFixed(5)},${(Math.min(...lon) - ml).toFixed(5)},${(Math.max(...lat) + m).toFixed(5)},${(Math.max(...lon) + ml).toFixed(5)})`;
    save(k + "-geo.json", { rms: g.rms, ll });
    save(k + "-osm.json", await overpass(`[out:json][timeout:120];(way["highway"]${b};way["leisure"]${b};nwr["building"]${b};way["man_made"]${b};way["barrier"]${b};nwr["natural"]${b};nwr["landuse"]${b};way["surface"]["highway"!~"."]${b};nwr["area:highway"]${b};way["amenity"="parking"]${b};way["aeroway"]${b};relation["leisure"]${b};way["tourism"]${b};);out tags geom;`));
    await sleep(4000);
  }
  if (!has(k + "-rel.json")) {   // the relations again, with their members (but not the whole Caspian Sea)
    const ids = load(k + "-osm.json").filter(e => e.type === "relation" && !/Caspian|Xəzər/.test(e.tags.name || "")).map(e => e.id);
    save(k + "-rel.json", ids.length ? await overpass(`[out:json][timeout:120];relation(id:${ids.join()});out geom;`) : []);
    await sleep(2500);
  }
}
for (const k of keys) try { await heights(k); await outline(k); await map(k); console.log(k, pits[k].circuit, "ok"); } catch (e) { console.log(k, pits[k].circuit, "FAILED:", e.message); process.exitCode = 1; }
