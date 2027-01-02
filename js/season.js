// The season: every Grand Prix weekend and its sessions, merged from Jolpica (rounds, circuit locations)
// and OpenF1 (session keys for replays, flags, circuit keys for the track map). Plus the current drivers.
import { of1, jolpica } from "./api.js";
import { fixText, hex, SHORT, f1img } from "./util.js";

const KIND = { "Practice 1": "fp1", "Practice 2": "fp2", "Practice 3": "fp3", "Sprint Qualifying": "sq", "Sprint Shootout": "sq", "Sprint": "sprint", "Qualifying": "q", "Race": "race" };
const LENGTH = { fp1: 60, fp2: 60, fp3: 60, sq: 45, sprint: 60, q: 60, race: 120 };   // minutes, when only the start is known
const JOLPICA_SESSIONS = [["FirstPractice", "Practice 1"], ["SecondPractice", "Practice 2"], ["ThirdPractice", "Practice 3"],
                          ["SprintQualifying", "Sprint Qualifying"], ["SprintShootout", "Sprint Qualifying"], ["Sprint", "Sprint"], ["Qualifying", "Qualifying"]];

const seasons = {};
// { year, rounds: [{ round, name, circuit, circuitId, locality, country, lat, lon, flag, circuitKey, meetingKey, circuitImage, start, end, sprint,
//                    sessions: [{ kind, name, short, start, end, key }] }] }
export function season(year = new Date().getFullYear()) {
  return seasons[year] = seasons[year] || load(year).catch(e => { delete seasons[year]; throw e; });
}
async function load(year) {
  const ttl = year < new Date().getFullYear() ? 7 * 86400000 : 3 * 3600000;
  const calendar = jolpica(`${year}.json`, { ttl, calendar: true }).catch(() => null);
  if (year > new Date().getFullYear() && new Date().getMonth() < 8) {   // next year's calendar isn't out before September: nothing for OpenF1 to add to
    const c = await calendar; if (!c || !c.MRData.RaceTable.Races.length) return { year, rounds: [] };
  }
  // last season's calendar, for the places below: asked for now, alongside this one, not once it's in
  const lastYear = year >= new Date().getFullYear() ? jolpica(`${year - 1}.json`, { ttl: 7 * 86400000, calendar: true }).then(j => j.MRData.RaceTable.Races).catch(() => []) : null;
  const [jo, meetings, sessions] = await Promise.all([
    calendar,
    of1(`meetings?year=${year}`, { ttl, calendar: true }).catch(() => []),
    of1(`sessions?year=${year}`, { ttl, calendar: true }).catch(() => [])
  ]);
  const races = (jo && jo.MRData.RaceTable.Races) || [];
  const on = meetings.filter(m => !m.is_cancelled).sort((a, b) => Date.parse(a.date_start) - Date.parse(b.date_start));
  const meets = on.filter(m => !TEST.test(m.meeting_name)), tests = on.filter(m => TEST.test(m.meeting_name));
  const ofMeeting = m => sessions.filter(s => s.meeting_key === m.meeting_key && !s.is_cancelled);
  const rounds = races.map(r => {
    const raceAt = Date.parse(`${r.date}T${r.time || "12:00:00Z"}`);
    // the OpenF1 weekend whose last day is race day (a day either side for time zones)
    const m = meets.find(x => Math.abs(Date.parse(x.date_end) - raceAt) < 2 * 86400000) || {};
    const own = sessions.filter(s => s.meeting_key === m.meeting_key && !s.is_cancelled && KIND[s.session_name]);
    let list = own.map(s => ({ kind: KIND[s.session_name], name: s.session_name === "Sprint Shootout" ? "Sprint Qualifying" : s.session_name,
                               start: Date.parse(s.date_start), end: Date.parse(s.date_end), key: s.session_key }));
    if (!list.length) {   // OpenF1 doesn't have this weekend yet: Jolpica's start times
      list = JOLPICA_SESSIONS.filter(([k]) => r[k]).map(([k, name]) => ({ kind: KIND[name], name, start: Date.parse(`${r[k].date}T${r[k].time || "12:00:00Z"}`) }));
      list.push({ kind: "race", name: "Race", start: raceAt });
      for (const s of list) s.end = s.start + LENGTH[s.kind] * 60000;
    }
    list.sort((a, b) => a.start - b.start);
    for (const s of list) s.short = SHORT[s.name] || s.name;
    const loc = r.Circuit.Location || {};
    return {
      round: +r.round, name: fixText(r.raceName), circuit: fixText(r.Circuit.circuitName), circuitId: r.Circuit.circuitId,
      locality: fixText(loc.locality), country: fixText(loc.country), lat: +loc.lat, lon: +loc.long,
      flag: f1img(m.country_flag, 144), circuitKey: m.circuit_key || null, meetingKey: m.meeting_key || null, circuitImage: m.circuit_image || "",
      start: list[0].start, end: list[list.length - 1].end, sprint: list.some(s => s.kind === "sprint"), sessions: list
    };
  });
  // OpenF1 can have a season months before Jolpica (2027: on 1 January, with Jolpica still empty): then its weekends, numbered in order
  // (a circuit's full name and where it is, for the forecast, from last season's calendar; finished seasons don't need it)
  let before = [];
  if (lastYear && ((!rounds.length && meets.length) || tests.length)) before = await lastYear;
  const same = (a, b) => { const k = s => (s || "").normalize("NFD").replace(/[^a-z]/gi, "").toLowerCase(); return k(a) && (k(a).startsWith(k(b)) || k(b).startsWith(k(a))); };
  const placeOf = m => {
    const r = rounds.find(x => x.circuitKey === m.circuit_key); if (r) return r;
    const [circuit, lat, lon] = PLACES[m.circuit_key] || []; if (circuit) return { circuit, lat, lon };
    const c = (before.find(x => same(x.Circuit.Location.locality, m.location)) || before.filter(x => same(x.raceName, m.meeting_name))[0] || {}).Circuit;
    return c ? { circuit: fixText(c.circuitName), circuitId: c.circuitId, locality: fixText(c.Location.locality), lat: +c.Location.lat, lon: +c.Location.long } : {};
  };
  const weekend = (m, list, more) => {
    const at = placeOf(m);
    return { circuit: at.circuit || m.circuit_short_name, circuitId: at.circuitId || "", locality: at.locality || m.location, country: at.country || m.country_name, lat: at.lat, lon: at.lon,
      flag: f1img(m.country_flag, 144), circuitKey: m.circuit_key || null, meetingKey: m.meeting_key, circuitImage: m.circuit_image || "",
      start: list[0].start, end: list[list.length - 1].end, sprint: list.some(s => s.kind === "sprint"), sessions: list, ...more };
  };
  const timed = (m, kind) => ofMeeting(m).filter(s => kind || KIND[s.session_name]).map(s => ({ kind: kind || KIND[s.session_name], name: s.session_name, short: SHORT[s.session_name] || s.session_name,
    start: Date.parse(s.date_start), end: Date.parse(s.date_end), key: s.session_key })).sort((a, b) => a.start - b.start);
  if (!rounds.length) meets.forEach((m, i) => { const list = timed(m); if (list.length) rounds.push(weekend(m, list, { round: i + 1, name: m.meeting_name })); });
  // pre-season testing, before round 1: not a round (test), with a number of its own for its address
  const testing = tests.map((m, i) => [m, timed(m, "test"), i]).filter(([, list]) => list.length)
    .map(([m, list, i], _, all) => weekend(m, list, { round: 101 + i, test: true, name: all.length > 1 ? `Pre-season testing ${i + 1}` : "Pre-season testing" }));
  return { year, rounds: [...testing, ...rounds].sort((a, b) => a.start - b.start) };
}
const TEST = /testing/i;
// circuits that weren't in 2026's calendar: name, latitude, longitude
const PLACES = { 63: ["Bahrain International Circuit", 26.0325, 50.5106], 149: ["Jeddah Corniche Circuit", 21.6319, 39.1044], 147: ["Autódromo Internacional do Algarve", 37.227, -8.6267], 59: ["Istanbul Park", 40.9517, 29.405] };
export const roundText = r => r.test ? "Testing" : `Round ${r.round}`;
export const races = rounds => rounds.filter(r => !r.test);   // the rounds that count

export const allSessions = rounds => rounds.flatMap(r => r.sessions.map(s => ({ ...s, round: r })));
// on track now (from 15 minutes before the start to 30 after the end)
export const liveSession = (rounds, t = Date.now()) => allSessions(rounds).find(s => t >= s.start - 15 * 60000 && t <= s.end + 30 * 60000) || null;
export const nextSession = (rounds, t = Date.now()) => allSessions(rounds).filter(s => s.start > t).sort((a, b) => a.start - b.start)[0] || null;
export const lastRace = (rounds, t = Date.now()) => [...rounds].reverse().find(r => r.sessions.some(s => s.kind === "race" && s.end < t)) || null;

// the season that's on: this year's, or next year's once this one is over and the new calendar is out
export async function currentSeason() {
  const y = new Date().getFullYear();
  const now = season(y);
  if (new Date().getMonth() === 11) season(y + 1).catch(() => {});   // December: next year's is the one needed, so ask for it alongside
  const s = await now;
  if (s.rounds.length && s.rounds.some(r => r.end > Date.now())) return s;
  try { const n = await season(y + 1); if (n.rounds.length) return n; } catch (e) {}
  return s;
}

// When OpenF1 can't be reached (closed during a session, or blocked on this network): the same list from Jolpica's standings,
// with F1's team names, so a picked team stays the same either way
const TEAMS = { alpine: ["Alpine", "#0093cc"], aston_martin: ["Aston Martin", "#229971"], audi: ["Audi", "#f50537"], cadillac: ["Cadillac", "#909090"],
                ferrari: ["Ferrari", "#e8002d"], haas: ["Haas F1 Team", "#b6babd"], mclaren: ["McLaren", "#ff8000"], mercedes: ["Mercedes", "#27f4d2"],
                rb: ["Racing Bulls", "#6692ff"], red_bull: ["Red Bull Racing", "#3671c6"], williams: ["Williams", "#64c4ff"] };
async function standingsRoster(year, why) {
  // this season: the address Home uses, so its saved copy counts when Jolpica can't be reached right now
  const js = await jolpica(`${year === new Date().getFullYear() ? "current" : year}/driverStandings.json`).catch(e => { throw new Error(`OpenF1: ${why || "no drivers"}. Jolpica: ${e.message}`); });
  const list = ((js && js.MRData.StandingsTable.StandingsLists[0]) || {}).DriverStandings || [];
  if (!list.length) throw new Error(`OpenF1: ${why || "no drivers"}. Jolpica: no standings`);
  return list.map(x => {
    const c = x.Constructors.slice(-1)[0] || {}, [team, colour] = TEAMS[c.constructorId] || [fixText(c.name || ""), "#777777"];
    const first = fixText(x.Driver.givenName), last = fixText(x.Driver.familyName);
    return { num: x.Driver.permanentNumber || "", tla: x.Driver.code, first, last, full: `${first} ${last}`, team, colour, headshot: null, year,
             HeadshotUrl: null, FirstName: first, LastName: last, TeamName: team };
  });
}

// a season's drivers as of its latest race or qualifying: number, three-letter name, names, team (that year's name),
// team colour, photo link. Past seasons: their last race, so photos, logos and cars are that year's.
const rosters = {};
export function drivers(year = new Date().getFullYear()) {
  return rosters[year] = rosters[year] || (async () => {
    const past = year < new Date().getFullYear();
    let s, list = [], why = "";
    try {
      s = await season(year);
      const done = allSessions(s.rounds).filter(x => x.key && x.end < Date.now() && (x.kind === "race" || x.kind === "q")).sort((a, b) => b.end - a.end)[0];
      list = done ? await of1(`drivers?session_key=${done.key}`, { ttl: past ? 30 * 86400000 : 6 * 3600000 }) : [];
      if (!list.length && !past) list = await of1(`drivers?session_key=latest`, { ttl: 3600000 });
    } catch (e) { why = e.message; console.warn("Drivers from Jolpica instead:", e); }
    if (!list.length) return standingsRoster(year, why);
    // OpenF1 can blank a stand-in's name and team in a session (Hirakawa, Mexico 2026's race): the weekend's other sessions have them
    if (list.some(d => !d.team_name)) {
      const weekend = await of1(`drivers?meeting_key=${list[0].meeting_key}`, { ttl: past ? 30 * 86400000 : 6 * 3600000 }).catch(() => []);
      list = list.map(d => d.team_name ? d : weekend.find(x => x.driver_number === d.driver_number && x.team_name) || d).filter(d => d.team_name);
    }
    return list.map(d => ({
      num: String(d.driver_number), tla: d.name_acronym, first: d.first_name, last: d.last_name, full: d.full_name,
      team: d.team_name, colour: hex(d.team_colour), headshot: d.headshot_url, year: s.year,
      // the shape photo() expects
      HeadshotUrl: d.headshot_url, FirstName: d.first_name, LastName: d.last_name, TeamName: d.team_name
    }));
  })().catch(e => { delete rosters[year]; throw e; });
}

// the season picked on the Calendar and Standings pages: changing it on one changes the other (for this visit)
let picked = null;
export const pickedYear = () => picked;
export const pickYear = y => { picked = +y || null; };
