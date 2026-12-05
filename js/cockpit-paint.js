import { hex, slug } from "./util.js";

// Standard 2026 paint by part, from the launch liveries (formula1.com's galleries): the team colour on the bodywork, then its
// areas painted over it in order (zones: the masks in js/car3d.js), and the halo, mirrors and nose. Colours only: no logos
// or sponsor names.
// https://www.formula1.com/en/latest/article/poll-vote-for-your-favourite-2026-f1-livery.3djb06tTuPzpKd1Jo4DG5w
const GRID_2026 = [
  // papaya over anthracite: the lower sides, floor and front wing dark
  [/mclaren/, { team: "#ff8000", halo: "#1c1d21", mirrors: "#ff8000", nose: "#ff8000",
    zones: [["lower", "#1e2227"], ["floor", "#141518"], ["frontWing", "#17191d"], ["noseTip", "#ff8000"]] }],
  // black, a teal stripe along the nose, silver fin
  [/mercedes/, { team: "#15171a", halo: "#111316", mirrors: "#00a19c", nose: "#15171a",
    zones: [["stripe", "#00d2be"], ["fin", "#b8c0c6"], ["floor", "#0c0d0f"]] }],
  // red, black underneath and on both wings
  [/ferrari/, { team: "#d10a1b", halo: "#1b1a1d", mirrors: "#d10a1b", nose: "#d10a1b",
    zones: [["lower", "#141416"], ["floor", "#0f0f10"], ["frontWing", "#141416"], ["rearWing", "#141416"], ["noseTip", "#d10a1b"]] }],
  // white over navy: navy lower sides and wings, red on the engine cover, a yellow nose
  [/racingbulls|visacashapp|^vcarb$|^rb$/, { team: "#f2f2f0", halo: "#f2f2f0", mirrors: "#1a2a5a", nose: "#ffc72c",
    zones: [["lower", "#1a2a5a"], ["podSide", "#1a2a5a"], ["coverSide", "#d8102e"], ["floor", "#111a38"], ["frontWing", "#1a2a5a"], ["rearWing", "#1a2a5a"], ["noseTip", "#ffc72c"]] }],
  // matte navy, red on the engine cover, a yellow nose
  [/redbull/, { team: "#1b2152", halo: "#172660", mirrors: "#172660", nose: "#ffc72c",
    zones: [["coverSide", "#d8102e"], ["floor", "#10142e"], ["frontWing", "#151a45"], ["noseTip", "#ffc72c"]] }],
  // racing green, lime round the cockpit, black wings
  [/astonmartin/, { team: "#00594a", halo: "#00594a", mirrors: "#00594a", nose: "#00594a",
    zones: [["collar", "#cbe742"], ["floor", "#0e1011"], ["frontWing", "#141618"], ["rearWing", "#141618"]] }],
  // pink over black, blue on the nose and engine cover
  [/alpine/, { team: "#f05aa6", halo: "#f05aa6", mirrors: "#1b242c", nose: "#2b8ef0",
    zones: [["lower", "#121419"], ["podSide", "#121419"], ["coverSide", "#2b8ef0"], ["floor", "#0b0c0f"], ["frontWing", "#121419"], ["noseTip", "#2b8ef0"]] }],
  // blue, light blue on the sidepods and engine cover, navy underneath, a pale front wing
  [/williams/, { team: "#1550c0", halo: "#11182b", mirrors: "#2186d3", nose: "#1550c0",
    zones: [["podTop", "#41b6e6"], ["coverSide", "#41b6e6"], ["lower", "#0f1a3a"], ["floor", "#0b1124"], ["frontWing", "#c9ced6"], ["rearWing", "#0f1a3a"]] }, {
    lasvegasgrandprix: { team: "#1848a9", halo: "#162338", mirrors: "#2679c8", nose: "#19468c", trim: ["stripe", "#78b9e2"], chrome: true }
  }],
  // white, red on the nose, engine cover and rear wing, black underneath
  [/haas/, { team: "#f1efec", halo: "#191a1d", mirrors: "#f1efec", nose: "#d31f2a",
    zones: [["stripe", "#d31f2a"], ["coverSide", "#d31f2a"], ["floor", "#111214"], ["frontWing", "#16171a"], ["rearWing", "#d31f2a"], ["noseTip", "#d31f2a"]] }],
  // titanium with a black tail, orange at the sidepod inlets
  [/audi/, { team: "#8f9397", halo: "#a7a9a6", mirrors: "#8f9397", nose: "#2f3237",
    zones: [["rear", "#141416"], ["podFront", "#f05a1e"], ["floor", "#101012"], ["frontWing", "#7f8387"], ["rearWing", "#141416"]] }],
  // black and white, split down the middle, black wings
  [/cadillac/, { team: "#1c2128", halo: "#aeb5c0", mirrors: "#1c2128", nose: "#d3d4d1",
    zones: [["split", "#e6e3dc"], ["floor", "#0f1114"], ["frontWing", "#111317"], ["rearWing", "#111317"]] }]
];

export function cockpitPaint({ team, season, meeting, colour }) {
  if (season === 2026) {
    const name = slug(team);
    const match = GRID_2026.find(([pattern]) => pattern.test(name));
    if (match) {
      const [, standard, specials] = match;
      return specials?.[slug(meeting)] || standard;
    }
  }
  const base = hex(colour);
  return { team: base, halo: base, mirrors: base, nose: base };
}
