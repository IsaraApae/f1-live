"""Builds tracks/<circuit key>.json: each circuit's real road edges, heights, barriers, run-off, water, roads, buildings, stands,
trees, bridges and pit lane, for the Driver, Road and Heli views (js/onboard.js: realWorld).
  python models/build-tracks.py RAW_DIR [key ...]        (RAW_DIR: what models/fetch-tracks.mjs saved; needs numpy and shapely)
Sources: F1's own outline and car positions (the line, heights and pit lane) and OpenStreetMap (everything beside the road).
All numbers are in F1's own frame and unit, tenths of a metre; lists of points are differences: x, y, dx, dy ..."""
import json, math, os, re, sys
import numpy as np
from shapely import STRtree, affinity, make_valid
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.ops import polygonize, unary_union

RAW, KEYS = sys.argv[1], sys.argv[2:]
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, "..", "tracks")
PITS = json.load(open(os.path.join(HERE, "..", "pitlanes.json")))
STEP = 4      # a sample of the road every 4 m
# how wide the road is (m, the usual racing width), whether walls line it (street), and what the ground is where nothing says otherwise
INFO = {"2": (14, 0, "grass"), "4": (13, 0, "grass"), "6": (12, 0, "grass"), "7": (12, 0, "grass"), "9": (14, 0, "grass"), "10": (14, 1, "grass"), "12": (16, 0, "grass"), "14": (13, 0, "grass"),
        "15": (12, 0, "grass"), "19": (12.5, 0, "grass"), "22": (9.5, 2, "paved"), "23": (12, 1, "grass"), "39": (11.5, 0, "grass"), "46": (12, 0, "grass"), "49": (14, 0, "grass"), "55": (10, 0, "grass"),
        "61": (12, 2, "grass"), "63": (14.5, 0, "sand"), "65": (13, 0, "grass"), "70": (13.5, 0, "sand"), "144": (11.5, 2, "paved"), "149": (12, 2, "paved"), "150": (13, 0, "sand"), "151": (13, 2, "grass"), "152": (14, 2, "paved"), "153": (13, 2, "paved")}
TRAPS = {"4", "12", "15", "19", "39", "49", "55"}      # permanent circuits whose gravel is mostly missing from the map
BANKED = {"55": [(3, 19), (14, 18)]}      # corner number: degrees
num = lambda s, d=0: float(m.group()) if (m := re.search(r"\d+(\.\d+)?", str(s or ""))) else d
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
def smooth(a, m, loop=True):      # a gaussian about m metres wide
    s = max(.5, m / STEP / 2); r = int(3 * s) + 1; k = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum()
    return np.convolve(np.pad(a, r, mode="wrap" if loop else "edge"), k, "valid")
def along(P, step, loop):      # points every `step` along a line
    Q = np.vstack([P, P[:1]]) if loop else P; d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]
    n = int(d[-1] / step); t = np.arange(n) * (d[-1] / n) if loop else np.linspace(0, d[-1], n)
    return np.c_[np.interp(t, d, Q[:, 0]), np.interp(t, d, Q[:, 1])]
def normals(P, loop):
    T = unit(np.roll(P, -1, 0) - np.roll(P, 1, 0)) if loop else unit(np.gradient(P, axis=0)); return T, np.c_[-T[:, 1], T[:, 0]]
def polys(g): return [] if g.is_empty else [g] if g.geom_type == "Polygon" else [p for q in getattr(g, "geoms", []) for p in polys(q)]
def pack(P): Q = np.rint(np.asarray(P) * 10).astype(int); return np.vstack([Q[:1], np.diff(Q, axis=0)]).ravel().tolist()
ints = lambda a: np.rint(np.asarray(a) * 10).astype(int).tolist()
def ring(p, tol): q = p.simplify(tol); return pack(np.array(q.exterior.coords)[:-1]) if q.geom_type == "Polygon" and len(q.exterior.coords) > 3 else None

def build(key):
    load = lambda f: json.load(open(f"{RAW}/{key}-{f}.json"))
    width, street, ground = INFO[key]; name = PITS[key]["circuit"]
    line, geo, osm = load("line"), load("geo"), load("osm")
    if os.path.exists(f"{RAW}/{key}-rel.json"): osm = [e for e in osm if e["type"] != "relation"] + load("rel")      # (shapes made of several lines come separately)
    raw = np.c_[line["x"], line["y"]] * .1; ll = np.array(geo["ll"])
    if np.linalg.norm(raw[0] - raw[-1]) < 3: raw, ll = raw[:-1], ll[:len(raw) - 1]
    A = np.linalg.lstsq(np.c_[ll[:len(raw)], np.ones(len(raw))], raw, rcond=None)[0]
    L = along(raw, STEP, True); L = np.c_[smooth(L[:, 0], 5), smooth(L[:, 1], 5)]; n = len(L); T, N = normals(L, True)
    # ---- the map's shapes, in F1's frame
    ways, areas, nodes = [], [], []
    XY = lambda g: np.array([[p["lon"], p["lat"], 1] for p in g if p]) @ A
    for e in osm:
        t = e.get("tags", {})
        if e["type"] == "node": nodes.append((t, (np.array([e["lon"], e["lat"], 1]) @ A))); continue
        if e["type"] == "way":
            g = e.get("geometry") or []
            if len(g) < 2: continue
            P = XY(g); shut = len(P) > 3 and np.allclose(P[0], P[-1]); isroad = "highway" in t and t.get("area") != "yes"
            if shut and not isroad and "barrier" not in t: areas.append((t, make_valid(Polygon(P))))
            else: ways.append((t, P))
        else:
            part = lambda r: unary_union(list(polygonize(unary_union([LineString(XY(m["geometry"])) for m in e.get("members", []) if m.get("role") == r and len(m.get("geometry") or []) > 1] or [Polygon()]))) or [Polygon()])
            o, i = part("outer"), part("inner")
            if not o.is_empty: areas.append((t, make_valid(o.difference(i))))
    # ---- line the map up with F1's line: the nearest road running the same way, again and again
    drive = ("primary", "secondary", "tertiary", "residential", "unclassified", "service", "trunk", "primary_link", "secondary_link", "tertiary_link", "living_street", "pedestrian")
    race = [P for t, P in ways if t.get("highway") == "raceway" and "kart" not in str(t).lower()]
    cover = unary_union([LineString(P) for P in race]).buffer(14) if race else Polygon()
    share = np.mean([cover.contains(Point(p)) for p in L[::5]])
    roads = race if share > .8 else race + [P for t, P in ways if t.get("highway") in drive]
    seg = np.vstack([np.hstack([P[:-1], P[1:]]) for P in roads]); seg = seg[np.linalg.norm(seg[:, 2:] - seg[:, :2], axis=1) > .5]
    fit = np.eye(3)[:, :2]      # what moves the map onto F1's frame
    def nearest(P, D, S, reach):
        a, d = S[:, :2], S[:, 2:] - S[:, :2]; l2 = (d ** 2).sum(1); out = np.full((len(P), 2), np.nan); u = d / np.sqrt(l2)[:, None]
        for i, (p, h) in enumerate(zip(P, D)):
            t = np.clip(((p - a) * d).sum(1) / l2, 0, 1); q = a + d * t[:, None]; e = np.linalg.norm(q - p, axis=1); e[np.abs(u @ h) < .9] = 1e9
            j = e.argmin()
            if e[j] < reach: out[i] = q[j]
        return out
    moved = seg.copy(); rms = None
    for it in range(14):
        q = nearest(L[::3], T[::3], moved, 25 if it < 5 else 14); ok = ~np.isnan(q[:, 0])
        if ok.sum() < 30: break
        a, b = q[ok], L[::3][ok]; e = np.linalg.norm(a - b, axis=1); w = 1 / (1 + (e / 3) ** 2); w /= w.sum()
        ca, cb = w @ a, w @ b; H = ((a - ca) * w[:, None]).T @ (b - cb); th = math.atan2(H[0, 1] - H[1, 0], H[0, 0] + H[1, 1])
        s = np.hypot(H[0, 1] - H[1, 0], H[0, 0] + H[1, 1]) / (w @ ((a - ca) ** 2).sum(1)); s = min(1.01, max(.99, s))
        R = s * np.array([[math.cos(th), math.sin(th)], [-math.sin(th), math.cos(th)]]); step = np.vstack([R, cb - ca @ R])
        mv = lambda P: np.c_[P, np.ones(len(P))] @ step
        moved = np.hstack([mv(moved[:, :2]), mv(moved[:, 2:])]); fit = np.c_[fit, [0, 0, 1]] @ step; rms = float(np.median(e))
    M = [fit[0, 0], fit[1, 0], fit[0, 1], fit[1, 1], fit[2, 0], fit[2, 1]]
    ways = [(t, np.c_[P, np.ones(len(P))] @ fit) for t, P in ways]; areas = [(t, affinity.affine_transform(g, M)) for t, g in areas]; nodes = [(t, np.r_[p, 1] @ fit) for t, p in nodes]
    # ---- the road: its middle from the map where it's tagged a racetrack, else guessed from the racing line (which hugs the inside)
    K = smooth((lambda a, b: a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0])(np.roll(T, 2, 0), np.roll(T, -2, 0)) / (4 * STEP), 14)
    half = np.full(n, width / 2); c = -np.sign(K) * np.clip((np.abs(K) - 1 / 400) / (1 / 80), 0, 1) * (width / 2 - 1.8)
    if share > .8:
        q = nearest(L, T, moved, 9); d = ((q - L) * N).sum(1); good = ~np.isnan(d)
        c = np.where(good, d, c); c = np.array([np.median(c[np.arange(i - 5, i + 6) % n]) for i in range(n)])
    c = np.clip(smooth(c, 45), 1.4 - width / 2, width / 2 - 1.4); left, right = c + half, c - half
    road = unary_union([Polygon([L[i] + N[i] * left[i], L[j] + N[j] * left[j], L[j] + N[j] * right[j], L[i] + N[i] * right[i]]).buffer(.05) for i in range(n) for j in [(i + 1) % n]])
    # ---- heights: from the cars' own positions over four laps
    z = np.zeros(n); hs = load("z") if os.path.exists(f"{RAW}/{key}-z.json") else {"runs": [], "pit": []}
    def project(P, Q): i = ((Q[:, None] - P[None]) ** 2).sum(2).argmin(1); return i, np.linalg.norm(P[i] - Q, axis=1)
    Zs = []
    for run in hs["runs"]:
        r = np.array(run, float) * .1
        if len(r) < 60: continue
        i, d = project(L, r[:, :2]); m = d < 25; o = np.argsort(i[m], kind="stable"); i, h = i[m][o], r[m][o, 2]; i, u = np.unique(i, return_index=True)
        Zs.append(np.interp(np.arange(n), i, h[u], period=n))
    if Zs: z = smooth(np.median(Zs, 0), 45)
    base = z.min(); z = z - base
    # ---- the pit lane: the way a car drove it, straightened as js/geomap.js does
    P = along(np.array([p[:2] for p in PITS[key]["path"]], float) * .1, STEP, False)
    for _ in range(2): P = np.array([P[max(0, i - 5):i + 6].mean(0) for i in range(len(P))])
    m = len(P); pT, pN = normals(P, False); i, _ = project(L, P); near = np.linalg.norm(L[i] - P, axis=1)
    out = near > width / 2 + 2.2; runs, a = [], None
    for k in range(m + 1):
        if k < m and out[k]: a = k if a is None else a
        elif a is not None: runs.append((k - a, a, k)); a = None
    _, p0, p1 = max(runs or [(0, m // 3, 2 * m // 3)]); mid = slice(p0, p1)
    d0, d1 = p0, p1      # drawn a little further: until it's on the track itself
    while d0 > 0 and near[d0 - 1] > width / 2 - .5 and p0 - d0 < 40: d0 -= 1
    while d1 < m and near[d1] > width / 2 - .5 and d1 - p1 < 40: d1 += 1
    side = 1 if np.sign(((L[i] - P) * pN).sum(1))[mid].sum() > 0 else -1      # the track is to its left (1) or right
    ph = z[i].copy()
    if len(hs["pit"]) > 30:
        r = np.array(hs["pit"], float) * .1; j, d = project(P, r[:, :2]); q = d < 8
        if q.sum() > 20: j, u = np.unique(j[q], return_index=True); pz = np.interp(np.arange(m), j, r[q][u, 2] - base); blend = np.clip((near - 9) / 8, 0, 1); ph = ph * (1 - blend) + pz * blend
    ph = smooth(ph, 25, False)
    # ---- what stands beside the road
    zone = LineString(np.vstack([L, L[:1]])); wide = zone.buffer(330)
    WALLS = ("wall", "fence", "guard_rail", "retaining_wall", "jersey_barrier", "city_wall", "cable_barrier", "block", "barrier_board")
    walls = [LineString(P) for t, P in ways if t.get("barrier") in WALLS]
    isstand = lambda t: t.get("building") == "grandstand" or t.get("leisure") == "bleachers" or (("building" in t or "leisure" in t or t.get("man_made") == "grandstand") and re.search("grandstand|tribun|gradin", str(t).lower()) is not None)
    houses = [(t, g) for t, g in areas if ("building" in t or isstand(t)) and t.get("building") != "no" and not isinstance(g, LineString) and g.area > 9 and t.get("location") != "underground"]
    clear = [(t, g) for t, g in houses if g.intersection(road).area < 4]
    solid = [g.boundary for _, g in clear]; pitroad = LineString(P).buffer(5)
    blocks = walls + solid; tree = STRtree(blocks) if blocks else None
    def reach(p, d, far, kinds=None):      # how far to the first wall or building from p in direction d
        ray = LineString([p, p + d * far]); best = far
        for k in tree.query(ray, "intersects") if tree else []:
            if kinds and k >= len(walls): continue
            best = min(best, ray.intersection(blocks[k]).distance(Point(p)) + (0 if k < len(walls) else -1.2))
        return best
    runoff = unary_union([g for t, g in areas if t.get("natural") == "sand" or t.get("surface") in ("gravel", "sand", "fine_gravel") or (t.get("surface") == "asphalt" and not {"amenity", "building", "leisure"} & set(t) and g.area < 9e4)] or [Polygon()])
    def barriers(P, N, edge, s, K, loop, own):      # per point: how far out the barrier stands (0: none)
        o = np.zeros(len(P))
        for i in range(len(P)):
            e = abs(edge[i]); d = N[i] * s; p = P[i] + d * (e + .5); far = 62 if not street else 26; hit = reach(p, d, far)
            bend = max(0, min(1, (abs(K[i]) - 1 / 450) / (1 / 160))) if s * K[i] < 0 else 0      # the outside of a corner
            if hit >= far - .01:
                hit = [12 + 18 * bend, 5 + 6 * bend, 1.1 + 2.5 * bend][street]
                g = LineString([p, p + d * 70]).intersection(runoff)
                if not street and not g.is_empty: hit = max(hit, min(68, g.hausdorff_distance(Point(p)) + 1.5))
            o[i] = e + .5 + max(.5, hit)
            ray = LineString([p, P[i] + d * (o[i] + 4)])      # another stretch of the road, or the pit lane, in between: no wall past half way to it
            other = own[1].intersection(ray) if own[1] is not None else Polygon()
            if not other.is_empty and (g := other.distance(Point(p))) < o[i] - e: o[i] = -(e + .5 + g)
        gone = o < 0; v = np.abs(o); idx = np.arange(len(v)); w = v.copy()
        for k in range(1, 26): sh = np.roll(v, k), np.roll(v, -k); w = np.minimum(w, np.minimum(*sh) + .55 * k * STEP) if loop else w      # walls don't jump
        return np.where(gone, -v, w)
    lap = np.arange(n); far_from = {}
    def others(i):      # the road more than 80 m away along the lap, near here
        k = i // 12
        if k not in far_from:
            c0 = k * 12; ok = [j for j in range(0, n, 2) if min(abs(j - c0), n - abs(j - c0)) * STEP > 130 and np.hypot(*(L[j] - L[c0 % n])) < 150]
            far_from[k] = unary_union([Point(L[j] + N[j] * c[j]).buffer(half[j] + 1) for j in ok] or [Polygon()])
        return far_from[k]
    bars = []
    for s, edge in ((1, left), (-1, right)):
        o = np.concatenate([barriers(L[k:k + 12], N[k:k + 12], edge[k:k + 12], s, K[k:k + 12], False, (None, unary_union([others(k), pitroad if s == s else pitroad]))) for k in range(0, n, 12)])
        gone, v = o < 0, np.abs(o); v = np.where(gone, v, np.median([np.roll(v, k) for k in range(-3, 4)], 0)); w = v.copy()
        for k in range(1, 26): w = np.minimum(w, np.minimum(np.roll(v, k), np.roll(v, -k)) + .55 * k * STEP)
        # the inside of a tight corner: a line pushed out this far would fold back on itself
        w = np.minimum(w, np.where(s * K > 1 / 300, np.maximum(.82 / np.maximum(np.abs(K), 1e-4), np.abs(edge) + 1), 1e9)); bars.append(np.where(gone, -np.minimum(v, w), w))
    # the pit lane's sides: the wall towards the track, the garages on the other, from the building's own front
    gd, wd = np.full(m, np.nan), np.full(m, np.nan)
    ptrack = np.array([LineString([P[k], P[k] + pN[k] * side * 90]).intersection(road).distance(Point(P[k])) if LineString([P[k], P[k] + pN[k] * side * 90]).intersects(road) else 90 for k in range(m)])
    bld = STRtree(solid) if solid else None
    for k in range(p0, p1):
        ray = LineString([P[k] - pN[k] * side * 2, P[k] - pN[k] * side * 32]); d = [ray.intersection(solid[j]).distance(Point(P[k])) for j in (bld.query(ray, "intersects") if bld else [])]
        if d: gd[k] = min(d)
        h = reach(P[k] + pN[k] * side * 1.6, pN[k] * side, 14, True) + 1.6
        if h < 14 and h < ptrack[k] - .5: wd[k] = h
    has = ~np.isnan(gd); g0, g1 = p0, p1
    if has.sum() > 15: ks = np.flatnonzero(has); g0, g1 = max(p0, int(np.percentile(ks, 1))), min(p1, int(np.percentile(ks, 99)) + 1); front = float(np.clip(np.percentile(gd[ks], 12) - .3, 8, 17))
    else: front = 9.5
    free = np.array([LineString([P[k], P[k] - pN[k] * side * (front + 9)]).distance(road) > 2 for k in range(m)]); score = np.where(free, .2 + has, -9.0); score[:g0] = score[g1:] = -9
    size = min(g1 - g0, 400 // STEP); best = max(((score[a:a + w].sum(), a, a + w) for w in range(24, size + 1, 4) for a in range(g0, g1 - w + 1)), default=(0, g0, g1)); g0, g1 = best[1], best[2]
    wall = float(np.clip(np.nanmedian(wd) if np.isfinite(wd).sum() > 10 else 5, 3.2, 7)); wall = min(wall, max(2.6, float(np.median(ptrack[mid])) - 1.2))
    pk = smooth((lambda a, b: a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0])(np.roll(pT, 2, 0), np.roll(pT, -2, 0)) / (4 * STEP), 14, False)
    inn, outer = np.full(m, 3.6), np.full(m, 3.6)      # towards the track, away from it
    ramp = np.clip(np.minimum(np.arange(m) - g0 + 8, g1 + 8 - np.arange(m)) / 8, 0, 1); inn = inn + (wall - .3 - inn) * ramp; outer = outer + (front - outer) * ramp
    inn = np.minimum(inn, np.maximum(ptrack, .4))      # up to the road's own edge, never over it
    pb_in, pb_out = np.zeros(m), np.zeros(m)
    for k in range(m):
        if p0 <= k < p1: pb_in[k] = wall if g0 - 8 <= k < g1 + 8 else min(max(4.4, ptrack[k] / 2), 7)
        if ptrack[k] < 6 and not p0 <= k < p1: pb_in[k] = 0
        if near[k] > 9 and not g0 <= k < g1: d = -pN[k] * side; h = reach(P[k] + d * 4, d, 16); pb_out[k] = 4 + (h if h < 16 else 1.4)
    # ---- the ground
    def flat(test, near_=wide, buf=0): g = unary_union([make_valid(g).buffer(buf) for t, g in areas if test(t)] or [Polygon()]); return make_valid(g.intersection(near_))
    water = flat(lambda t: t.get("natural") == "water" or t.get("landuse") in ("basin", "reservoir"), zone.buffer(700))
    coast = [LineString(P) for t, P in ways if t.get("natural") == "coastline"] + [g.boundary for t, g in areas if t.get("natural") == "coastline"]
    if coast:
        x0, y0, x1, y1 = zone.buffer(250).bounds; B = box(x0, y0, x1, y1); cells = list(polygonize(unary_union([c.intersection(B) for c in coast] + [B.boundary])))
        far = lambda q: [(x + (1500 if x > x1 - .1 else -1500 if x < x0 + .1 else 0), y + (1500 if y > y1 - .1 else -1500 if y < y0 + .1 else 0)) for x, y in q.coords]
        CS = np.vstack([np.hstack([np.array(c.coords)[:-1], np.array(c.coords)[1:]]) for t, P in ways if t.get("natural") == "coastline" for c in [LineString(P)]] + [np.hstack([np.array(q.exterior.coords)[:-1], np.array(q.exterior.coords)[1:]]) for t, g in areas if t.get("natural") == "coastline" for q in polys(g)])
        for cell in cells:
            p = np.array(cell.representative_point().coords[0]); a, d = CS[:, :2], CS[:, 2:] - CS[:, :2]; t = np.clip(((p - a) * d).sum(1) / ((d ** 2).sum(1) + 1e-9), 0, 1); e = np.linalg.norm(a + d * t[:, None] - p, axis=1); j = e.argmin()
            if d[j, 0] * (p - a[j])[1] - d[j, 1] * (p - a[j])[0] < 0 and cell.intersection(road).area < 400: water = water.union(make_valid(Polygon(far(cell.exterior), [far(h) for h in cell.interiors])))      # the sea is to a coastline's right
    water = make_valid(water.difference(road.buffer(3)))
    gravel = flat(lambda t: t.get("natural") == "sand" or t.get("surface") in ("gravel", "sand", "fine_gravel") or t.get("golf") == "bunker", zone.buffer(150)).difference(road)
    green = flat(lambda t: t.get("landuse") in ("grass", "meadow", "forest", "recreation_ground", "village_green") or t.get("leisure") in ("park", "garden", "golf_course", "pitch") or t.get("natural") in ("grassland", "wood", "scrub", "heath")) if ground != "grass" else Polygon()
    ROADW = {"motorway": 14, "trunk": 13, "primary": 12, "secondary": 11, "tertiary": 9, "residential": 7.5, "unclassified": 7.5, "service": 5, "raceway": 11, "pedestrian": 5, "footway": 2, "track": 3.2, "living_street": 6}
    paved = [LineString(P).buffer(ROADW.get(t["highway"].replace("_link", ""), 0) / 2) for t, P in ways if ROADW.get(str(t.get("highway")).replace("_link", ""), 0) > 3 and t.get("tunnel") != "yes" and t.get("bridge") != "yes"]
    asphalt = make_valid(unary_union(paved + [g for t, g in areas if "grass" not in (t.get("surface"), t.get("landuse")) and "leisure" not in t and g.area < 2e5 and (t.get("amenity") == "parking" and t.get("parking") != "multi-storey" or (t.get("surface") in ("asphalt", "concrete", "paved", "paving_stones") and "building" not in t and "leisure" not in t and g.area < 9e4) or "area:highway" in t or t.get("aeroway") in ("apron", "runway", "taxiway"))] or [Polygon()]).intersection(wide))
    def rings(g, tol, least): return [r for p in polys(g) if p.area > least for r in [ring(p, tol)] if r] + []
    def holed(g, tol, least):      # with their holes: [outer, hole, hole ...]
        return [[r] + [h for q in p.interiors for h in [ring(Polygon(q), tol)] if h and Polygon(q).area > least] for p in polys(g) if p.area > least for r in [ring(p, tol)] if r]
    # ---- buildings, stands, bridges, trees
    LEVEL = {"house": 7, "detached": 7, "apartments": 19, "residential": 15, "hotel": 30, "commercial": 14, "office": 24, "retail": 8, "industrial": 9, "warehouse": 9, "hangar": 11, "garage": 3.2, "garages": 3.2, "shed": 3, "carport": 3, "service": 3.5, "hut": 3, "toilets": 3, "church": 14, "yes": 7}
    blds, stands = [], []
    pitside = LineString(P[max(0, g0):g1]).buffer(front + 9) if g1 - g0 > 2 else Polygon()
    # the pit lane itself, open to the sky: a pit building's roof often reaches out over it on the map, and would hide the cars
    lanebox = LineString(P[max(0, g0 - 10):g1 + 10]).buffer(front + .3, cap_style=2) if g1 - g0 > 2 else Polygon()
    for t, g in houses:
        g = make_valid(g); d = g.distance(zone)
        if not isstand(t) and g.intersects(lanebox) and g.intersection(road).area < 4: g = make_valid(g.difference(lanebox))
        if isstand(t):
            if d > 170: continue
            for p in polys(g):
                if p.area < 40: continue
                mr = p.minimum_rotated_rectangle; q = np.array(mr.exterior.coords); a, b = q[1] - q[0], q[2] - q[1]; u = unit(a if np.hypot(*a) > np.hypot(*b) else b); long = max(np.hypot(*a), np.hypot(*b)); cx = np.array(mr.centroid.coords[0])
                k = max(1, round(long / 26)) if p.area / mr.area < .8 else 1; v = np.array([-u[1], u[0]])
                for h in range(k):
                    lo, hi = -long / 2 + long * h / k, -long / 2 + long * (h + 1) / k; cut = p.intersection(Polygon([cx + u * lo + v * 300, cx + u * hi + v * 300, cx + u * hi - v * 300, cx + u * lo - v * 300]))
                    if cut.area < 20: continue
                    r = np.array(cut.minimum_rotated_rectangle.exterior.coords); e0, e1 = r[1] - r[0], r[2] - r[1]; o = np.array(cut.centroid.coords[0]); to = unit(L[((L - o) ** 2).sum(1).argmin()] - o)
                    f = max([unit(e0), -unit(e0), unit(e1), -unit(e1)], key=lambda w: w @ to); sizes = sorted([(abs(unit(e0) @ f), np.hypot(*e0), np.hypot(*e1)), (abs(unit(e1) @ f), np.hypot(*e1), np.hypot(*e0))])[1]
                    if road.intersects(Polygon(r)) or pitroad.intersects(Polygon(r)): continue
                    stands.append([*ints(o), *(int(round(x * 1000)) for x in f), int(sizes[2] * 10), int(min(sizes[1], 34) * 10)])
            continue
        h = num(t.get("height")) or num(t.get("building:levels")) * 3.3 or LEVEL.get(t.get("building"), 7) + (10 if key == "22" and t.get("building") == "yes" else 0)
        if g.area < 45: h = min(h, 3.4)
        if d > (330 if h < 40 else 700): continue
        b = num(t.get("min_height")); over = g.intersection(road.union(pitroad)).area
        if t.get("building") in ("roof", "carport"): b = max(b, min(h, 5) - .5); h = max(h, b + .6)
        if over > 4: b, h = max(b, 6.5), max(h, 11 if g.area > 200 else 8)
        elif g.area > 500 and g.intersects(pitside): h = max(h, 9)
        for p in polys(g):
            if p.area > 14 and (r := ring(p, .7 if d < 80 else 1.6)): blds.append((d - (h if h > 40 else 0), [int(h * 10), int(b * 10), *r]))
    if not any(np.hypot(*(np.array(v[:2]) * .1 - L[0])) < 170 for v in stands):
        far = 1 if ((P[(p0 + p1) // 2] - L[i[(p0 + p1) // 2]]) @ N[i[(p0 + p1) // 2]]) < 0 else -1; solidall = unary_union([g for _, g in houses if g.distance(zone) < 60] + [water, pitroad, road.buffer(1)])
        for k in range(-42, 36, 7):
            q = L[k % n] + N[k % n] * far * (abs(bars[0 if far > 0 else 1][k % n]) + 9); f = -N[k % n] * far; u = T[k % n]; r = Polygon([q + u * 13 + f * 6, q - u * 13 + f * 6, q - u * 13 - f * 6, q + u * 13 - f * 6])
            if abs(K[k % n]) < 1 / 400 and r.intersection(solidall).area < 12: stands.append([*ints(q), *(int(round(x * 1000)) for x in f), 268, 120])
    blds = [b for _, b in sorted(blds, key=lambda x: x[0])[:950]]
    bridges = []
    for t, W in ways:
        if t.get("bridge") in (None, "no") or t.get("highway") in (None, "raceway"): continue
        g = LineString(W)
        if g.intersects(road) and g.length < 400: bridges.append([int(max(3, ROADW.get(t["highway"].replace("_link", ""), 3)) * 10), *pack(np.array(g.simplify(.5).coords))])
    # where the road runs through a tunnel: under a way tagged so, or beneath a building's passage
    tun = unary_union([LineString(W).buffer(6) for t, W in ways if t.get("tunnel") in ("yes", "building_passage", "covered") and t.get("highway") in drive + ("raceway",) and LineString(W).length > 40 and t.get("layer", "-1") != "0"] or [Polygon()])
    inside = np.array([tun.contains(Point(p)) for p in L]); tunnels, a = [], None
    for k in range(n + 1):
        if k < n and inside[k]: a = k if a is None else a
        elif a is not None: tunnels += [[a, k]] if (k - a) * STEP > 40 and key == "22" else []; a = None
    keep = unary_union([road.buffer(3.5), pitroad.buffer(4), asphalt.buffer(.5), *[g for _, g in houses if g.distance(zone) < 200]]); spots = [p for t, p in nodes if t.get("natural") == "tree"]
    for t, W in ways:
        if t.get("natural") == "tree_row": spots += list(along(W, 8, False)) if LineString(W).length > 16 else []
    wood = flat(lambda t: t.get("natural") in ("wood", "scrub")[:1 if key == "55" else 2] or t.get("landuse") == "forest", zone.buffer(130)); rng = np.random.default_rng(int(key))
    for p in polys(wood):
        x0, y0, x1, y1 = p.bounds; gx, gy = np.meshgrid(np.arange(x0, x1, 8.5), np.arange(y0, y1, 8.5)); g = np.c_[gx.ravel(), gy.ravel()] + rng.uniform(-3, 3, (gx.size, 2)); spots += [q for q in g if p.contains(Point(q))]
    from shapely import prepare; prepare(keep); wet = water.buffer(1); prepare(wet)
    trees = [p for p in spots if not keep.contains(Point(p)) and not wet.contains(Point(p))]; dist = [zone.distance(Point(p)) for p in trees]
    trees = [trees[j] for j in np.argsort(dist)[:2600] if dist[j] < 190]
    woods = flat(lambda t: t.get("natural") == "wood" or t.get("landuse") == "forest", zone.buffer(700)).difference(unary_union([road.buffer(5), pitroad.buffer(5), asphalt, water, gravel]))
    # gravel traps the map leaves out: outside the corners, between the run-off's edge and the barrier
    if key in TRAPS:
        for s, off, edge in ((1, bars[0], left), (-1, bars[1], right)):
            e = np.abs(edge); w = smooth((s * K < -1 / 260).astype(float), 40); hold = (w > .12) & (off > e + 11)
            for a in range(n):
                if hold[a] and not hold[a - 1]:
                    b = a
                    while hold[b % n] and b < a + n: b += 1
                    if (b - a) * STEP < 40: continue
                    ks = np.arange(a, b + 1) % n; near_ = e[ks] + 5; far_ = np.maximum(near_ + .5, np.minimum(off[ks] - 3, near_ + 34 * np.sqrt(np.clip(w[ks], 0, 1))))
                    trap = make_valid(Polygon(np.r_[L[ks] + N[ks] * s * near_[:, None], (L[ks] + N[ks] * s * far_[:, None])[::-1]])).buffer(-1.5).buffer(1.5).difference(unary_union([road.buffer(4), pitroad.buffer(3), asphalt, water]))
                    gravel = gravel.union(trap)
        gravel = make_valid(gravel)
    bank = None
    if key in BANKED:
        bank = np.zeros(n); at = {c["number"]: np.array([c["trackPosition"]["x"], c["trackPosition"]["y"]]) * .1 for c in line.get("corners", [])}
        for no, deg in BANKED[key]:
            k = int(((L - at[no]) ** 2).sum(1).argmin()); kk = max(range(k - 15, k + 16), key=lambda j: abs(K[j % n])) % n; w = np.array([abs(K[(kk + j) % n]) > .45 * abs(K[kk]) for j in range(-40, 41)])
            lo = next((j for j in range(40, -1, -1) if not w[j]), 0) - 40; hi = next((j for j in range(40, 81) if not w[j]), 80) - 40
            for j in range(lo, hi + 1): bank[(kk + j) % n] = -np.sign(K[kk]) * deg      # up towards the outside: positive raises the left
        bank = smooth(bank, 18)
    d = dict(name=name, ground=ground, apron=int(street == 2 or key in ("70", "63", "150")), street=street, step=STEP, line=pack(L), left=ints(left), right=ints(-right), z=ints(z), bl=ints(bars[0]), br=ints(bars[1]),
        pit=dict(line=pack(P), z=ints(ph), side=side, main=[p0, p1], drawn=[d0, d1], garages=[int(g0), int(g1)], front=round(front, 1), wall=round(wall, 1), inn=ints(inn), out=ints(outer), bi=ints(pb_in), bo=ints(pb_out)),
        gravel=rings(gravel, .5, 12), water=holed(water, 1.5, 60), green=holed(green, 1.5, 80), wood=holed(woods, 2, 300), asphalt=holed(asphalt, .8, 25), blds=blds, stands=stands, bridges=bridges, tunnels=tunnels, trees=pack(np.array(trees)) if trees else [])
    if bank is not None: d["bank"] = np.rint(bank * 10).astype(int).tolist()
    s = json.dumps(d, separators=(",", ":")); open(os.path.join(OUT, key + ".json"), "w").write(s)
    print(f"{key:>4} {name:20} {len(s) // 1024:4} KB  lap {n * STEP} m  racetrack tagged {share:.0%}  off by {rms or -1:.1f} m  climb {z.max():.0f} m  garages {(g1 - g0) * STEP} m at {front:.1f}, wall {wall:.1f}  "
          f"buildings {len(blds)} stands {len(stands)} trees {len(trees)} gravel {len(d['gravel'])} bridges {len(bridges)} tunnels {tunnels}", flush=True)
    return d

if __name__ == "__main__":
    for k in KEYS or sorted(PITS, key=int):
        try: build(k)
        except FileNotFoundError as e: print(k, "no data:", e, flush=True)
