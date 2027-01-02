# F1 Live

[![Publish](https://github.com/IsaraApae/f1-live/actions/workflows/pages.yml/badge.svg)](https://github.com/IsaraApae/f1-live/actions/workflows/pages.yml) [![MIT licence](https://img.shields.io/badge/licence-MIT-blue)](LICENSE)

A free Formula 1 companion in the browser: live timing, the track on a real 3D map, race control, weather, the season calendar in your own time zone, standings, full replays with car telemetry, and lap battles. No account, no ads, no tracking.

- **Website:** https://isaraapae.github.io/f1-live/
- **Built with:** plain JavaScript modules, HTML and CSS: no framework, no packages, nothing to build (the publish only minifies). [MapLibre](https://maplibre.org) draws the real map, [three.js](https://threejs.org) the 3D cars and [MediaPipe](https://github.com/google-ai-edge/mediapipe) cuts out 2023's photos, each loaded from a CDN only when a page needs it. Hosted on GitHub Pages, published by GitHub Actions.

In the same style as the [Alert Watch](https://github.com/IsaraApae/alert-watch) LINE cards: each driver as their code and car number (RUS 63), lists on their team's colour stripe, faces cut out. On a phone, in light and dark:

<p>
  <img src="docs/home.jpg" width="395" alt="Home: the next session with its countdown, your driver and team, and the sessions to come, light and dark">
  <img src="docs/replay.jpg" width="395" alt="Session replay: timing tower and playback controls, light and dark">
</p>
<p>
  <img src="docs/calendar.jpg" width="395" alt="Calendar in your own time zone, light and dark">
  <img src="docs/standings.jpg" width="395" alt="Driver standings, light and dark">
</p>
<p>
  <img src="docs/battle.jpg" width="395" alt="Lap battle: two drivers' laps head to head, light and dark">
  <img src="docs/road.jpg" width="395" alt="Track map, Road view: a chase camera behind the car, light and dark">
</p>
<p>
  <img src="docs/live.jpg" width="395" alt="Live: the Replay button at the top, the next session with its countdown and the last one to replay, and TV sync set to a 12-second delay, light and dark">
  <img src="docs/raceflow.jpg" width="395" alt="Race flow: everyone's place lap by lap in a replay, light and dark">
</p>
<p>
  <img src="docs/driver.jpg" width="395" alt="Track map, Driver view: the TV onboard camera, light and dark">
  <img src="docs/heli.jpg" width="395" alt="Track map, Heli view: the TV helicopter, above and behind the car with the circuit ahead, light and dark">
</p>
<p>
  <img src="docs/replays.jpg" width="395" alt="Replays: the latest session, and every weekend's sessions by season, light and dark">
  <img src="docs/passing.jpg" width="395" alt="Heli view of the first lap: cars side by side through a hairpin, light and dark">
</p>
<p>
  <img src="docs/pick.jpg" width="395" alt="The site's own dropdown: picking a driver for a lap battle, each with their team's colour, light and dark">
  <img src="docs/seasons.jpg" width="395" alt="Road view in races from 2023, 2024, 2025 and 2026, each car in that year's paint">
</p>

## What's in it

| Page | What it shows |
|---|---|
| **Home** | The next session with a countdown and the forecast at the circuit, a "live now" card during a session, the weekend's sessions, your driver and team (picked in Settings), the last race's podium (P2, P1, P3, the winner raised in the middle), the championship's top five and the latest headlines. From 1 January until the new season's first race, the podium and the championship are last season's final ones. Cards keep their places while the page loads, so nothing jumps. |
| **Live** | Formula 1's live timing straight from its feed: timing tower (gaps, intervals, sectors, mini sectors, tyres, pit stops), the track map, track status, weather and the chance of rain, race control with pop-up alerts, penalties, team radio, tyre strategy, race positions, pit stops and the live championship. Each driver's current tyre shows as a badge beside their tag. **TV sync** delays everything on the Live tab (timing, map, flags and radio) by 0 to 120 seconds to match your TV broadcast, which is usually 20 to 60 seconds behind the feed: **Set 20s** is a starting point, −1s and +1s fine-tune it, and during a race **Match TV lap** sets it when you tap as the leader crosses the line on your TV. On a phone the panels sit under sub-tabs (Timing, Track, Race control, Radio, More), and the real map is only fetched once Track is opened. The panels come in when the session's first data has, so nothing is pushed down the page as it loads. **Replay** at the top opens every session to watch again, and between sessions a card counts down to the next one and replays the last one in a tap. |
| **Track map** | The circuit on a real map of its surroundings (streets, water, 3D buildings), tilted in 3D or seen from the top, with every car on it; or the classic flat outline. At the chequered flag (the end of a race, or of Q1, Q2 or Q3) the cars still on track carry on to the line and round the lap, and each leaves the map once it's back in the pits or stops. Three camera views ride with the car you follow (else the leader): **Driver** the TV onboard camera just above and behind the driver's helmet, looking over the halo, steering wheel, mirrors and front tyres, with the car's roll in corners, its nose dipping under braking and the steering following the bends; **Road** a chase camera above and behind the car; and **Heli** the TV helicopter: above and behind, with the horizon, the trees and the stands in view. All three are drawn in their own 3D scene with [three.js](https://threejs.org). **The cars**: a detailed 2026 F1 car in each team's 2026 livery, drawn from photos of the real cars, with the race number in the team's own style and each of the 22 drivers' helmets, and no logos or sponsor names (a later season keeps them until its own are drawn, with a team that changes colour plain in the new one; a replay from 2023, 2024 or 2025 has that year's cars and helmets, on the same body). **The circuits**: all 26 of 2023 to 2026, each built from its real shape: the road's edges and hills from F1's own positions, and what's beside it from OpenStreetMap (kerbs in the circuit's colours, painted run-off, traced from aerial photos at Spa and Lusail, gravel, grass or sand, water, woods, barriers, stands, buildings, bridges and tunnels), with blank coloured trackside boards (no brands), the sun where it really is for that moment and place, or floodlights after dark, an overcast sky in the rain, and a TV camera's motion blur and lens. In Heli, a building or roof between the camera and your car opens up so the car stays in sight. **The pit lane** is each circuit's real one, end to end, with its wall and eleven garages; a car coming in slows for it, drives down it at the speed recorded there, stops at its own team's garage and drives out, and in qualifying and practice a car in the pits waits at its garage rather than at the exit. The Driver view shows whose car you're in, their position, the lap, and their tyre and its age; in Road and Heli every car in sight has its tag (yours in its team's colour), and a mini-map of the circuit sits in the corner. These three views can only be picked while there are cars on the map (a live session or a replay); otherwise they're greyed out and the map shows 3D. Cars follow a smooth line through the circuit's points at an evened-out pace (`drivingLine` in `js/livepos.js`), timed by the screen's own clock, and the Road and Heli cameras swing round a corner just after the car. Cars close together run side by side instead of through each other (`sideBySide`). The 3D library, the car and the circuit (about 0.7 MB in all) are fetched quietly once the track map is up, so a view opens at once (not on a data-saving or slow connection: then when one is opened); if the circuit can't be, a simpler one is drawn along F1's outline. The real map needs WebGL 2; without it the classic outline shows. Under the map, **Fastest sectors** has a driver picker: a driver's latest lap splits and personal bests, or **All drivers** for the fastest in each sector. |
| **Calendar** | Pre-season testing (day by day, with replays) and every weekend of the season with session times in your time zone, countdowns, forecasts and winners (with their photos, every season since 2023). Each weekend has its own page with the podium, every session's results, driver photos and replays. A race's and a sprint's results (and the podium) show ▲/▼ for the places each driver gained or lost since the start, against the starting grid (or the qualifying order), as the LINE cards do. When penalties change the grid after qualifying, the qualifying shows a Grid penalties panel (P2 → P7 ▼5) and the drivers where they start, with ▼ for who dropped back and ▲ for who moved up into the gaps, and a switch back to the qualifying order. |
| **Standings** | Drivers' and teams' championships since 2023, with that year's driver photos, team logos and cars. The season picked here and on the Calendar is the same, with a page for each driver (stats, points chart, race-by-race results, teammate head-to-head) and each team (its drivers, car, teammate head-to-head and every race). |
| **Replays** | Any session since 2023, rebuilt lap by lap, on the same timing screen, opened from a weekend's page, Home or Live. The list opens on the newest season with something to watch. **Race flow** charts a race or sprint lap by lap: everyone's place after each lap as a line in their team's colour, their tyre at each point, and the safety car, virtual safety car and red flag periods; it moves with the replay, a driver can be picked out, and **Quick replay** runs through the race. Plus analysis: fastest laps, overtakes, track dominance between drivers, and car telemetry (speed, gear, throttle, brake, RPM, DRS) for the driver you follow. A finished session's data is kept in the browser (its cache storage, the last 250 answers), so a replay opened again loads in under a second; Settings → clear saved data removes it. A session OpenF1 never recorded (Las Vegas 2026 FP1 has no laps or result there) says so: "No times for this session" on its weekend card, and a note above its replay's timing. |
| **Lap battle** | Two drivers' laps raced against each other round the circuit at 60 fps, with speed, throttle, brake and the time gap, in the site's dark or light look. Save it as a video to share. |
| **News** | Headlines from F1 publishers, linking to their articles. |
| **Settings** | Dark, light or device appearance, 12- or 24-hour clock, your driver and team, TV sync on or off (off: no TV sync row on the Live tab), alerts, and clearing saved data. The site also follows the device's reduce-motion setting: nothing shimmers, pulses or flashes (a yellow sector stays lit). |

**A new season.** The calendar, testing, drivers, teams, photos and standings come in by themselves as the sources publish them. What has to be made by hand: each team's new livery and helmets (`models/build-liveries.py`, after the launches) and the 3D surroundings of a circuit that's new to the site (`models/build-tracks.py`, once cars have driven there; until then they're generated from its outline).

**Results after the race.** Jolpica can keep a race's result from before the stewards' post-race penalties for days (Mexico 2026: Hirakawa 13th with no points, officially 10th with 1). For this season's latest race, `js/final.js` puts what Jolpica says right from OpenF1's result: the race's positions and points, and the drivers' and teams' points, wins and order on Home, Standings and the driver and team pages. Jolpica can also be hours behind with the race itself (Las Vegas 2026: 3½ hours after the flag it still had Brazil as the last race, and standings marked as after Las Vegas but with the points from before it). While OpenF1 has a finished race that Jolpica hasn't, `js/final.js` builds that race from OpenF1 (its result, drivers and championship): the last race and its podium on Home, its round's result, its winner on the Calendar, and both standings. Once Jolpica has it, Jolpica's own figures are used again. If OpenF1 can't be reached, Jolpica's figures are shown as they are. `?result=KEY` (the LINE cards' **Full result**) opens that session's weekend page with every driver, scrolled to it.

## Where the data comes from

| Source | Used for |
|---|---|
| Formula 1's live timing (`livetiming.formula1.com`) | Live timing; the browser connects to it directly |
| [OpenF1](https://openf1.org) | Replays, session times, telemetry, overtakes, pit stops, flags. Its free service pauses during a live session: the site then uses the last answers saved in the browser and Jolpica's calendar, without keeping pages waiting; replays and lap battles not saved in the browser come back about 30 minutes after the session |
| [Jolpica](https://github.com/jolpica/jolpica-f1) | Calendar, standings and results. A new season's calendar comes from OpenF1 until Jolpica has it (2027: on 1 January) |
| [MultiViewer](https://api.multiviewer.app) | Circuit outlines and corner numbers |
| [OpenFreeMap](https://openfreemap.org) (OpenStreetMap data) with [MapLibre](https://maplibre.org) | The real map under the track |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) (© OpenStreetMap contributors, ODbL) | What's beside the road in the Driver, Road and Heli views: `tracks/*.json`, one per circuit, built by `models/build-tracks.py` from what `models/fetch-tracks.mjs` downloads |
| [three.js](https://threejs.org) | The 3D cars in those views |
| [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits) | Circuit shapes, to place F1's track coordinates on the map |
| [Open-Meteo](https://open-meteo.com) | Forecasts at the circuit |
| Formula 1's pictures (`media.formula1.com`) | Driver photos, team logos and cars, flags and circuit drawings |
| [Titillium Web](https://fonts.google.com/specimen/Titillium+Web) (SIL Open Font License, in `fonts/`) | The headings' font |
| [MediaPipe](https://github.com/google-ai-edge/mediapipe) | Cutting 2023's driver photos out of their studio backdrop, in the browser |
| Publishers' RSS feeds | Headlines (collected by `scripts/news.mjs` when the site is published) |
| `calendar.json` (built from OpenF1 and Jolpica by `scripts/calendar.mjs` when the site is published) | The season's calendar for a first visit, so the next race shows without waiting for them. Only used while it's under 3 hours old; otherwise the page asks them itself |
| `pitlanes.json` (built from OpenF1 by `scripts/pitlanes.mjs`) | Every circuit's pit lane for the Live tab: one ordinary stop's path from the circuit's latest race. OpenF1 only answers free requests between sessions, so the Live tab doesn't ask it during one |

OpenF1 allows 30 requests a minute; `js/api.js` queues requests and waits when it's busy. A request that gets no answer in 30 seconds is given up on and treated like a failed one: another try, then the copy saved in the browser if there is one. During a live session OpenF1 refuses free requests; the site then stops asking it for a few minutes, without the "busy" banner (the live timing comes from Formula 1's feed).

Live car positions on the map are worked out from Formula 1's mini-sector marks (exact positions are only on F1 TV): `js/livepos.js` runs each car through every mini-sector at its own pace from its last lap, and the drawn car speeds up or slows down a little to stay with the marks, so it never jumps or goes backwards (checked by `tools/check.mjs`).

Nothing these sources send is written onto the page as it comes: names and messages are escaped, a team colour is hex digits or it's shown grey, and a change in the live feed can't be filed under a name that would reach every object on the page (`tools/check.mjs` tries both).

## Run it on your computer

```bash
python -m http.server 8000
```

Then open http://localhost:8000. There's no build step and nothing to install, and no environment variables or API keys: every data source is free and public. To see headlines locally, run `node scripts/news.mjs` once first (it writes `news.json`). `node tools/check.mjs` runs the same checks as a publish.

`index.html?feed=ws://localhost:PORT` points the Live tab at a local test feed instead of Formula 1's (only `localhost` and `127.0.0.1` are accepted).

## How the code is laid out

- `index.html`: the frame (top bar, side menu, bottom tabs). It asks for the first page's modules straight away, Home's or those of the page a LINE card opens (`?live`, `?replay=KEY`, `?result=KEY`), instead of one layer of imports at a time.
- `js/main.js`: moves between pages using the address's `#/…`.
- `js/views/`: one file per page.
- `js/timing.js`: the timing screen for both live and replays. `js/analysis.js` has the replay analysis panels; `js/geomap.js` the real map.
- `js/pick.js`: `<pick-list>`, the site's own dropdown, used everywhere instead of `<select>` so a phone never shows its own picker. It works from the keyboard too (arrows, Home, End, or typing a name).
- `js/liveries.js`: the 2026 paint and helmets; `js/liveries-2025.js`, `-2024.js` and `-2023.js`: those years', each only fetched for a replay from then. All written by `models/build-liveries.py`.
- `js/livepos.js`: where each car is on a live lap, and the smooth line every car drives.
- `js/api.js`, `js/season.js`, `js/util.js`: data sources, the season calendar, shared helpers.
- `css/`: `app.css` for the frame and shared pieces, then one file per area. Only `app.css` holds up the first paint: an area's file is switched on just before one of its pages is first drawn (its `data-pages` in `index.html`), and Home and Settings need none.
- `sw.js` and `manifest.webmanifest`: installing as an app. Each release's own files are kept on the device, so an installed app opens pages it has seen, saved replays and lap battles without a connection.
- `fonts/`: Titillium Web, served from the site. `icons/og-image.jpg`: the card a shared link shows.

## Publishing

`.github/workflows/pages.yml` checks the code (`node tools/check.mjs`), collects the headlines, saves the season's calendar, adds the pit lanes of circuits that have had a new race and publishes to GitHub Pages on every push to `main` and every 30 minutes (at 13 and 43 past the hour: GitHub starts scheduled runs late, or not at all, at the busy times on the hour and half hour). The README, its pictures and the build tools aren't published. The published scripts and styles are minified by esbuild (with source maps, so the browser's developer tools show the readable code); the repository's code stays as it is. Each release's scripts and styles get their own addresses (`?v=` and the commit: an import map and the stylesheet tags, which `tools/stamp.mjs` writes into `index.html`), because Safari keeps scripts in memory even across a reload: a page always loads one release whole, and if a release comes out while the site is open, a page that no longer fits reloads itself once. GitHub's list of uploads can lag a moment behind the upload, and the deploy then finds "0 artifact(s)" though the site was uploaded (16, 19 and 21 Nov 2026), so a failed deploy is tried once more 30 seconds later; only if that fails too does the run fail. In the repository's **Settings → Pages**, the source must be **GitHub Actions**.

`.github/workflows/check.yml` runs the same checks on pull requests, and GitHub's code scanning (CodeQL, set up in the repository's settings) reads every pull request and `main`. The workflows' actions are pinned to exact commits, and Dependabot opens a pull request each week when one has a new version. `main` can't be force-pushed or deleted.

## Licence

The code is under the [MIT licence](LICENSE). It doesn't cover what the site shows from elsewhere: Formula 1's pictures, logos and timing data, the publishers' headlines and the other sources above belong to their owners, and Titillium Web is under the SIL Open Font License (`fonts/OFL.txt`).
