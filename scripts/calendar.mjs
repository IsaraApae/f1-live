// Saves the season's calendar into calendar.json when the site is published, so a first visit draws the next race from this
// site at once instead of waiting for OpenF1 and Jolpica. js/api.js uses an answer only while it's as fresh as one it would
// keep in the browser itself; anything older, or missing, it asks the source for, as before.
// Run: node scripts/calendar.mjs [out.json]   (Node 22+, no packages). An answer that can't be read now keeps its last copy.
import { readFileSync, writeFileSync } from "node:fs";

const OUT = process.argv[2] || new URL("../calendar.json", import.meta.url);
const now = new Date(), y = now.getUTCFullYear(), m = now.getUTCMonth();
// until May Home can still show last season's results, and in December next season is the one that's on
const years = [y, ...(m < 4 ? [y - 1] : []), ...(m === 11 ? [y + 1] : [])];
const urls = [...years.flatMap(x => [`https://api.openf1.org/v1/meetings?year=${x}`, `https://api.openf1.org/v1/sessions?year=${x}`]),
              ...new Set([y - 1, ...years].map(x => `https://api.jolpi.ca/ergast/f1/${x}.json?limit=100`))];

let old = {}; try { old = JSON.parse(readFileSync(OUT, "utf8")) || {}; } catch (e) {}
const out = {}; let fresh = 0;
for (const url of urls) {
  try {
    const r = await fetch(url, { headers: { "User-Agent": "calendar-reader/1.0" }, signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const v = await r.json();
    if (Array.isArray(v) ? !v.length : !v.MRData) throw new Error("nothing in it");
    out[url] = { t: Date.now(), v }; fresh++;
  } catch (e) { console.log(`${url}: ${e.message}`); if (old[url] && old[url].t) out[url] = old[url]; }
  await new Promise(r => setTimeout(r, 400));   // (OpenF1: 3 requests a second; Jolpica refuses the client name Node sends by itself)
}
writeFileSync(OUT, JSON.stringify(out));
console.log(`calendar: ${fresh} of ${urls.length} answers read, ${Object.keys(out).length} saved`);
