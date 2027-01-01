// Live: where each car is between F1's timing marks.
// F1's free feed only says when a car passes each mini-sector mark (about 20 a lap), and its messages come a little late,
// sometimes two at once. Between marks a car goes at its own pace through each mini-sector on its last lap (slow in the
// corners, fast on the straights), and the drawn car never jumps or goes backwards: it runs a little faster or slower until
// it is back where the marks put it. More than a fifth of a lap out (just out of the pits, the page just opened), it goes
// straight there.
const CLOSE_MS = 1500;   // how long a drawn car takes to make up a gap to where the marks put it
const SLOWEST = 0.5;   // ahead of the marks: the slowest it goes, as a share of its pace (the marks are the ones that are late)
const AHEAD = 3;         // a mark that's late: keep going this many mini-sectors past the last one, then wait for it

export function liveTracker() {
  const cars = {}, ends = [], seen = [];   // ends[k]: where mini-sector k ends, as a fraction of the lap: the middle of the last 5 clean laps'
  // (seen[k]), so a lap whose line crossing came late doesn't shift them
  const end = (k, total) => k < 0 ? 0 : k >= total - 1 ? 1 : ends[k] != null ? ends[k] : (k + 1) / total;

  // n mini-sectors passed so far this lap (out of total), as of ts; lapMs: the car's last lap time
  function mark(num, n, total, ts, lapMs) {
    const c = cars[num] || (cars[num] = { lap: 0, n: -1, marks: [], dur: [], lapMs: 0, total });
    c.total = total; if (lapMs > 0) c.lapMs = lapMs;
    if (n === c.n) return;
    const first = c.n < 0;
    if (n < c.n) {   // the marks reset: a new lap began at the last lap's final mark
      const last = c.marks[c.total - 1];
      if (c.start && last && c.marks.filter(Boolean).length === c.total && Math.abs(last - c.start - c.lapMs) < 2000)
        for (let k = 0; k < c.total - 1; k++) {   // a clean lap seen whole: where each mini-sector ends
          const s = seen[k] = (seen[k] || []).concat((c.marks[k] - c.start) / (last - c.start)).slice(-5);
          ends[k] = s.slice().sort((a, b) => a - b)[s.length >> 1];
        }
      c.start = last || null; c.marks = []; c.n = 0; c.lap++;
    }
    const alone = n - Math.max(0, c.n) === 1;   // one mark on its own: its time is good enough to time the mini-sector by
    for (let k = Math.max(0, c.n); k < n; k++) {
      const from = k ? c.marks[k - 1] : c.start, want = (end(k, total) - end(k - 1, total)) * (c.lapMs || 100000);
      if (alone && !first && from) {
        const d = ts - from;
        if (d > want * 0.3 && d < want * 3) c.dur[k] = c.dur[k] ? c.dur[k] * 0.5 + d * 0.5 : d;
      }
      c.marks[k] = ts;
    }
    if (first) c.lap = 0; else c.moved = ts;   // (moved: a mark passed while the page was watching, not where it was when it opened)
    c.n = n; c.at = ts;
  }

  // where the marks put a car at time t (in laps, counting on from lap to lap), and how fast it's going (laps per ms)
  function predict(c, t) {
    let k = c.n, pos = c.lap + end(k - 1, c.total), left = t - c.at;
    for (let step = 0; step < AHEAD; step++, k++) {
      const i = k % c.total, len = end(i, c.total) - end(i - 1, c.total);
      const d = c.dur[i] || len * (c.lapMs || 100000);
      if (left < d) return [pos + len * Math.max(0, left) / d, len / d];
      pos += len; left -= d;
    }
    return [pos, 0];   // the next mark is very late: wait for it here
  }

  // the drawn car's place (a fraction of the lap) at time t, dt ms after the last frame
  function place(num, t, dt) {
    const c = cars[num]; if (!c || c.n < 0 || !c.total) return null;
    const [p, v] = predict(c, t);
    if (c.shown == null || Math.abs(p - c.shown) > 0.2) c.shown = p;
    else {
      const most = Math.max(v, 1 / 60000) * 2.5;   // at most 2.5 times its pace when catching up
      c.shown += Math.max(v * SLOWEST, Math.min(most, v + (p - c.shown) / CLOSE_MS)) * Math.min(dt, 100);
    }
    return c.shown - Math.floor(c.shown);
  }

  return {
    mark, place,
    // when the car last passed a mark while the page was open: stopped cars stop passing them, and the state the page opened on
    // isn't a car passing anything (Abu Dhabi 2026: opened days after the race, every car stood on track for 40 s)
    lastMark(num) { return cars[num]?.moved ?? -Infinity; },
    jump(num) { if (cars[num]) cars[num].shown = null; },   // the next place goes straight to where the marks say
    clear() { for (const k in cars) delete cars[k]; ends.length = seen.length = 0; },
    ends
  };
}

// The line the cars drive. The outline's points are unevenly apart (2 m, then 12 m; some twice, and the lap's end can run past its
// start) and most circuits' have no times, or rough ones: with the same time for each, along straight lines, a car kept slowing and
// jumping ahead and turned in steps, which up close, with the camera on it, looked like lag. So: the doubled points left out, the
// pace evened out over the points nearby (about a second of a lap), and a smooth curve through them at that pace.
// -> at: every outline point's share of the lap; and for the line's own points: P, i (which outline point), t, pace, way (direction)
export function drivingLine(all, times) {
  const N = all.length; if (N < 30) return null;
  const far = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), mean = all.reduce((s, p, i) => s + (i ? far(all[i - 1], p) : 0), 0) / N;
  const on = (a, b, c) => (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) > 0;   // (not doubling back)
  const I = [0];
  for (let i = 1; i < N; i++) { const a = all[I.at(-1)], b = I.length > 1 && all[I.at(-2)]; if (far(a, all[i]) > mean * .45 && (!b || on(b, a, all[i]))) I.push(i); }
  while (I.length > 30 && (far(all[I.at(-1)], all[0]) < mean * .45 || !on(all[I.at(-2)], all[I.at(-1)], all[0]))) I.pop();
  const P = I.map(i => all[i]), n = P.length, k = i => (i % n + n) % n, near = 6;
  const size = P.map((p, i) => far(p, P[k(i + 1)]));
  if (n < 30 || size[n - 1] > 12 * mean) return null;   // (not a loop)
  const lap = times[N - 1] - times[0], took = I.map((x, i) => i < n - 1 ? Math.max(0, times[I[i + 1]] - times[x]) : lap * size[i] / (mean * N));
  const even = v => v.map((_, i) => { let s = 0, w = 0; for (let j = -near; j <= near; j++) { const q = near + 1 - Math.abs(j); s += q * v[k(i + j)]; w += q; } return s / w; });
  const S = even(size), D = even(took), pace = even(S.map((x, i) => x / (D[i] || 1e-9)));
  const t = [0]; for (let i = 0; i < n; i++) t.push(t[i] + size[i] * 2 / (pace[i] + pace[k(i + 1)]));
  const whole = t.pop(); for (let i = 0; i < n; i++) { t[i] /= whole; pace[i] *= whole; }
  let way = P.map((_, i) => { const a = P[k(i - 1)], b = P[k(i + 1)], L = far(a, b) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; });
  way = way.map((w, i) => { const a = way[k(i - 1)], b = way[k(i + 1)], x = a[0] + 2 * w[0] + b[0], y = a[1] + 2 * w[1] + b[1], L = Math.hypot(x, y) || 1; return [x / L, y / L]; });
  const at = all.map(() => 0); I.forEach((x, i) => { const y = i < n - 1 ? I[i + 1] : N, e = i < n - 1 ? t[i + 1] : 1; for (let j = x; j < y; j++) at[j] = t[i] + (e - t[i]) * (j - x) / (y - x); });
  return { at, P, i: I, t, pace, way, end: N };
}
// a smooth curve from p to q, leaving along v and arriving along w: the point a share u of the way
export const curve = (p, q, v, w, m, n, u) => {
  const u2 = u * u, u3 = u2 * u, c = 3 * u2 - 2 * u3, b = (u3 - 2 * u2 + u) * m, d = (u3 - u2) * n;
  return [p[0] * (1 - c) + q[0] * c + v[0] * b + w[0] * d, p[1] * (1 - c) + q[1] * c + v[1] * b + w[1] * d];
};

// Every car drives the same line, so one passing another went straight through it. As two close up (from 11 m, fully by 5.8: a car is
// 5.6 m long and 2 m wide; any sooner, and the queue into the first corner pushes itself off the road) they move apart to run side by side, and back onto the line once clear. Which of them goes left never
// changes (by car number), so nobody swaps sides halfway; three together spread out the same way.
// cars: [{ n, x, y, hx, hy }] in metres, each with the way it points; was: the last answer, gone: seconds of the race since then (a car
// moves across at 6 m/s at most, so three sorting themselves out don't hop) -> Map n -> how far to its left it runs
const APART = 2.3, MOST = 5;
export function sideBySide(cars, was = null, gone = 9) {
  const ease = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const all = [...cars].sort((a, b) => a.n - b.n), off = all.map(() => 0), pairs = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j], dx = b.x - a.x, dy = b.y - a.y;
    if (dx * dx + dy * dy > 700) continue;
    const along = Math.abs(dx * a.hx + dy * a.hy), across = Math.abs(dy * a.hx - dx * a.hy);   // (not a car on another piece of track alongside; in a bend the line itself brings the two closer across, so as much again)
    const need = (APART + Math.min(1.2, across)) * (1 - ease(5.8, 11, along)) * (1 - ease(8, 12, across)) * ease(.3, .7, a.hx * b.hx + a.hy * b.hy);
    if (need > 0) pairs.push([i, j, need]);
  }
  for (let pass = 0; pass < 80 && pairs.length; pass++) for (const [i, j, need] of pairs) {
    const short = need - (off[i] - off[j]);
    if (short > 0) { off[i] = Math.min(MOST, off[i] + short / 2); off[j] = Math.max(-MOST, off[j] - short / 2); }
  }
  const step = gone >= 0 && gone < 1 ? 6 * gone : Infinity;   // (the replay jumped: straight there)
  return new Map(all.map((c, i) => { const from = was && was.get(c.n); return [c.n, from == null ? off[i] : from + Math.max(-step, Math.min(step, off[i] - from))]; }));
}
