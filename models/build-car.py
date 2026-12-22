# Builds the ride cameras' car, models/formula-car.glb, from models/formula-car.blend (its body, halo, mirrors and cockpit)
# and parts modelled here from the 2026 launch photos: wings, floor, boards, diffuser, wheels, tyres, suspension, rear
# structure, cameras and aerials. Run with Blender 5's Python module: python models/build-car.py [out.glb]
# Metres; x towards the nose, y to the car's left, z up. One mesh per material name, which js/onboard.js paints.
import bpy, bmesh, math, sys, os, random
from mathutils import Vector
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "formula-car.glb")
WHEEL_R, HUB = .355, 1.7
FRONT, REAR = .80, .755          # the tyres' middles from the centreline
WF, WR = .143, .19               # half their widths

bpy.ops.wm.open_mainfile(filepath=os.path.join(HERE, "formula-car.blend"))
lerp = lambda a, b, t: a + (b - a) * t
def curve(pts, t):               # a smooth line through points, t 0..1
    n = len(pts) - 1; f = min(max(t, 0), 1) * n; i = min(int(f), n - 1); u = f - i
    p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, n)]
    return tuple(.5 * (2*b + (c - a) * u + (2*a - 5*b + 4*c - d) * u*u + (3*b - a - 3*c + d) * u**3) for a, b, c, d in zip(p0, p1, p2, p3))

# ---------- a bag of meshes, one per material ----------
class Bag:
    def __init__(s): s.m = {}
    def get(s, k): return s.m.setdefault(k, ([], [], []))   # verts, faces, uvs (per face corner, or None)
    def faces(s, k, verts, faces, uvs=None):
        V, F, U = s.get(k); o = len(V); V += [tuple(v) for v in verts]
        for i, f in enumerate(faces): F.append([o + j for j in f]); U.append(uvs[i] if uvs else None)
    def both(s, k, verts, faces, uvs=None):                # and its mirror image on the right
        s.faces(k, verts, faces, uvs); s.faces(k, [(x, -y, z) for x, y, z in verts], [f[::-1] for f in faces], [u[::-1] for u in uvs] if uvs else None)
bag = Bag()
def grid(rows, close=False):     # rows of points -> verts and quads
    n = len(rows[0]); V = [p for r in rows for p in r]; F = []
    for i in range(len(rows) - 1):
        for j in range(n if close else n - 1): a, b = i*n + j, i*n + (j + 1) % n; F.append([a, b, b + n, a + n])
    return V, F
def solid(rows, off):            # a grid given thickness: off(point) -> the other side's point
    V, F = grid(rows); n = len(V); W = [off(p) for p in V]; r, c = len(rows), len(rows[0])
    edge = [j for j in range(c)] + [i*c + c - 1 for i in range(1, r)] + [(r - 1)*c + j for j in range(c - 2, -1, -1)] + [i*c for i in range(r - 2, 0, -1)]
    G = F + [[n + i for i in f[::-1]] for f in F] + [[edge[(i + 1) % len(edge)], edge[i], n + edge[i], n + edge[(i + 1) % len(edge)]] for i in range(len(edge))]
    return V + W, G
def aerofoil(n=9):               # a closed section: (along the chord 0..1, thickness -1..1)
    up = [(.5 - .5 * math.cos(math.pi * i / n)) for i in range(n + 1)]; th = lambda s: 2.6 * (.2969 * math.sqrt(s) - .126 * s - .3516 * s*s + .2843 * s**3 - .1036 * s**4) * 1.9
    return [(s, th(s)) for s in up] + [(s, -th(s)) for s in up[-2:0:-1]]
def wing(k, secs, both=False, cap=True, n=9):   # secs: (x, y, z of the leading edge, chord, angle°, camber, thickness), each across the span
    A = aerofoil(n); rows = []
    for x, y, z, c, a, cam, t in secs:
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a)); row = []
        for s, h in A:
            u, w = s * c, h * t * c / 2 - 4 * cam * s * (1 - s) * c
            row.append((x - u * ca - w * sa, y, z + u * sa + w * ca))
        rows.append(row)
    V, F = grid(rows, True); m = len(A)
    if cap: F += [list(range(m))[::-1], [len(V) - m + i for i in range(m)]]
    (bag.both if both else bag.faces)(k, V, F)
def span(pts, n): return [curve(pts, i / n) for i in range(n + 1)]
def bar(k, p, q, w, t, both=True, twist=0):     # a strut with an aerofoil section, w long (fore and aft) and t thick
    p, q = Vector(p), Vector(q); d = (q - p).normalized(); f = Vector((1, 0, 0)); f = (f - d * f.dot(d)).normalized(); u = d.cross(f); rows = []
    for e in (p, q): rows.append([tuple(e + f * (w * (.5 - s)) + u * (h * t / 2)) for s, h in aerofoil(5)])
    V, F = grid(rows, True); m = len(rows[0]); F += [list(range(m))[::-1], [m + i for i in range(m)]]
    (bag.both if both else bag.faces)(k, V, F)
def tube(k, pts, r, n=12, both=False, cap=True, squash=1):
    rows = []
    for i, p in enumerate(pts):
        a, b = Vector(pts[max(i - 1, 0)]), Vector(pts[min(i + 1, len(pts) - 1)]); d = (b - a).normalized(); s = Vector((0, 1, 0)) if abs(d.y) < .9 else Vector((1, 0, 0)); u = d.cross(s).normalized(); s = u.cross(d)
        R = r[i] if isinstance(r, (list, tuple)) else r
        rows.append([tuple(Vector(p) + s * (R * math.cos(2 * math.pi * j / n)) + u * (R * squash * math.sin(2 * math.pi * j / n))) for j in range(n)])
    V, F = grid(rows, True)
    if cap: F += [list(range(n))[::-1], [len(V) - n + j for j in range(n)]]
    (bag.both if both else bag.faces)(k, V, F)
def lathe(k, prof, cx, cy, cz, seg, out=1, uv=False):   # prof: (radius, distance outwards); about the axle
    rows = [[(cx + r * math.cos(2 * math.pi * j / seg), cy + out * w, cz + r * math.sin(2 * math.pi * j / seg)) for j in range(seg)] for r, w in prof]
    V, F = grid(rows, True); U = None
    if uv: n = len(prof) - 1; U = [[(j / seg, i / n), ((j + 1) / seg, i / n), ((j + 1) / seg, (i + 1) / n), (j / seg, (i + 1) / n)] for i in range(n) for j in range(seg)]
    if out > 0: F = [f[::-1] for f in F]; U = [u[::-1] for u in U] if U else None
    bag.faces(k, V, F, U)
def box(k, x0, x1, y0, y1, z0, z1, both=False):
    V = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    (bag.both if both else bag.faces)(k, V, [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])

# ---------- the front wing: a carbon main plane and two painted flaps from the nose to bowed end plates, with footplates ----------
wing("fwmain", span([(2.965,.0,.128,.30,3,.03,.075), (2.955,.12,.125,.31,4,.04,.08), (2.90,.34,.105,.34,6,.055,.08), (2.80,.54,.118,.33,8,.055,.075), (2.735,.675,.145,.29,9,.04,.07)], 12), True)
wing("flap", span([(2.675,.125,.182,.20,17,.05,.075), (2.65,.30,.155,.23,18,.06,.08), (2.565,.52,.168,.22,18,.06,.08), (2.50,.675,.185,.19,17,.05,.075)], 10), True)
wing("flap", span([(2.505,.13,.262,.17,24,.05,.075), (2.445,.30,.25,.215,27,.07,.08), (2.37,.52,.258,.215,28,.07,.08), (2.33,.675,.262,.185,27,.05,.075)], 10), True)
for y in (.22, .40, .58):        # what holds the flaps
    x = lerp(2.60, 2.44, (y - .22) / .36); bar("carbon", (x, y, .165), (x - .10, y, .30), .05, .014)
tube("carbon", [(2.50,.15,.285), (2.44,.34,.285), (2.35,.62,.30)], .008, 6, True)
def plate(t, u):                 # t back along it, u up it
    x = lerp(2.80, 2.07, t); lo = curve([(.118,), (.09,), (.082,), (.088,), (.11,)], t)[0]; hi = curve([(.150,), (.215,), (.29,), (.345,), (.352,)], t)[0]
    return (x - .05 * u * (1 - t), .672 + .035 * t + .045 * u * u * (.4 + t) , lerp(lo, hi, u))
V, F = solid([[plate(i / 14, j / 5) for j in range(6)] for i in range(15)], lambda p: (p[0], p[1] + .011, p[2])); bag.both("fend", V, F)
def foot(t, u):
    x = lerp(2.70, 2.04, t) - .05 * u; return (x, lerp(.70, .915, u), .082 + .055 * math.sin(math.pi * min(1, u * 1.15)) * (.35 + .65 * t) + .012 * t - .012 * u)
V, F = solid([[foot(i / 10, j / 7) for j in range(8)] for i in range(11)], lambda p: (p[0], p[1], p[2] - .008)); bag.both("carbon", V, F)
wing("carbon", span([(2.52,.70,.205,.27,14,.05,.05), (2.47,.80,.195,.27,15,.05,.05), (2.42,.905,.17,.22,13,.03,.05)], 5), True)   # the dive plane

# ---------- the floor, the boards ahead of the sidepods, the diffuser ----------
edge = [(1.02,.30), (1.0,.47), (.86,.66), (.55,.765), (.0,.785), (-.6,.78), (-1.1,.745), (-1.33,.66), (-1.47,.52)]
E = span(edge, 26)
rows = [[(x, y * f, z) for f, z in ((0,.085), (.6,.085), (.93,.088), (.975,.10), (1,.125))] for x, y in E]
V, F = solid(rows, lambda p: (p[0], p[1], p[2] - (.05 if p[2] < .095 else .012))); bag.both("carbon", V, F)
for i in range(5): x = -.62 - i * .085; bar("carbon", (x, .70, .10), (x - .05, .775, .155), .07, .008)            # edge fences
def board(t, u): return (lerp(1.07, .34, t), lerp(.905, .80, t ** 1.3) - .035 * u * (1 - t), lerp(.075, lerp(.42, .30, t ** 2), u) if t < .55 else lerp(.075, lerp(.36, .20, (t - .55) / .45), u))
V, F = solid([[board(i / 8, j / 5) for j in range(6)] for i in range(9)], lambda p: (p[0], p[1] - .009, p[2])); bag.both("carbon", V, F)
for h, d in ((.135,.0), (.195,.02), (.255,.05)):
    V, F = solid([[(lerp(1.05 - d, .42, i / 6), lerp(lerp(.895, .815, i / 6), lerp(.70, .72, i / 6), j), h + .015 * j) for j in (0, 1)] for i in range(7)], lambda p: (p[0], p[1], p[2] - .008)); bag.both("carbon", V, F)
tube("carbon", [(1.045, .0, .175), (1.045, .45, .165), (1.045, .895, .15)], .011, 8, True)
box("carbon", .55, 1.30, -.11, .11, .055, .075)                                                                  # the bib
def tunnel(t, u): return (lerp(-1.30, -2.10, t), u * lerp(.50, .455, t), .055 + .235 * t ** 1.55)
V, F = solid([[tunnel(i / 10, j / 8) for j in range(9)] for i in range(11)], lambda p: (p[0], p[1], p[2] + .012)); bag.both("carbon", V, F)
for y, h in ((.12,.02), (.25,.03), (.37,.045)):
    V, F = solid([[(lerp(-1.55, -2.10, i / 6), y + .02 * i / 6, lerp(.06 + (.09 + h) * (i / 6) ** 1.3, tunnel(lerp(.31, 1, i / 6), 0)[2], j)) for j in (0, 1)] for i in range(7)], lambda p: (p[0], p[1] + .007, p[2])); bag.both("carbon", V, F)
V, F = solid([[(lerp(-1.32, -2.13, i / 8), lerp(.505, .462, i / 8), lerp(.05 + .07 * (i / 8) ** 1.5, .085 + .235 * (i / 8) ** 1.4, j / 2)) for j in range(3)] for i in range(9)], lambda p: (p[0], p[1] + .009, p[2])); bag.both("carbon", V, F)
wing("carbon", span([(-1.98,.0,.352,.15,20,.05,.07), (-1.98,.20,.35,.15,19,.05,.07), (-2.0,.38,.345,.13,16,.04,.07)], 6), True)   # over the diffuser's lip

# ---------- the rear structure, exhaust and light ----------
rows = [[(x, w * math.copysign(min(1, abs(math.cos(a)) ** .35), math.cos(a)), z + h * math.copysign(min(1, abs(math.sin(a)) ** .35), math.sin(a))) for a in [2 * math.pi * j / 20 for j in range(20)]]
        for x, w, h, z in ((-1.50,.12,.15,.42), (-1.75,.085,.095,.38), (-2.05,.062,.068,.36), (-2.38,.05,.066,.345), (-2.425,.046,.062,.345))]
V, F = grid(rows, True); F += [[len(V) - 20 + j for j in range(20)]]; bag.faces("carbon", V, F)
rows = [[(-2.428, (.018 + r) * math.cos(a), .345 + (.028 + r) * math.sin(a)) for a in [2 * math.pi * j / 24 for j in range(24)]] for r in (0, .018)]
V, F = grid(rows, True); bag.faces("light", V, F)
ex = [(-1.42,0,.545), (-1.7,0,.535), (-2.0,0,.515), (-2.10,0,.508)]
tube("metal", ex, [.05,.052,.055,.055], 20, cap=False); V, F = grid([[(x, r * math.cos(a), z + r * math.sin(a)) for a in [2 * math.pi * j / 20 for j in range(20)]] for x, z, r in ((-2.10,.508,.055), (-2.10,.508,.049), (-1.8,.525,.047))], True); F += [[len(V) - 20 + j for j in range(20)]]
bag.faces("metal", V, [f[::-1] for f in F])
def fairing(t, u): a = math.pi * u; w = lerp(.17, .075, t); return (lerp(-1.40, -1.86, t), w * math.cos(a), lerp(.50, .47, t) + lerp(.17, .085, t) * math.sin(a))      # the bodywork closing round the exhaust
V, F = grid([[fairing(i / 8, j / 12) for j in range(13)] for i in range(9)]); bag.faces("carbon", V, [f[::-1] for f in F])

# ---------- the rear wing: a spooned main plane, two flaps, end plates that turn in under it, twin pylons ----------
wing("rwmain", span([(-1.915,-.58,.812,.31,9,.05,.07), (-1.90,-.36,.79,.32,10,.07,.08), (-1.895,0,.765,.33,11,.08,.085), (-1.90,.36,.79,.32,10,.07,.08), (-1.915,.58,.812,.31,9,.05,.07)], 16))
wing("rwflap", span([(-2.215,-.58,.862,.145,24,.05,.08), (-2.215,0,.832,.16,27,.07,.08), (-2.215,.58,.862,.145,24,.05,.08)], 14))
wing("rwflap", span([(-2.335,-.58,.905,.115,36,.05,.08), (-2.345,0,.895,.12,42,.06,.08), (-2.335,.58,.905,.115,36,.05,.08)], 14))
prof = [(.588,.965), (.590,.86), (.588,.74), (.572,.665), (.515,.575), (.435,.49), (.388,.40), (.380,.27)]
fore = [(-1.865,), (-1.865,), (-1.875,), (-1.90,), (-1.955,), (-1.99,), (-2.01,), (-2.03,)]; aft = [(-2.475,), (-2.465,), (-2.445,), (-2.42,), (-2.37,), (-2.325,), (-2.285,), (-2.22,)]
def endp(t, u): y, z = curve(prof, t); return (lerp(curve(fore, t)[0], curve(aft, t)[0], u) , y, z - .03 * (1 - u) * (1 - min(1, t * 5)))
V, F = solid([[endp(i / 16, j / 5) for j in range(6)] for i in range(17)], lambda p: (p[0], p[1] - .011, p[2])); bag.both("rend", V, F)
V, F = solid([[(endp(t, 1)[0] - .003, endp(t, 1)[1] - w, endp(t, 1)[2]) for w in (.0, .011)] for t in [i / 10 * .36 + .02 for i in range(11)]], lambda p: (p[0] - .003, p[1], p[2])); bag.both("light", V, F)
for y in (.075,):
    V, F = solid([[(curve([(-1.98,), (-2.02,), (-2.02,), (-1.985,)], i / 8)[0] - w, y - .012 * i / 8, lerp(.40, .80, i / 8)) for w in (0, .06, .12)] for i in range(9)], lambda p: (p[0], p[1] + .010, p[2])); bag.both("carbon", V, F)
tube("carbon", [(-1.79,0,.905), (-1.86,0,.915), (-1.98,0,.905), (-2.09,0,.882)], [.012,.036,.034,.010], 14, squash=.8); bar("carbon", (-1.94,0,.80), (-1.93,0,.905), .09, .022, False)   # the flap's actuator

# ---------- wheels ----------
def wheel(cx, cy, w, out, front):
    cz = WHEEL_R; b = w - .03
    half = [(.232, b - .02), (.240, b + .004), (.262, w + .001), (.290, w + .007), (.316, w + .004), (.334, w - .012), (.346, w - .034), (.3525, w - .068), (WHEEL_R, w * .30)]
    lathe("tyre", half + [(r, -y) for r, y in half[::-1]], cx, cy, cz, 60, out)
    lathe("ring", [(.262, w + .0025), (.276, w + .0062), (.290, w + .0085), (.303, w + .0078), (.316, w + .0055)], cx, cy, cz, 60, out, uv=True)
    lip = b - .012
    lathe("rim", [(.234, lip + .004), (.228, lip + .010), (.219, lip + .004), (.214, lip - .012), (.210, lip - .040), (.206, lip - .085), (.2, lip - .10)], cx, cy, cz, 60, out)   # the lip and the dish
    lathe("carbon", [(.205, lip - .10), (.12, lip - .115), (.05, lip - .11), (.0, lip - .11)], cx, cy, cz, 40, out)            # dark behind the spokes
    lathe("rim", [(.062, lip - .085), (.060, lip - .052), (.050, lip - .038), (.034, lip - .034)], cx, cy, cz, 24, out)          # the hub
    lathe("hoop", [(.229, lip + .009), (.222, lip + .0085), (.200, lip - .004), (.172, lip - .012), (.160, lip - .014)], cx, cy, cz, 60, out)   # the ring some teams paint
    lathe("nut", [(.034, lip - .040), (.033, lip - .006), (.026, lip + .002), (.012, lip + .003), (.0, lip + .003)], cx, cy, cz, 16, out)
    for i in range(5):
        for s in (-1, 1):                                            # five pairs of spokes, splaying to the rim
            a0, a1 = 2 * math.pi * i / 5 + s * .20, 2 * math.pi * i / 5 + s * .235; rows = []
            for r, d, h, t in ((.050,.050,.0125,.030), (.10,.058,.0095,.026), (.16,.060,.0095,.022), (.2115,.040,.016,.030)):
                a = lerp(a0, a1, (r - .05) / .16) if r > .06 else 2 * math.pi * i / 5 + s * .30; c, n = Vector((math.cos(a), 0, math.sin(a))), Vector((-math.sin(a), 0, math.cos(a))); o = Vector((cx, cy + out * (lip - d), cz))
                rows.append([tuple(o + c * r + n * (h * p) + Vector((0, out * q * t, 0))) for p, q in ((-1,-.9), (-1,-.1), (-.45,.1), (.45,.1), (1,-.1), (1,-.9))])
            V, F = grid(rows, True); bag.faces("rim", V, F if out < 0 else [f[::-1] for f in F])
    lathe("carbon", [(.226, b - .02), (.21, b + .015), (.14, b + .035), (.0, b + .035)], cx, cy, cz, 40, -out)      # the inboard side: the brake drum
for out in (1, -1): wheel(HUB, out * FRONT, WF, out, True); wheel(-HUB, out * REAR, WR, out, False)
WHEEL_KEYS = ("tyre", "ring", "rim", "hoop", "nut")

# ---------- suspension, brake ducts ----------
up, lo = (1.71,.625,.505), (1.69,.625,.205)
for p, q, w, t in (((2.02,.165,.515), up, .075,.016), ((1.30,.215,.545), up, .085,.016), ((2.00,.165,.335), lo, .08,.016), ((1.26,.225,.315), lo, .085,.016), ((1.93,.17,.455), (1.86,.61,.40), .06,.014), ((1.55,.19,.60), (1.70,.60,.24), .05,.018)): bar("carbon", p, q, w, t)
up, lo = (-1.68,.535,.515), (-1.72,.535,.19)
for p, q, w, t in (((-1.24,.30,.545), up, .08,.017), ((-1.86,.075,.46), up, .08,.017), ((-1.28,.34,.27), lo, .085,.017), ((-1.93,.07,.33), lo, .085,.017), ((-1.92,.07,.40), (-1.88,.53,.36), .055,.014), ((-1.42,.20,.60), (-1.68,.52,.24), .05,.018)): bar("carbon", p, q, w, t)
tube("metal", [(-1.70,.09,.375), (-1.70,.54,.355)], .02, 10, True)
for x, y, s in ((HUB, FRONT - WF, 1), (-HUB, REAR - WR, 1)):          # scoops and vanes inboard of each wheel
    V, F = solid([[(x + .19 - .05 * i, y - .045 - .015 * math.sin(i), lerp(.20, .53, j / 3)) for j in range(4)] for i in range(7)], lambda p: (p[0], p[1] - .010, p[2])); bag.both("carbon", V, F)
    wing("carbon", [(x + .02, y - .16, .30, .22, 8, .04, .05), (x + .02, y - .04, .30, .24, 10, .04, .05)], True); wing("carbon", [(x - .02, y - .13, .40, .20, 10, .04, .05), (x - .02, y - .04, .40, .22, 12, .04, .05)], True)

# ---------- cameras and aerials ----------
tube("cam", [(-.285,-.112,1.095), (-.285,-.10,1.095), (-.285,.10,1.095), (-.285,.112,1.095)], [.012,.026,.026,.012], 12, squash=1.35); bar("carbon", (-.30,0,1.0), (-.29,0,1.09), .10, .034, False)
tube("cam", [(-.335,.10,.945), (-.335,.12,.945), (-.335,.215,.945), (-.335,.23,.945)], [.016,.022,.022,.010], 10, True, squash=1.3)
tube("carbon", [(1.20,0,.67), (1.20,0,.79)], .004, 6); tube("carbon", [(1.17,0,.79), (1.28,0,.79)], .0045, 6); tube("carbon", [(1.36,.05,.655), (1.36,.05,.80)], .002, 5); tube("carbon", [(-.52,.03,1.0), (-.53,.03,1.10)], .002, 5)

# ---------- the body from the Blender file: the engine cover carried back into its fin, the tail fuller ----------
KEEP = ("Chassis, sidepods, halo and nose",)
def smooth(a, b, v): t = min(max((v - a) / (b - a), 0), 1); return t * t * (3 - 2 * t)
dg = bpy.context.evaluated_depsgraph_get(); kept = {}
MATS = {"team", "halo", "nose", "wheelRubber", "helmet", "visor", "wheelCarbon", "wheelGrip", "screen", "wheelHardware", "wheelControls", "mirrors", "mirrorGlass", "number", "carbon"}
DROP = ("Wheel –", "Front-Wing", "Rear-Wing", "Front wing", "Floor –", "Front-Suspension", "Rear-Suspension", "Exhaust", "Rain-Light", "Cameras", "Studio")
new = {}
def take(o):
    e = o.evaluated_get(dg); me = bpy.data.meshes.new_from_object(e, preserve_all_data_layers=True, depsgraph=dg)
    if not me.materials: return
    me.transform(o.matrix_world); uv = me.uv_layers.active; col = me.color_attributes.active_color if me.color_attributes else None
    for p in me.polygons:
        k = me.materials[p.material_index].name if me.materials[p.material_index] else "carbon"; V, F, U, N, C = new.setdefault(k, ([], [], [], [], []))
        o0 = len(V); V += [tuple(me.vertices[i].co) for i in p.vertices]; F.append(list(range(o0, len(V)))); N += [tuple(me.corner_normals[i].vector) for i in p.loop_indices]
        U.append([tuple(uv.data[i].uv) for i in p.loop_indices] if uv else None)
        C.append([tuple(col.data[i if col.domain == "CORNER" else me.loops[i].vertex_index].color) for i in p.loop_indices] if col else None)
floorBulk = "Floor – Carbon.001"
for o in list(bpy.data.objects):
    if o.type not in ("MESH", "CURVE") or o.name.startswith(("Studio",)): continue
    if any(d in o.name for d in DROP) and o.name != floorBulk: continue
    if "Wheel –" in o.name: continue
    take(o)
def reshape(p):
    x, y, z = p
    if x < -1.0: y *= 1 + .28 * smooth(-1.0, -1.6, x) * smooth(.12, .3, z)
    return (x, y, z)
for k in ("team", "halo", "nose"):
    V, F, U, N, C = new[k]; new[k] = ([reshape(p) for p in V], F, U, N, C)
top = [(-.62, 1.0), (-.95, .955), (-1.25, .905), (-1.52, .858), (-1.655, .832)]
V, F = solid([[(x, .0065, z - d) for d in (0, .05, .12, .25)] for x, z in top], lambda p: (p[0], -p[1], p[2])); bag.faces("team", V, F)

# ---------- the race numbers: on top of the nose, read from the front, and on both sides of the fin ----------
new.pop("number", None)
bv = BVHTree.FromPolygons(new["team"][0] + new["nose"][0], new["team"][1] + [[len(new["team"][0]) + i for i in f] for f in new["nose"][1]])
def down(x, y): h = bv.ray_cast(Vector((x, y, 3)), Vector((0, 0, -1))); return h[0].z + .0025
n = 6; at = lambda i, j: (lerp(1.83, 1.63, i / n), lerp(.115, -.115, j / n))
V = [(*at(i, j), down(at(i, j)[0], at(i, j)[1] * .98)) for i in range(n + 1) for j in range(n + 1)]
F = [[i*(n+1)+j, (i+1)*(n+1)+j, (i+1)*(n+1)+j+1, i*(n+1)+j+1] for i in range(n) for j in range(n)]
bag.faces("number", V, F, [[(1 - (v % (n + 1)) / n, .5 + .5 * (v // (n + 1)) / n) for v in f] for f in F])     # the sheet's top half: the nose; its bottom half: the fin
def aside(x, z): h = bv.ray_cast(Vector((x, 2, z)), Vector((0, -1, 0))); return (h[0].y if h[0] is not None and h[0].y > 0 else .006) + .004
m = 6; pts = [(lerp(-1.305, -1.505, i / m), lerp(.775, .89, j / m)) for i in range(m + 1) for j in range(m + 1)]
Q = [[i*(m+1)+j, (i+1)*(m+1)+j, (i+1)*(m+1)+j+1, i*(m+1)+j+1] for i in range(m) for j in range(m)]
for y in (1, -1):      # both sides read forwards
    F = Q if y > 0 else [f[::-1] for f in Q]
    bag.faces("number", [(x, y * aside(x, z), z) for x, z in pts], F, [[((v // (m+1)) / m if y > 0 else 1 - (v // (m+1)) / m, .5 * (v % (m+1)) / m) for v in f] for f in F])

# ---------- the helmet: shell, chin bar, visor with its strip, pivots, crown intakes and the lip at the back ----------
new.pop("helmet", None); new.pop("visor", None)
HC = Vector((-.008, 0, .752)); step = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(max(0, min(1, (v - a) / (b - a))))
def shell(a, e, out=0):      # a: degrees round from the front (+ to the car's left), e: degrees up; how js/cockpit-paint.js places the paint too
    A, E, f = math.radians(a), math.radians(e), abs(a); d = Vector((math.cos(E) * math.cos(A), math.cos(E) * math.sin(A), math.sin(E)))
    rx = .147 if d.x > 0 else .158; r = 1 / ((abs(d.x) / rx) ** 2.25 + (abs(d.y) / .1225) ** 2.25 + (abs(d.z) / (.140 if d.z > 0 else .165)) ** 2.25) ** (1 / 2.25)
    r += .017 * (1 - step(35, 85, f)) * step(8, 22, -e) - .004 * (1 - step(60, 95, f)) * (step(-18, -10, e) - step(24, 32, e))   # the chin bar out, the eyeport in
    r += .013 * step(115, 150, f) * math.exp(-((e - 30) / 8) ** 2)                                                              # the lip at the back
    return HC + d * (r + out)
def low(a): return -47 + 7 * step(60, 120, abs(a)) - 3 * step(130, 180, abs(a))      # the bottom edge
A_, E_ = 72, 30
V = [tuple(shell(-180 + 360 * i / A_, lerp(low(-180 + 360 * i / A_), 90, j / E_))) for i in range(A_) for j in range(E_ + 1)]
bag.faces("helmet", V, [[i*(E_+1)+j, ((i+1) % A_)*(E_+1)+j, ((i+1) % A_)*(E_+1)+j+1, i*(E_+1)+j+1] for i in range(A_) for j in range(E_)])
V = [tuple(shell(-180 + 360 * i / A_, low(-180 + 360 * i / A_), o)) for i in range(A_) for o in (.002, -.012)]
V = [(x, y, z - (.004 if k % 2 == 0 else .001)) for k, (x, y, z) in enumerate(V)]
bag.faces("wheelRubber", [tuple(shell(-180 + 360 * i / A_, low(-180 + 360 * i / A_), .001)) for i in range(A_)] + V[0::2] + V[1::2], [[i, A_ + i, A_ + (i+1) % A_, (i+1) % A_] for i in range(A_)] + [[A_ + i, 2*A_ + i, 2*A_ + (i+1) % A_, A_ + (i+1) % A_] for i in range(A_)])   # its rubber edge
def port(k, m, n, wide, tall, out):      # a patch over the eyeport, narrowing to the pivots
    V = [tuple(shell(lerp(-wide, wide, i / m), lerp(-13 - tall + 13 * step(40, 88, abs(lerp(-wide, wide, i / m))), 28 + tall - 9 * step(45, 88, abs(lerp(-wide, wide, i / m))), j / n), out * (1 if 0 < j < n and 0 < i < m else .3))) for i in range(m + 1) for j in range(n + 1)]
    bag.faces(k, V, [[i*(n+1)+j, (i+1)*(n+1)+j, (i+1)*(n+1)+j+1, i*(n+1)+j+1] for i in range(m) for j in range(n)])
port("wheelRubber", 36, 8, 86, 2.2, .0045); port("visor", 40, 12, 84, 0, .0085)
for y in (1, -1):      # the visor's pivots
    c = shell(82 * y, 9, .006); nrm = (c - HC).normalized(); u = nrm.cross(Vector((0, 0, 1))).normalized(); w = nrm.cross(u)
    V = [tuple(c + (u * math.cos(q) + w * math.sin(q)) * r + nrm * h) for r, h in ((.019, -.004), (.019, .004), (.012, .007), (0, .007)) for q in [k / 16 * 2 * math.pi for k in range(16)]]
    bag.faces("carbon", V, [[l*16+k, l*16+(k+1) % 16, (l+1)*16+(k+1) % 16, (l+1)*16+k] for l in range(3) for k in range(16)])
for a in (-26, 0, 26):      # the intakes on the crown
    e0, e1 = 60, 74; V = [tuple(shell(a + da, e, h)) for e, h in ((e0, .010), (e1, .003)) for da in (-9, 9)] + [tuple(shell(a + da, e, -.002)) for e in (e0, e1) for da in (-9, 9)]
    bag.faces("carbon", V, [[0, 1, 3, 2], [0, 4, 5, 1], [0, 2, 6, 4], [1, 5, 7, 3], [2, 3, 7, 6]])
import json as _j; _j.dump({"v": [list(p) for p in new["team"][0] + new["nose"][0]] + [list(p) for p in bag.m["team"][0]], "f": new["team"][1] + [[len(new["team"][0]) + i for i in f] for f in new["nose"][1]] + [[len(new["team"][0]) + len(new["nose"][0]) + i for i in f] for f in bag.m["team"][1]]}, open(os.environ.get("BODY", os.devnull), "w"))   # (for build-liveries.py)

# ---------- write one object per material, shaded where the car shades itself ----------
for o in list(bpy.data.objects):
    if o.name != "steeringPivot": bpy.data.objects.remove(o, do_unlink=True)
allV, allF = [], []
for src in (new, bag.m):
    for k, d in src.items():
        if k in ("mirrorGlass", "screen", "number", "ring"): continue
        o = len(allV); allV += d[0]; allF += [[o + i for i in f] for f in d[1]]
o = len(allV); allV += [(-6,-6,0), (6,-6,0), (6,6,0), (-6,6,0)]; allF.append([o, o+1, o+2, o+3])
tree = BVHTree.FromPolygons(allV, allF); random.seed(4)
RAYS = []
for i in range(40): z = (i + .5) / 40; a = i * 2.399963; r = math.sqrt(1 - z*z); RAYS.append(Vector((r * math.cos(a), r * math.sin(a), z)))
def ao(p, n):
    p, n = Vector(p), Vector(n).normalized(); t = n.orthogonal().normalized(); b = n.cross(t); open_, tot = 0, 0; s = p + n * .004
    for r in RAYS:
        w = r.z; tot += w; h = tree.ray_cast(s, t * r.x + b * r.y + n * r.z, .7)
        open_ += w if h[0] is None else w * min(1, h[3] / .7) ** 1.4 * .75
    return open_ / tot
AO = {"team", "nose", "halo", "mirrors", "carbon", "fend", "rend", "fwmain", "flap", "rwmain", "rwflap", "hoop", "rim", "tyre", "nut", "metal", "cam", "wheelRubber", "helmet"}
names = sorted(set(new) | set(bag.m)); total = 0
for k in names:
    me = bpy.data.meshes.new(k); V, F, U, N, C = [], [], [], [], []
    if k in new: v, f, u, n, c = new[k]; V += v; F += f; U += u; N += n; C += c
    if k in bag.m:
        v, f, u = bag.m[k]; o = len(V); V2 = list(v)
        tmp = bpy.data.meshes.new("t"); tmp.from_pydata(V2, [], f); bm = bmesh.new(); bm.from_mesh(tmp); bmesh.ops.recalc_face_normals(bm, faces=bm.faces) if k not in ("ring", "metal", "number") else None; bm.to_mesh(tmp); bm.free()
        for p in tmp.polygons: p.use_smooth = True
        tmp.set_sharp_from_angle(angle=math.radians(38 if k != "tyre" else 60))
        for p, uu in zip(tmp.polygons, u):
            o0 = len(V); V += [tuple(tmp.vertices[i].co) for i in p.vertices]; F.append(list(range(o0, len(V)))); N += [tuple(tmp.corner_normals[i].vector) for i in p.loop_indices]; U.append(uu); C.append(None)
    me.from_pydata(V, [], F); me.update()
    if any(U): 
        l = me.uv_layers.new(name="UVMap")
        for p, uu in zip(me.polygons, U):
            if uu: 
                for i, t in zip(p.loop_indices, uu): l.data[i].uv = t
    elif k == "carbon":            # the weave: flat onto each face from the side it faces most
        l = me.uv_layers.new(name="UVMap")
        for p in me.polygons:
            a = max(range(3), key=lambda i: abs(p.normal[i])); i1, i2 = [(1,2), (0,2), (0,1)][a]
            for i in p.loop_indices: q = me.vertices[me.loops[i].vertex_index].co; l.data[i].uv = (q[i1], q[i2])
    if k in AO or any(C):
        ca = me.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER"); me.color_attributes.active_color = ca; memo = {}
        for p, cc in zip(me.polygons, C):
            for j, i in enumerate(p.loop_indices):
                if cc: ca.data[i].color = cc[j]; continue
                q = V[me.loops[i].vertex_index]; n = N[me.loops[i].vertex_index]; key = tuple(round(c, 3) for c in q) + tuple(round(c, 1) for c in n)
                if key not in memo: memo[key] = ao(q, n)
                s = memo[key]; s = .22 + .78 * s; ca.data[i].color = (s, s, s, 1)
    for p in me.polygons: p.use_smooth = True
    me.normals_split_custom_set([N[me.loops[i].vertex_index] for i in range(len(me.loops))])
    ob = bpy.data.objects.new(k, me); bpy.context.scene.collection.objects.link(ob); mt = bpy.data.materials.get(k) or bpy.data.materials.new(k); me.materials.clear(); me.materials.append(mt)
    bm = bmesh.new(); bm.from_mesh(me); bm.free(); t = sum(len(p.vertices) - 2 for p in me.polygons); total += t; print(k.ljust(14), t, "tris")
print("total", total)
for m in bpy.data.materials: m.use_backface_culling = False
bpy.ops.object.select_all(action="DESELECT")
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_apply=False, export_yup=True, export_normals=True, export_texcoords=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_materials="EXPORT", export_cameras=False, export_lights=False, export_animations=False, export_extras=False)

# ---------- packed: 16-bit places, 8-bit normals and shades (KHR_mesh_quantization, which three.js reads as it is) ----------
import json, struct, numpy as np
raw = open(OUT, "rb").read(); L = struct.unpack("<I", raw[12:16])[0]; g = json.loads(raw[20:20 + L]); B = raw[28 + L:]
def read(i):
    a = g["accessors"][i]; v = g["bufferViews"][a["bufferView"]]; t = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}[a["componentType"]]; n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
    x = np.frombuffer(B, t, a["count"] * n, v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(a["count"], n)
    return x.astype(np.float64) / (np.iinfo(t).max if a.get("normalized") else 1) if t != np.uint32 and i not in idx else x
idx = {p["indices"] for m in g["meshes"] for p in m["primitives"]}
out, views, accs = bytearray(), [], []
def put(x, ctype, kind, norm=False, target=34962, mm=False):
    x = np.ascontiguousarray(x); w = x.dtype.itemsize * (x.shape[1] if x.ndim > 1 else 1); pad = (4 - w % 4) % 4 if target == 34962 else 0
    if pad: x = np.pad(x, ((0, 0), (0, pad // x.dtype.itemsize)))
    while len(out) % 4: out.append(0)
    views.append({"buffer": 0, "byteOffset": len(out), "byteLength": x.nbytes, "target": target, **({"byteStride": w + pad} if target == 34962 else {})}); out.extend(x.tobytes())
    n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[kind]; a = {"bufferView": len(views) - 1, "componentType": ctype, "count": len(x), "type": kind}
    if norm: a["normalized"] = True
    if mm: a["min"], a["max"] = [int(v) for v in x[:, :n].min(0)], [int(v) for v in x[:, :n].max(0)]
    accs.append(a); return len(accs) - 1
S = 3.2                                       # every part in the same box, so they still meet
for m in g["meshes"]:
    for p in m["primitives"]:
        at = p["attributes"]; I = read(p["indices"]).ravel().astype(np.int64)
        cols = {"POSITION": np.round(read(at["POSITION"]) / S * 32767).astype(np.int16), "NORMAL": np.round(read(at["NORMAL"]) * 127).astype(np.int8)}
        if "TEXCOORD_0" in at: cols["TEXCOORD_0"] = read(at["TEXCOORD_0"]).astype(np.float32)
        if "COLOR_0" in at: cols["COLOR_0"] = np.round(np.clip(read(at["COLOR_0"]), 0, 1) * 255).astype(np.uint8)
        key = np.concatenate([np.round(c * 1e4).astype(np.int64) if c.dtype == np.float32 else c.astype(np.int64) // (6 if k == "COLOR_0" else 1) for k, c in cols.items()], 1)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); I = inv.ravel()[I]; q = {}
        q["POSITION"] = put(cols["POSITION"][first], 5122, "VEC3", True, mm=True); q["NORMAL"] = put(cols["NORMAL"][first], 5120, "VEC3", True)
        if "TEXCOORD_0" in cols: q["TEXCOORD_0"] = put(cols["TEXCOORD_0"][first], 5126, "VEC2")
        if "COLOR_0" in cols: q["COLOR_0"] = put(cols["COLOR_0"][first], 5121, "VEC4", True)
        p["attributes"] = q; big = len(first) > 65535; p["indices"] = put(I.astype(np.uint32 if big else np.uint16), 5125 if big else 5123, "SCALAR", target=34963)
for n in g["nodes"]:
    if "mesh" in n: n["scale"] = [S, S, S]
for im in g.get("images", []):
    v = g["bufferViews"][im["bufferView"]]; d = B[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]
    while len(out) % 4: out.append(0)
    views.append({"buffer": 0, "byteOffset": len(out), "byteLength": len(d)}); out.extend(d); im["bufferView"] = len(views) - 1
while len(out) % 4: out.append(0)
g["bufferViews"], g["accessors"], g["buffers"] = views, accs, [{"byteLength": len(out)}]
for k in ("extensionsUsed", "extensionsRequired"): g[k] = sorted(set(g.get(k, [])) | {"KHR_mesh_quantization"})
J = json.dumps(g, separators=(",", ":")).encode(); J += b" " * (-len(J) % 4)
open(OUT, "wb").write(struct.pack("<4sII", b"glTF", 2, 28 + len(J) + len(out)) + struct.pack("<I4s", len(J), b"JSON") + J + struct.pack("<I4s", len(out), b"BIN\0") + bytes(out))
print("wrote", OUT, os.path.getsize(OUT))
