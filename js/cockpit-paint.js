import { hex, slug } from "./util.js";

// Standard 2026 paint by part, from the launch liveries (formula1.com's galleries): the team colour on the bodywork, then its
// areas painted over it in order (zones: the masks in js/car3d.js), and the halo, mirrors and nose. Colours only: no logos
// or sponsor names.
// https://www.formula1.com/en/latest/article/poll-vote-for-your-favourite-2026-f1-livery.3djb06tTuPzpKd1Jo4DG5w
const GRID_2026 = [
  // papaya over anthracite: the lower sides, floor and front wing dark, papaya end plates and rear flap
  [/mclaren/, { team: "#ff7a00", halo: "#1c1d21", mirrors: "#ff7a00", nose: "#ff7a00", finish: "gloss",
    zones: [["lower", "#22262b"], ["floor", "#141518"], ["frontWing", "#17191d"], ["endplates", "#ff7a00"], ["rearWingTop", "#ff7a00"], ["noseTip", "#ff7a00"]] }],
  // satin black, a teal stripe along the nose and sidepod, a silver band up the engine cover and a silver fin
  [/mercedes/, { team: "#131518", halo: "#111316", mirrors: "#00a19c", nose: "#131518", finish: "satin",
    zones: [["stripe", "#00d7b6"], ["podLine", "#00a19c"], ["coverBand", "#c5ccd2"], ["fin", "#c5ccd2"], ["floor", "#0c0d0f"]] }],
  // Ferrari red, black underneath and on both wings
  [/ferrari/, { team: "#dc0000", halo: "#1b1a1d", mirrors: "#dc0000", nose: "#dc0000", finish: "gloss",
    zones: [["lower", "#141416"], ["floor", "#0f0f10"], ["frontWing", "#141416"], ["rearWing", "#141416"], ["endplates", "#dc0000"], ["noseTip", "#dc0000"]] }],
  // white over navy: navy lower sides and wings, red and yellow on the engine cover, a blue line along the sidepod, a yellow nose
  [/racingbulls|visacashapp|^vcarb$|^rb$/, { team: "#f4f4f2", halo: "#f4f4f2", mirrors: "#1a2a5a", nose: "#ffc72c", finish: "gloss",
    zones: [["lower", "#1a2a5a"], ["podSide", "#1a2a5a"], ["podLine", "#2f5fd0"], ["coverSide", "#d8102e"], ["coverBand", "#ffc72c"], ["floor", "#111a38"],
            ["frontWing", "#1a2a5a"], ["rearWing", "#1a2a5a"], ["noseTip", "#ffc72c"]] }],
  // matte navy, red and yellow on the engine cover, red end plates, a yellow nose
  [/redbull/, { team: "#1d2457", halo: "#1a2660", mirrors: "#1a2660", nose: "#ffc72c", finish: "matte",
    zones: [["coverSide", "#d8102e"], ["coverBand", "#ffc72c"], ["floor", "#10142e"], ["frontWing", "#171c48"], ["endplates", "#d8102e"], ["noseTip", "#ffc72c"]] }],
  // racing green, lime round the cockpit and along the sidepod, black wings
  [/astonmartin/, { team: "#005c4e", halo: "#005c4e", mirrors: "#005c4e", nose: "#005c4e", finish: "gloss",
    zones: [["collar", "#cedc00"], ["podLine", "#cedc00"], ["floor", "#0e1011"], ["frontWing", "#141618"], ["rearWing", "#141618"]] }],
  // pink over black, blue along the nose and on the engine cover
  [/alpine/, { team: "#f45ca7", halo: "#f45ca7", mirrors: "#1b242c", nose: "#2b8ef0", finish: "gloss",
    zones: [["lower", "#121419"], ["podSide", "#121419"], ["coverSide", "#2b8ef0"], ["chassisTop", "#2b8ef0"], ["floor", "#0b0c0f"], ["frontWing", "#121419"],
            ["endplates", "#f45ca7"], ["noseTip", "#2b8ef0"]] }],
  // blue, light blue on the sidepods and engine cover, navy underneath, a pale front wing
  [/williams/, { team: "#1652c8", halo: "#11182b", mirrors: "#2186d3", nose: "#1652c8", finish: "gloss",
    zones: [["podTop", "#41b6e6"], ["coverSide", "#41b6e6"], ["lower", "#0f1a3a"], ["floor", "#0b1124"], ["frontWing", "#d5d9df"], ["rearWing", "#0f1a3a"], ["endplates", "#41b6e6"]] }, {
    lasvegasgrandprix: { team: "#1848a9", halo: "#162338", mirrors: "#2679c8", nose: "#19468c", trim: ["stripe", "#78b9e2"], chrome: true }
  }],
  // white, red along the nose and sidepod, on the engine cover and rear wing, black underneath
  [/haas/, { team: "#f2f0ed", halo: "#191a1d", mirrors: "#f2f0ed", nose: "#e6002b", finish: "gloss",
    zones: [["stripe", "#e6002b"], ["podLine", "#e6002b"], ["coverSide", "#e6002b"], ["floor", "#111214"], ["frontWing", "#16171a"], ["rearWing", "#e6002b"],
            ["endplates", "#e6002b"], ["noseTip", "#e6002b"]] }],
  // satin titanium with a black tail, orange-red at the sidepod inlets and the nose
  [/audi/, { team: "#8f9397", halo: "#a7a9a6", mirrors: "#8f9397", nose: "#2f3237", finish: "satin",
    zones: [["rear", "#141416"], ["podFront", "#f4511e"], ["chassisTop", "#f4511e"], ["floor", "#101012"], ["frontWing", "#7f8387"], ["rearWing", "#141416"]] }],
  // black and white, split down the middle, black wings
  [/cadillac/, { team: "#1c2128", halo: "#aeb5c0", mirrors: "#1c2128", nose: "#d3d4d1", finish: "gloss",
    zones: [["split", "#ebe8e2"], ["floor", "#0f1114"], ["frontWing", "#111317"], ["rearWing", "#111317"]] }]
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
