// Home: what's on now or next (with a countdown and the forecast), the weekend's sessions, your driver and team,
// the last race's podium, the championship's top five and the latest headlines.
import { esc, store, ICONS, fmtWhen, fmtTime, fmtDay, countdownHtml, photo, logoPair, skeleton, tzName, ago, fixText, podiumOrder, f1img } from "../util.js";
import { jolpica, forecast, forecastFor } from "../api.js";
import { currentSeason, season, drivers, liveSession, nextSession } from "../season.js";
import { loadNews } from "../news.js";

const wx = f => f ? `<span class="wx">${f.rain != null ? `<span class="rain">${ICONS.rain}${Math.round(f.rain)}% rain</span>` : ""}${f.temp != null ? `<span>${ICONS.temp}${Math.round(f.temp)}°C</span>` : ""}${f.wind != null ? `<span>${ICONS.wind}${Math.round(f.wind)} km/h</span>` : ""}${f.sky && f.sky.label ? `<span>${esc(f.sky.label)}</span>` : ""}</span>` : "";

export default {
  title: "F1 Live",
  tab: "home",
  async mount(el, params, app) {
    app.setTools(`<a class="iconbtn" href="#/news" aria-label="News">${ICONS.news}</a><a class="iconbtn" href="#/settings" aria-label="Settings">${ICONS.settings}</a>`);
    el.innerHTML = `<div class="grid2 home">
      <div class="stack"><div id="hLive"></div><div id="hHero">${skeleton(5)}</div><div id="hFav"></div><div id="hWeekend"></div><div id="hPodium"></div></div>
      <div class="stack"><div id="hStand"></div><div id="hNews"></div></div></div>`;
    const $ = id => el.querySelector("#" + id);
    let s, timer = 0, next = null, below = false;
    // the standings, last result and headlines don't need the season: start reading them now, alongside it
    // (Jolpica's "current" is the new year from 1 January: empty standings, and no last race (404), until its first race is
    // run. Until then, last season's final ones.)
    const thisYear = new Date().getFullYear(), early = new Date().getMonth() < 4;
    const table = (y, opts) => Promise.all(["driverStandings", "constructorStandings", "last/results"].map(x => jolpica(`${y}/${x}.json`, opts)));
    const standings = (early ? jolpica("current/driverStandings.json").then(d => d.MRData.StandingsTable.StandingsLists.length > 0) : Promise.resolve(true))
      .then(begun => begun ? table("current") : table(thisYear - 1, { ttl: 86400000 }));
    const news = loadNews();
    standings.catch(() => {});   // (if the season fails, nobody waits for these)
    // the driver list waits behind the season in OpenF1's queue, and only the cards under the hero use it: the hero
    // (what's next, the countdown) is drawn as soon as the season is in, the rest when the drivers are
    const seasonNow = currentSeason(), roster = drivers().catch(() => []);
    try { s = await seasonNow; }
    catch (e) { $("hHero").innerHTML = `<div class="card"><p class="note-line">Couldn't load the season. Check your connection and try again.</p></div>`; return; }
    if (!el.isConnected) return;

    // ---------- on track now, and up next ----------
    function drawNow() {
      const t = Date.now(), live = liveSession(s.rounds, t);
      $("hLive").innerHTML = live ? `<a class="card live-card" href="#/live">
          <span class="badge red live">${t < live.start ? "Starting soon" : t > live.end ? "Just finished" : "Live now"}</span>
          <div><b>${esc(live.round.name)} · ${esc(live.name)}</b><small>${t < live.start ? `Starts at ${fmtTime(live.start)}` : `Started ${fmtTime(live.start)}`} · timing, track map, race control and team radio</small></div>
          <span class="btn primary">${ICONS.live}Watch live</span></a>` : "";
      const n = nextSession(s.rounds, t);
      if (!n) { $("hHero").innerHTML = `<section class="hero"><div class="kicker">Season over</div><h2>See you next season</h2><p class="sub">Every session of the season can be watched again.</p><div class="acts"><a class="btn primary" href="#/replay">${ICONS.replay}Replays</a></div></section>`; next = null; return; }
      if (next && next.start === n.start) return;
      next = n;
      const r = n.round;
      $("hHero").innerHTML = `<section class="hero home-hero">
        ${r.circuitImage ? `<img class="trackimg" src="${esc(f1img(r.circuitImage, 520))}" alt="" fetchpriority="high" onerror="this.remove()">` : ""}
        <div>
          <div class="kicker">Up next${r.test ? "" : ` · Round ${r.round}`}${r.sprint ? ` · <span class="badge amber">Sprint weekend</span>` : ""}</div>
          <h2>${esc(r.name)}</h2>
          <div class="sub">${esc(n.name)} · ${fmtWhen(n.start)}</div>
          <div class="where">${r.flag ? `<img class="flag" src="${esc(r.flag)}" alt="">` : ""}<span class="dim">${esc(r.circuit)}${r.locality ? ` · ${esc(r.locality)}` : ""}</span></div>
          <div class="hero-wx" id="hWx"></div>
          <div class="acts"><a class="btn primary" href="#/calendar/${s.year}/${r.round}">${r.test ? "Testing" : "Weekend"} schedule ${ICONS.chevron}</a><a class="btn" href="#/live">${ICONS.live}Live timing</a></div>
        </div>
        <div><div class="count" id="hCount">${countdownHtml(n.start - t)}</div><p class="tz">Times in ${esc(tzName())}</p></div>
      </section>`;
      if (isFinite(r.lat)) forecast(r.lat, r.lon).then(f => { const x = forecastFor(f, n.start, n.end); if (el.isConnected && x && $("hWx")) $("hWx").innerHTML = wx(x); }).catch(() => {});
      if (below) drawWeekend(r);
    }
    function drawWeekend(r) {   // the next weekend's sessions, in local time
      const t = Date.now();
      $("hWeekend").innerHTML = `<section class="card"><h2 class="card-h"><span>${esc(r.name.replace(/ Grand Prix$/, " GP"))}${r.test ? "" : " weekend"}</span><a class="more" href="#/calendar/${s.year}/${r.round}">Details ${ICONS.chevron}</a></h2>
        <div class="sched">${r.sessions.map(x => { const done = x.end < t, now = x.start - 15 * 60000 <= t && t <= x.end + 30 * 60000;
          return `<a class="row ${done ? "done" : ""} ${now ? "now" : ""}" href="${now ? "#/live" : done && x.key ? `#/replay/${x.key}` : `#/calendar/${s.year}/${r.round}`}">
            <span class="k">${esc(x.short)}</span><span class="main"><b>${esc(x.name)}</b><small>${fmtDay(x.start)}</small></span>
            <span class="end">${now ? `<span class="badge red live">Live</span>` : done ? `<small>Replay</small>` : fmtTime(x.start)}</span></a>`; }).join("")}</div></section>`;
    }
    drawNow();
    // the card under the hero holds its place from the start, so the cards below it aren't pushed down when the standings come
    const favs = [store.get("f1.favDriver", null), store.get("f1.favTeam", null)].filter(Boolean).length;
    const pickFav = `<a class="card pick-fav" href="#/settings"><span class="ico-star">${ICONS.star}</span><div><b>Pick your driver and team</b><small>Their position, points and last result, right here.</small></div>${ICONS.chevron}</a>`;
    $("hFav").innerHTML = favs ? `<div class="favs">${`<div class="card fav-wait"></div>`.repeat(favs)}</div>` : pickFav;
    timer = setInterval(() => {
      if (next && $("hCount")) { const html = countdownHtml(next.start - Date.now()); if ($("hCount")._html !== html) { $("hCount").innerHTML = html; $("hCount")._html = html; } }
      if (next && Date.now() >= next.start - 15 * 60000) { next = null; drawNow(); }   // it's starting: show it as live
    }, 1000);
    const slow = setInterval(drawNow, 60000);

    // ---------- the weekend's sessions; your driver and team (picked in Settings), the podium, the standings ----------
    // (the weekend card comes with the drivers, as the cards above it usually do, so it isn't pushed down by them)
    roster.then(() => { below = true; if (el.isConnected && next) drawWeekend(next.round); });
    const cards = Promise.all([standings, roster]).then(async ([[ds, cs, last], list]) => {
      if (!el.isConnected) return;
      const byCode = Object.fromEntries(list.map(d => [d.tla, d]));
      const dl = ds.MRData.StandingsTable.StandingsLists[0] || {}, cl = cs.MRData.StandingsTable.StandingsLists[0] || {};
      const dStand = dl.DriverStandings || [], cStand = cl.ConstructorStandings || [];
      const race = last.MRData.RaceTable.Races[0];
      const year = +dl.season || thisYear;   // the photos and logos are that year's
      const raced = race && (+race.season === s.year ? s : await season(+race.season).catch(() => null));   // the last race's own season, for its replay
      if (!el.isConnected) return;
      const me = d => byCode[d.Driver.code] || { FirstName: d.Driver.givenName, LastName: d.Driver.familyName, TeamName: "", colour: "#777777" };
      // a team's F1 name and colour: through its drivers
      const teamInfo = cid => { const d = dStand.find(x => (x.Constructors.slice(-1)[0] || {}).constructorId === cid && byCode[x.Driver.code]); return d ? byCode[d.Driver.code] : null; };

      const favD = store.get("f1.favDriver", null), favT = store.get("f1.favTeam", null);
      const fd = favD && dStand.find(x => x.Driver.code === favD), ft = favT && cStand.find(x => { const i = teamInfo(x.Constructor.constructorId); return i && i.team === favT; });
      const lastOf = code => race && race.Results.find(x => x.Driver.code === code);
      const favHtml = [];
      if (fd) { const d = me(fd), lr = lastOf(favD);
        favHtml.push(`<a class="card fav" href="#/driver/${esc(fd.Driver.driverId)}" style="--tc:${esc(d.colour)}"><img class="face" src="${esc(photo(d, 128, year))}" alt="">
          <div><small>Your driver</small><b>${esc(fixText(fd.Driver.givenName))} ${esc(fixText(fd.Driver.familyName))}</b><small>${esc(d.TeamName || (fd.Constructors[0] || {}).name || "")}${lr ? ` · last race P${esc(lr.positionText)}` : ""}</small></div>
          <div class="big"><b>P${esc(fd.position)}</b><small>${esc(fd.points)} pts</small></div></a>`); }
      if (ft) { const i = teamInfo(ft.Constructor.constructorId) || {};
        favHtml.push(`<a class="card fav" href="#/team/${esc(ft.Constructor.constructorId)}" style="--tc:${esc(i.colour || "#777")}"><span>${logoPair(i.team || ft.Constructor.name, "tl", year)}</span>
          <div><small>Your team</small><b>${esc(i.team || ft.Constructor.name)}</b><small>${ft.wins !== "0" ? `${esc(ft.wins)} wins` : "Constructors' championship"}</small></div>
          <div class="big"><b>P${esc(ft.position)}</b><small>${esc(ft.points)} pts</small></div></a>`); }
      $("hFav").innerHTML = favHtml.length ? `<div class="favs">${favHtml.join("")}</div>`
        : pickFav;

      if (race) {
        const r = raced && raced.rounds.find(x => x.round === +race.round), key = r && (r.sessions.find(x => x.kind === "race") || {}).key;
        $("hPodium").innerHTML = `<section class="card"><h2 class="card-h"><span>Last race · ${esc(fixText(race.raceName).replace(/ Grand Prix$/, " GP"))}</span>${key ? `<a class="more" href="#/replay/${key}">Replay ${ICONS.chevron}</a>` : ""}</h2>
          <div class="podium">${podiumOrder(race.Results.slice(0, 3)).map(x => { const d = me(x);
            return `<a${x.position === "1" ? ` class="p1"` : ""} href="#/driver/${esc(x.Driver.driverId)}" style="--tc:${esc(d.colour)}"><span class="p">P${esc(x.position)}</span><img class="face" src="${esc(photo(d, 112, year))}" alt="" loading="lazy">
              <b>${esc(fixText(x.Driver.familyName))}</b><small>${x.position === "1" ? esc((x.Time || {}).time || "Winner") : esc((x.Time || {}).time || x.status)}</small></a>`; }).join("")}</div></section>`;
      }
      $("hStand").innerHTML = `<section class="card mini-stand"><h2 class="card-h"><span>Drivers' championship <small>${year < thisYear ? `${year}, final` : `after round ${esc(dl.round || "")}`}</small></span><a class="more" href="#/standings">All ${ICONS.chevron}</a></h2>
        <div class="rows">${dStand.slice(0, 5).map(x => { const d = me(x);
          return `<a class="row" href="#/driver/${esc(x.Driver.driverId)}" style="--tc:${esc(d.colour)}"><span class="p">${esc(x.position)}</span><img class="face" src="${esc(photo(d, 64, year))}" alt="" loading="lazy">
            <span class="main"><b>${esc(fixText(x.Driver.givenName))} ${esc(fixText(x.Driver.familyName))}</b><small>${esc(d.TeamName || (x.Constructors.slice(-1)[0] || {}).name || "")}</small></span><span class="end">${esc(x.points)}<small>pts</small></span></a>`; }).join("")}</div></section>
        <section class="card mini-stand"><h2 class="card-h"><span>Teams</span><a class="more" href="#/standings/teams">All ${ICONS.chevron}</a></h2>
        <div class="rows">${cStand.slice(0, 5).map(x => { const i = teamInfo(x.Constructor.constructorId) || {};
          return `<a class="row" href="#/team/${esc(x.Constructor.constructorId)}" style="--tc:${esc(i.colour || "#777")}"><span class="p">${esc(x.position)}</span><span>${logoPair(i.team || x.Constructor.name, "tl", year)}</span>
            <span class="main"><b>${esc(i.team || x.Constructor.name)}</b></span><span class="end">${esc(x.points)}<small>pts</small></span></a>`; }).join("")}</div></section>`;
    }).catch(() => { if (el.isConnected && favs) $("hFav").innerHTML = ""; if (el.isConnected) $("hStand").innerHTML = `<div class="card"><p class="note-line">Standings are unavailable right now.</p></div>`; });

    // ---------- headlines ----------
    // (after the podium and the standings: they sit under those cards, so shown sooner they'd only be pushed down)
    Promise.all([news, cards]).then(([n]) => {
      if (!el.isConnected) return;
      $("hNews").innerHTML = n && n.items.length ? `<section class="card"><h2 class="card-h"><span>Latest news</span><a class="more" href="#/news">More ${ICONS.chevron}</a></h2>
        <div class="rows">${n.items.slice(0, 6).map(i => `<a class="row hnews-row" href="${esc(i.link)}" target="_blank" rel="noopener"><span class="main"><b>${esc(i.title)}</b><small>${esc(i.source)} · ${ago(i.at)}</small></span>${ICONS.external}</a>`).join("")}</div></section>` : "";
    });

    return () => { clearInterval(timer); clearInterval(slow); };
  }
};
