// Live tab: the timing screen, connected to Formula 1's live timing feed.
import { ICONS } from "../util.js";
import { mountTiming } from "../timing.js";

export default {
  title: "Live",
  tab: "live",
  async mount(el, params, app) {
    app.setTools(`<a class="btn small" href="#/replay">${ICONS.replay}Replay</a>`);   // every session to watch again, the latest first
    return mountTiming(el, { app });
  }
};
