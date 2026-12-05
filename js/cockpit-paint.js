import { hex, slug } from "./util.js";

// Standard 2026 paint by part, based on the launch liveries.
// https://www.formula1.com/en/latest/article/poll-vote-for-your-favourite-2026-f1-livery.3djb06tTuPzpKd1Jo4DG5w
const GRID_2026 = [
  [/mclaren/,                   { team: "#ff8000", halo: "#1c1d21", mirrors: "#ff8000", nose: "#ff8000" }],
  [/mercedes/,                  { team: "#343b42", halo: "#171b20", mirrors: "#00a99b", nose: "#929da5" }],
  [/ferrari/,                   { team: "#df071c", halo: "#d70b1c", mirrors: "#e40920", nose: "#df071c" }],
  [/racingbulls|visacashapp|^vcarb$|^rb$/, { team: "#f0f0ec", halo: "#f0f0ec", mirrors: "#172955", nose: "#ffca16" }],
  [/redbull/,                   { team: "#151e5a", halo: "#172660", mirrors: "#172660", nose: "#ffc416" }],
  [/astonmartin/,               { team: "#006956", halo: "#005243", mirrors: "#007e67", nose: "#006956" }],
  [/alpine/,                    { team: "#006cc8", halo: "#ee5ca4", mirrors: "#1b242c", nose: "#006cc8" }],
  [/williams/,                  { team: "#154eb7", halo: "#11182b", mirrors: "#2186d3", nose: "#154eb7" }],
  [/haas/,                      { team: "#eeeae6", halo: "#191a1d", mirrors: "#eeeae6", nose: "#eeeae6" }],
  [/audi/,                      { team: "#a4a6a8", halo: "#bfc0bd", mirrors: "#a4a6a8", nose: "#30333a" }],
  [/cadillac/,                  { team: "#555a62", halo: "#d3d4d1", mirrors: "#1c2128", nose: "#d3d4d1" }]
];

export function cockpitPaint({ team, season, colour }) {
  if (season === 2026) {
    const name = slug(team);
    const match = GRID_2026.find(([pattern]) => pattern.test(name));
    if (match) return match[1];
  }
  const base = hex(colour);
  return { team: base, halo: base, mirrors: base, nose: base };
}
