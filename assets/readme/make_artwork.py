"""Draw the animated README artwork from computed flights.

Run from the repository root:  python assets/readme/make_artwork.py
Needs numpy, scipy, pillow, contourpy, fonttools and brotli, plus
`npm install` in web/ for the typeface.

Every path is integrated here from the same equations as the app. The probes
move at the speed they really have: fast near a body, slow at the turns.
"""

import base64
import io
import json
import sys
from pathlib import Path

import contourpy
import numpy as np
from fontTools import subset
from PIL import Image
from scipy.integrate import solve_ivp

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT))
sys.dont_write_bytecode = True
import physics  # noqa: E402

MU = physics.mass_ratio(1.0, 0.0123)
KM = 384400.0
MONTH = 27.3217
UNIT = MONTH / (2 * np.pi)
MS = KM * 1000 / (UNIT * 86400)
POINTS = {k: np.array([float(a), float(b)]) for k, (a, b) in physics.all_lagrange_points(MU).items()}
EARTH, MOON = -MU, 1 - MU
SCALE = 8  # bodies are drawn this much larger, as in the app
R_EARTH, R_MOON = 6371 / KM * SCALE, 1737 / KM * SCALE
BLUE, WHITE, SOFT, QUIET = "#8fc0f5", "#ffffff", "#c0c0bc", "#92928e"


# ---- Flights ---------------------------------------------------------------


def motion(_t, s):
    x, y, z, vx, vy, vz = s
    a = (1 - MU) / ((x + MU) ** 2 + y * y + z * z) ** 1.5
    b = MU / ((x - 1 + MU) ** 2 + y * y + z * z) ** 1.5
    return [vx, vy, vz, 2 * vy + x - a * (x + MU) - b * (x - 1 + MU), -2 * vx + y - (a + b) * y, -(a + b) * z]


def fly(start, days, n=1200, first=0.0):
    def far(_t, s):
        return np.hypot(s[0], s[1]) - 3

    far.terminal = True
    sol = solve_ivp(motion, (0, days / UNIT), start, method="DOP853", rtol=1e-11, atol=1e-13,
                    dense_output=True, events=far)
    t = np.linspace(first / UNIT, sol.t[-1], n)
    return t * UNIT, sol.sol(t)[:3].T


def push(point, speed, toward):
    a = np.radians(toward)
    x, y = POINTS[point]
    return [x, y, 0, speed / MS * np.cos(a), speed / MS * np.sin(a), 0]


def field(x, y):
    r1 = np.maximum(np.hypot(x + MU, y), 1e-4)
    r2 = np.maximum(np.hypot(x - 1 + MU, y), 1e-4)
    return 2 * ((1 - MU) / r1 + MU / r2) + x * x + y * y


# ---- Drawing ---------------------------------------------------------------


def d_of(p, close=False):
    return "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in p) + ("Z" if close else "")


def fmt(v):
    return ";".join(f"{x:.4f}".rstrip("0").rstrip(".") or "0" for x in v)


class Clock:
    """One loop of an animation: a pause, the flight, then a hold on the last frame."""

    def __init__(self, seconds, start=0.03, end=0.88):
        self.seconds, self.start, self.end = seconds, start, end

    def keys(self, p, frames=70):
        length = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
        done = length / length[-1]
        i = np.linspace(0, len(p) - 1, frames)
        share = np.interp(i, np.arange(len(p)), done)
        times = self.start + np.linspace(0, 1, frames) * (self.end - self.start)
        return np.concatenate([[0], times, [1]]), np.concatenate([[0], share, [1]])

    def attrs(self, times):
        return f'dur="{self.seconds}s" repeatCount="indefinite" keyTimes="{fmt(times)}"'

    def trail(self, p, color, width, ghost=0.22, extra=""):
        """A faint whole path, and a bright one that grows behind the probe."""
        t, k = self.keys(p)
        d = d_of(p)
        out = f'<path d="{d}" fill="none" stroke="{color}" stroke-opacity="{ghost}" stroke-width="{width * 0.6:.1f}"/>' if ghost else ""
        return out + (
            f'<path d="{d}" pathLength="1" stroke-dasharray="1 1" fill="none" stroke="{color}" stroke-width="{width}" '
            f'stroke-linejoin="round" {extra}><animate class="m" attributeName="stroke-dashoffset" '
            f'values="{fmt(1 - k)}" {self.attrs(t)}/></path>')

    def probe(self, p, color=WHITE, r=7, hollow=False):
        t, k = self.keys(p)
        fill = "#000" if hollow else color
        ring = f'stroke="{color}" stroke-width="2.6"' if hollow else 'stroke="#000" stroke-width="2.6"'
        return (
            f'<circle r="{r}" fill="{fill}" {ring}><animateMotion path="{d_of(p)}" calcMode="linear" '
            f'keyPoints="{fmt(k)}" {self.attrs(t)}/></circle>')

    def when(self, a, b):
        """Show something between two moments of the flight, given as shares of it."""
        s, e = (self.start + x * (self.end - self.start) for x in (a, b))
        times, values = [0], [1 if a <= 0 else 0]
        if a > 0:
            times.append(s), values.append(1)
        if b < 1:
            times.append(e), values.append(0)
        return (f'<animate attributeName="opacity" calcMode="discrete" values="{fmt(values)}" '
                f'dur="{self.seconds}s" repeatCount="indefinite" keyTimes="{fmt(times)}"/>')

    def curtain(self, w, h):
        """Fade out and in again, so the loop never jumps."""
        return (f'<rect width="{w}" height="{h}" rx="22" fill="#000" opacity="0"><animate attributeName="opacity" '
                f'values="1;0;0;1" keyTimes="0;.025;.965;1" dur="{self.seconds}s" repeatCount="indefinite"/></rect>')


def text(x, y, s, size=22, weight=500, color=WHITE, anchor="start", inner="", spacing=None):
    track = spacing if spacing is not None else (-0.028 * size if size >= 30 else 0)
    s = s.replace("&", "&amp;")
    more = f'opacity="0"' if inner else ""
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" font-weight="{weight}" fill="{color}" '
            f'text-anchor="{anchor}" letter-spacing="{track:.2f}" {more}>{s}{inner}</text>')


def name(x, y, s, size=19, anchor="middle"):
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" font-weight="600" fill="#fff" stroke="#000" '
            f'stroke-width="4" paint-order="stroke" stroke-linejoin="round" text-anchor="{anchor}">{s}</text>')


def cross(x, y, s="", dx=12, dy=6):
    mark = f'<path d="M{x - 6:.1f} {y:.1f}h12M{x:.1f} {y - 6:.1f}v12" stroke="#fff" stroke-width="1.8"/>'
    return mark + (name(x + dx, y + dy, s, anchor="start") if s else "")


def sky(w, h, n, seed=4):
    rng = np.random.default_rng(seed)
    dots = ""
    for _ in range(n):
        b = min(1, 0.05 / (rng.random() ** 0.8 + 0.05))
        dots += f'<circle cx="{rng.uniform(8, w - 8):.0f}" cy="{rng.uniform(8, h - 8):.0f}" r="{0.6 + b:.1f}" fill-opacity="{0.22 + 0.7 * b:.2f}"/>'
    return f'<g fill="#fff">{dots}</g>'


def globe(body, size, sun, centre_lon=0, centre_lat=8):
    """Render a lit globe from the app's own surface pictures."""
    n = size * 2
    y, x = np.mgrid[0:n, 0:n]
    pad = 1.12 if body == "earth" else 1.02
    u, v = ((x + 0.5) / n * 2 - 1) * pad, -((y + 0.5) / n * 2 - 1) * pad
    r = np.hypot(u, v)
    w = np.sqrt(np.clip(1 - r * r, 0, 1))
    la = np.radians(centre_lat)
    up, out = v * np.cos(la) + w * np.sin(la), w * np.cos(la) - v * np.sin(la)
    lat, lon = np.arcsin(np.clip(up, -1, 1)), np.arctan2(u, out) + np.radians(centre_lon)

    def look(file):
        im = np.asarray(Image.open(ROOT / f"web/public/textures/{file}.webp").convert("RGB"), float) / 255
        row = np.clip(((np.pi / 2 - lat) / np.pi * im.shape[0]).astype(int), 0, im.shape[0] - 1)
        col = ((lon / (2 * np.pi) + 0.5) * im.shape[1]).astype(int) % im.shape[1]
        return im[row, col]

    s = np.array(sun, float)
    s /= np.linalg.norm(s)
    normal = np.stack([u, v, w], -1)
    light = normal @ s
    if body == "moon":
        bump = look("moon-normal") * 2 - 1
        bent = normal + 1.5 * (bump[..., :1] * np.array([1, 0, 0]) + bump[..., 1:2] * np.array([0, 1, 0]))
        bent /= np.linalg.norm(bent, axis=-1, keepdims=True)
        day = np.clip(bent @ s, 0, 1) * np.clip(light * 9 + 0.4, 0, 1)
        colour = look("moon") ** 2.2 * (0.62 * day / (day + w + 1e-3) * 1.55 + 0.38 * day)[..., None] * 1.5 + 0.0004
    else:
        cloud = look("clouds")[..., :1]
        day = np.clip((light + 0.1) / 0.32, 0, 1) * (0.18 + 0.82 * np.clip(light, 0, 1))
        colour = (look("earth") ** 2.2 * 1.5 * (1 - cloud) + cloud * 0.93) * day[..., None]
        lit = np.clip((light + 0.22) / 0.64, 0, 1)
        air = (1 - w) ** 3.2 * 0.72 * lit
        colour = colour * (1 - air[..., None]) + np.array([0.20, 0.44, 0.92]) * (0.25 + 0.85 * lit)[..., None] * air[..., None]
        halo = np.where(r > 1, np.exp(-(r - 1) * 40), 0) * lit
        colour = np.where(r[..., None] > 1, np.array([0.2, 0.45, 1.0]), colour + 0.0006)
    colour = np.clip(colour, 0, 1) ** (1 / 2.2)
    alpha = np.clip((1 - r) * n / 2 / pad + 0.5, 0, 1)
    if body == "earth":
        alpha = np.maximum(alpha, halo * 0.75 * np.clip((pad - r) / 0.06, 0, 1))
    im = Image.fromarray((np.dstack([colour, alpha]) * 255).astype(np.uint8), "RGBA").resize((size, size), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=86, method=6)
    return base64.b64encode(buf.getvalue()).decode(), pad


def place(image, x, y, r):
    data, pad = image
    r *= pad
    return f'<image x="{x - r:.1f}" y="{y - r:.1f}" width="{2 * r:.1f}" height="{2 * r:.1f}" href="data:image/webp;base64,{data}"/>'


def typeface(used):
    path = ROOT / "web/node_modules/@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2"
    options = subset.Options(flavor="woff2", layout_features=["kern", "liga", "tnum"])
    font = subset.load_font(str(path), options)
    cut = subset.Subsetter(options)
    cut.populate(text=used)
    cut.subset(font)
    buf = io.BytesIO()
    subset.save_font(font, buf, options)
    return base64.b64encode(buf.getvalue()).decode()


def write(file, w, h, title, body, clock=None, panel=True):
    import re

    used = "".join(sorted(set("".join(re.findall(r">([^<]+)<", body)).replace("&amp;", "&")))) + " "
    back = f'<rect width="{w}" height="{h}" rx="22" fill="#000"/>' if panel else ""
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" role="img" aria-label="{title}"><title>{title}</title>'
        f'<style>@font-face{{font-family:H;src:url(data:font/woff2;base64,{typeface(used)}) format("woff2");font-weight:100 900}}'
        'text{font-family:H,"Hanken Grotesk","Helvetica Neue",Arial,sans-serif;font-variant-numeric:tabular-nums}</style>'
        f'<defs><clipPath id="p"><rect width="{w}" height="{h}" rx="22"/></clipPath></defs>'
        f'{back}<g clip-path="url(#p)">{body}{clock.curtain(w, h) if clock and panel else ""}</g></svg>'
    )
    (HERE / file).write_text(svg)
    print(f"{file:18} {len(svg) // 1024} KB")


class View:
    """A perspective camera, described the way the app does it."""

    def __init__(self, eye, target, focal, cx, cy):
        self.eye = np.array(eye, float)
        f = np.array(target, float) - self.eye
        self.f = f / np.linalg.norm(f)
        self.r = np.cross(self.f, [0, 0, 1])
        self.r /= np.linalg.norm(self.r)
        self.u = np.cross(self.r, self.f)
        self.focal, self.cx, self.cy = focal, cx, cy

    def __call__(self, p):
        q = np.atleast_2d(np.asarray(p, float)) - self.eye
        z = q @ self.f
        return np.column_stack([self.cx + self.focal * (q @ self.r) / z, self.cy - self.focal * (q @ self.u) / z])

    def size(self, p, r):
        return self.focal * r / float((np.asarray(p) - self.eye) @ self.f)


# ---- Pictures --------------------------------------------------------------


def hero():
    w, h = 1200, 640
    orbit = json.loads((ROOT / "web/src/relay-orbit.json").read_text())
    start = [orbit["x"], 0, orbit["z"], 0, orbit["vy"], 0]
    lap = orbit["lapDays"]
    first, last = 8.0, 18.6
    lt, lp = fly(start, lap, 400)
    off_start = [start[0] + 10 / KM, *start[1:]]
    dt, dp = fly(off_start, last, 1000, first)
    plan = np.column_stack([np.interp(dt % lap, lt, lp[:, c]) for c in range(3)])
    off = np.linalg.norm(dp - plan, axis=1) * KM
    view = View([MOON + 176000 / KM, -66000 / KM, 30000 / KM], [MOON + 19000 / KM, -9600 / KM, 5600 / KM], 930, 415, 285)
    c = Clock(20, 0.04, 0.9)
    e, m = view([EARTH, 0, 0])[0], view([MOON, 0, 0])[0]
    re_, rm = view.size([EARTH, 0, 0], R_EARTH), view.size([MOON, 0, 0], R_MOON)
    sun = (-0.86, 0.2, 0.42)
    b = sky(w, h, 210)
    b += place(globe("earth", 380, sun, 40, 12), *e, re_) + place(globe("moon", 300, sun, 165, 5), *m, rm)
    b += f'<path d="{d_of(view(lp), True)}" fill="none" stroke="#fff" stroke-width="2.8"/>'
    b += c.trail(view(dp), BLUE, 2.8, 0)
    b += c.probe(view(plan), WHITE, 5.5, True) + c.probe(view(dp), BLUE, 7.5)
    b += name(e[0], e[1] + re_ + 28, "Earth") + name(m[0], m[1] + rm + 28, "Moon")
    b += cross(*view([POINTS["L2"][0], 0, 0])[0], "L2")
    x = 812
    b += text(x, 126, "Celestia", 74, 700)
    b += text(x, 172, "Fly a probe through the gravity", 23.5, 500, SOFT) + text(x, 204, "of the Earth and Moon.", 23.5, 500, SOFT)
    b += text(x, 316, "Ten kilometres off", 33, 600) + text(x, 354, "at the start.", 33, 600)
    days = [d for d in range(int(first), int(np.ceil(last)))]
    for d in days:
        a, z = (d - first) / (last - first), (d + 1 - first) / (last - first)
        v = np.interp(d + 0.0, dt, off)
        v = f"{round(v, -1):,.0f}" if v < 10000 else f"{round(v, -2):,.0f}"
        b += text(x, 392, f"{v} km by day {d}.", 33, 600, BLUE, inner=c.when(max(a, 0), min(z, 1)))
    x0, x1, y = 56, w - 56, h - 62
    ends = np.log10(np.maximum(off, 10) / 10)
    curve = np.column_stack([np.linspace(x0, x1, len(off)), y - 6 - 46 * ends / ends.max()])[np.linspace(0, len(off) - 1, 100).astype(int)]
    b += f'<rect y="{h - 136}" width="{w}" height="136" fill="#000"/><path d="M0 {h - 136}H{w}" stroke="#2a2a29"/>'
    b += f'<path d="{d_of(curve)}L{x1} {y}L{x0} {y}Z" fill="{BLUE}" fill-opacity=".15"/><path d="{d_of(curve)}" fill="none" stroke="{BLUE}" stroke-width="2"/>'
    b += f'<path d="M{x0} {y}H{x1}" stroke="#7c7c78"/>' + text(x0, y + 34, "Distance from the plan, log scale", 19, 500, QUIET)
    b += text(x1, y + 34, "A real computed orbit", 19, 500, QUIET, "end")
    head = f'values="{x0} 0;{x0} 0;{x1} 0;{x1} 0" keyTimes="0;{c.start};{c.end};1" dur="{c.seconds}s" repeatCount="indefinite"'
    b += f'<g><path d="M0 {y - 60}V{y}" stroke="#fff" stroke-width="2.2"/><circle cy="{y}" r="8.5" fill="#fff"/><animateTransform attributeName="transform" type="translate" {head}/></g>'
    write("hero.svg", w, h, "Celestia. A probe ten kilometres off its planned loop behind the Moon drifts tens of thousands of kilometres away.", b, c)


LEVELS = [0, 2.9925, field(*POINTS["L3"]), 3.05, 3.1, field(*POINTS["L2"]), field(*POINTS["L1"]), 3.42, 4, 5.4, 9, 1e9]
GROUND = ["#4a7197", "#3f6286", "#345271", "#2a425b", "#223446", "#2f3f45", "#33302e", "#453528", "#5c4027", "#774d28", "#93602f"]


class Map:
    """The energy field from straight above."""

    def __init__(self, cx, cy, scale, reach=1.62, x0=0.0):
        self.cx, self.cy, self.k, self.x0 = cx, cy, scale, x0
        a = np.linspace(-reach, reach, 360)
        gx, gy = np.meshgrid(a, a)
        self.g = contourpy.contour_generator(gx, gy, field(gx, gy), fill_type="OuterOffset")

    def __call__(self, p):
        p = np.atleast_2d(p)
        return np.column_stack([self.cx + (p[:, 0] - self.x0) * self.k, self.cy - p[:, 1] * self.k])

    def region(self, lo, hi):
        d = ""
        for pts, off in zip(*self.g.filled(lo, hi)):
            for i in range(len(off) - 1):
                ring = self(pts[off[i]:off[i + 1]])
                keep = [ring[0]]
                for q in ring[1:]:
                    if np.abs(q - keep[-1]).sum() > 2.4:
                        keep.append(q)
                if len(keep) > 3:
                    d += d_of(keep, True)
        return d

    def ground(self, uid):
        r = 1.52 * self.k
        cx, cy = self(np.array([0.0, 0.0]))[0]
        out = (f'<defs><radialGradient id="f{uid}" gradientUnits="userSpaceOnUse" cx="{cx:.0f}" cy="{cy:.0f}" r="{r:.0f}">'
               '<stop offset=".7" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'
               f'<mask id="m{uid}"><circle cx="{cx:.0f}" cy="{cy:.0f}" r="{r:.0f}" fill="url(#f{uid})"/></mask>'
               '<pattern id="h" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
               '<rect width="9" height="9" fill="#000" fill-opacity=".55"/><path d="M0 0V9" stroke="#fff" stroke-opacity=".34" stroke-width="2.4"/></pattern></defs>')
        bands = "".join(f'<path d="{self.region(a, b)}" fill="{c}"/>' for a, b, c in zip(LEVELS, LEVELS[1:], GROUND))
        return out + f'<g mask="url(#m{uid})" fill-rule="evenodd" stroke="#fff" stroke-opacity=".1">{bands}</g>'

    def shut(self, energy):
        return f'<path d="{self.region(0, energy)}" fill="url(#h)" fill-rule="evenodd" stroke="#fff" stroke-width="2.6"/>'


def wall():
    w, h = 1200, 640
    s = push("L1", 170, -120)
    _, p = fly(s, 75, 1000)
    m = Map(400, 320, 262)
    c = Clock(22, 0.03, 0.9)
    path = m(p[:, :2])
    b = m.ground("w") + m.shut(field(*POINTS["L1"]) - (170 / MS) ** 2)
    sun = (0.5, -0.75, 0.45)
    b += f'<path d="{d_of(path)}" pathLength="1" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="1"/>'
    b += c.trail(path, WHITE, 2.6, 0.2)
    b += place(globe("earth", 200, sun, 78, 60), *m([EARTH, 0])[0], R_EARTH * m.k) + place(globe("moon", 90, sun, 0, 80), *m([MOON, 0])[0], R_MOON * m.k)
    for k in ("L2", "L3", "L4", "L5"):
        b += cross(*m(POINTS[k])[0], k)
    b += cross(*m(POINTS["L1"])[0]) + name(m(POINTS["L1"])[0][0] - 10, m(POINTS["L1"])[0][1] - 14, "L1", anchor="end")
    b += c.probe(path, WHITE, 7.5)
    x = 826
    b += text(x, 214, "Every point", 38, 600) + text(x, 257, "of the star", 38, 600) + text(x, 300, "touches a wall.", 38, 600)
    for i, line in enumerate(("The hatched ground needs", "more energy than this", "probe has. It climbs to the", "edge, almost stops, and", "falls back toward Earth.")):
        b += text(x, 350 + i * 29, line, 21.5, 450, "#d9d9d5")
    for i, g in enumerate(GROUND):
        b += f'<rect x="{x + i * 28}" y="502" width="28.5" height="14" fill="{g}"/>'
    b += text(x, 544, "High ground", 18, 500, SOFT) + text(x + 308, 544, "Low ground", 18, 500, SOFT, "end")
    write("wall.svg", w, h, "The energy map from above. A probe pushed off L1 draws a star whose points touch the edge of the closed region.", b, c)


def launch():
    w, h = 1200, 640
    toward = 62
    speeds = [0, 60, 100, 130, 150, 170]
    base = field(*POINTS["L3"])
    m = Map(430, 320, 236, x0=-0.1)
    c = Clock(18, 0.02, 0.92)
    b = m.ground("l")
    a = np.radians(toward)
    o = m(POINTS["L3"])[0]
    pull = 0.42  # share of the loop spent pulling
    edges = np.linspace(0.02, pull, len(speeds) + 1)
    back = np.array([-np.cos(a), np.sin(a)])
    hands = [o + back * 118 * v / speeds[-1] for v in speeds]
    x = 846
    for i, v in enumerate(speeds):
        lo, hi = edges[i], edges[i + 1] if i < len(speeds) - 1 else 1
        show = c.when(0 if i == 0 else lo, hi)
        energy = base - (v / MS) ** 2
        inner = m.shut(energy) if energy > field(*POINTS["L4"]) + 1e-5 else ""
        if v:
            _, p = fly(push("L3", v, toward), 90, 420)
            inner += f'<path d="{d_of(m(p[:, :2]))}" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.6"/>'
        b += f'<g opacity="0">{inner}{show}</g>'
        b += text(x, 398, f"{v} m/s", 62, 600, BLUE, inner=show)
    for k in ("L2", "L4", "L5"):
        b += cross(*m(POINTS[k])[0], k)
    sun = (-0.8, 0.3, 0.5)
    b += place(globe("earth", 180, sun, 78, 60), *m([EARTH, 0])[0], R_EARTH * m.k) + place(globe("moon", 80, sun, 0, 80), *m([MOON, 0])[0], R_MOON * m.k)
    b += cross(*o) + name(o[0] - 12, o[1] - 14, "L3", anchor="end")

    _, p = fly(push("L3", speeds[-1], toward), 90, 900)
    run = Clock(18, c.start + pull * (c.end - c.start) + 0.01, 0.92)
    path = m(p[:, :2])
    b += run.trail(path, WHITE, 2.8, 0)
    mid = [c.start + (edges[i] + edges[i + 1]) / 2 * (c.end - c.start) for i in range(len(speeds))]
    times = [0, *mid, run.start, min(run.start + 0.008, 1), 1]
    along = [hands[0], *hands, hands[-1], o, o]
    tr = ";".join(f"{q[0]:.1f} {q[1]:.1f}" for q in along)
    gone = f'<animate attributeName="opacity" calcMode="discrete" values="1;0" keyTimes="0;{run.start + 0.008:.4f}" dur="18s" repeatCount="indefinite"/>'
    move = f'keyTimes="{fmt(times)}" dur="18s" repeatCount="indefinite"'
    b += (f'<g>{gone}<line x1="{o[0]:.1f}" y1="{o[1]:.1f}" x2="{o[0]:.1f}" y2="{o[1]:.1f}" stroke="{BLUE}" stroke-width="3" stroke-linecap="round">'
          f'<animate attributeName="x2" values="{fmt([q[0] for q in along])}" {move}/><animate attributeName="y2" values="{fmt([q[1] for q in along])}" {move}/></line>'
          f'<g><circle r="15" fill="none" stroke="#fff" stroke-width="2.4"/><circle r="12.5" fill="#000"/><circle r="9" fill="#fff"/><animateTransform attributeName="transform" type="translate" values="{tr}" {move}/></g></g>')
    b += f'<g opacity="0">{run.probe(path, WHITE, 7.5)}<animate attributeName="opacity" calcMode="discrete" values="0;1" keyTimes="0;{run.start:.4f}" dur="18s" repeatCount="indefinite"/></g>'
    b += text(x, 188, "Pull back.", 44, 600) + text(x, 238, "Let go.", 44, 600)
    for i, line in enumerate(("The harder you pull, the", "less ground stays closed.", "At 160 m/s from L3,", "nothing is.")):
        b += text(x, 448 + i * 29, line, 21.5, 450, "#d9d9d5")
    write("launch.svg", w, h, "Pulling a probe back from L3. The closed region shrinks as the push grows, then the probe flies.", b, c)


def frames():
    w, h = 1200, 560
    _, p = fly(push("L1", 170, -120), 75, 1000)
    days = np.linspace(0, 75, 1000)
    c = Clock(20, 0.03, 0.92)
    b = sky(w, h, 130, 9)
    cy, k = 236, 172
    sun = (-0.75, 0.25, 0.55)
    earth, moon = globe("earth", 110, sun, 78, 15), globe("moon", 56, sun, 0, 10)
    tilt = View([2.3, -1.5, 1.6], [0.1, 0, 0], 480, 206, cy)
    flat = tilt(p)
    b += c.trail(flat, WHITE, 2.4) + place(earth, *tilt([EARTH, 0, 0])[0], tilt.size([EARTH, 0, 0], R_EARTH)) + place(moon, *tilt([MOON, 0, 0])[0], tilt.size([MOON, 0, 0], R_MOON)) + c.probe(flat, WHITE, 6.5)
    top = np.column_stack([600 + p[:, 0] * k, cy - p[:, 1] * k])
    b += c.trail(top, WHITE, 2.4) + place(earth, 600 + EARTH * k, cy, R_EARTH * k) + place(moon, 600 + MOON * k, cy, R_MOON * k) + c.probe(top, WHITE, 6.5)
    a = 2 * np.pi * days / MONTH
    sx, sy = p[:, 0] * np.cos(a) - p[:, 1] * np.sin(a), p[:, 0] * np.sin(a) + p[:, 1] * np.cos(a)
    star = np.column_stack([994 + sx * k, cy - sy * k])
    ring = f'<circle cx="994" cy="{cy}" r="{MOON * k:.1f}" fill="none" stroke="#fff" stroke-opacity=".2" stroke-dasharray="2 6"/>'
    turns = 360 * 75 / MONTH
    spin = (f'<animateTransform attributeName="transform" type="rotate" values="0 994 {cy};0 994 {cy};{-turns:.1f} 994 {cy};{-turns:.1f} 994 {cy}" '
            f'keyTimes="0;{c.start};{c.end};1" dur="{c.seconds}s" repeatCount="indefinite"/>')
    b += ring + c.trail(star, WHITE, 1.3) + place(earth, 994, cy, R_EARTH * k)
    b += f'<g>{spin}<circle cx="{994 + MOON * k:.1f}" cy="{cy}" r="{R_MOON * k:.1f}" fill="#b9b8b3"/></g>' + c.probe(star, WHITE, 6.5)
    for x, t, s in ((206, "Whole system", "A star, seen from the side"), (600, "From above", "Turning with the Moon"), (994, "Fixed to the stars", "The same flight, not turning")):
        b += text(x, 484, t, 27, 600, WHITE, "middle") + text(x, 516, s, 20, 450, SOFT, "middle")
    write("frames.svg", w, h, "One flight drawn three ways: tilted, from above, and in a frame fixed to the stars.", b, c)


def five():
    w, h = 1200, 430
    c = Clock(16, 0.03, 0.9)
    b = ""
    k, cy = 86, 150
    says = {}
    for i, n in enumerate(POINTS):
        days = 120
        t, p = fly(push(n, 10, 180), days, 900)
        away = np.hypot(p[:, 0] - POINTS[n][0], p[:, 1] - POINTS[n][1]) * KM
        lost = away > 100000
        says[n] = f"Lost by day {int(np.ceil(t[np.argmax(lost)]))}" if lost.any() else f"Within {np.ceil(away.max() / 1000) * 1000:,.0f} km"
        cx = 126 + i * 237
        q = np.column_stack([cx + p[:, 0] * k, cy - p[:, 1] * k])
        colour = WHITE if lost.any() else BLUE
        b += f'<circle cx="{cx}" cy="{cy}" r="{k}" fill="none" stroke="#fff" stroke-opacity=".16"/>'
        b += f'<circle cx="{cx + EARTH * k:.1f}" cy="{cy}" r="7" fill="#5b8fc7"/><circle cx="{cx + MOON * k:.1f}" cy="{cy}" r="3.6" fill="#b9b8b3"/>'
        b += c.trail(q, colour, 2.2, 0.16) + c.probe(q, colour, 5.5)
        b += text(cx, 322, n, 34, 600, WHITE, "middle") + text(cx, 356, says[n], 20.5, 500, colour if colour == BLUE else SOFT, "middle")
    b += text(w / 2, 404, "The same 10 m/s push toward Earth, from each balance point, for 120 days", 20, 450, QUIET, "middle")
    print("  five:", says)
    write("points.svg", w, h, "The same small push from all five Lagrange points. Probes at L1, L2 and L3 are lost. Those at L4 and L5 keep circling.", b, c)


def architecture():
    w, h = 1200, 600
    b = ""

    def box(x, y, bw, head, sub, on=False):
        return (f'<rect x="{x}" y="{y}" width="{bw}" height="84" rx="13" fill="{"#fff" if on else "#171716"}"/>'
                + text(x + 20, y + 37, head, 20, 600, "#000" if on else WHITE) + text(x + 20, y + 63, sub, 15.5, 450, "#3c3c3a" if on else SOFT))

    def flow(x0, y0, x1, y1, wait, color=WHITE, dash=False):
        d = f"M{x0} {y0}L{x1} {y1}"
        style = 'stroke-dasharray="3 7"' if dash else ""
        return (f'<path d="{d}" stroke="#5c5c59" stroke-width="2" {style}/><circle r="5" fill="{color}" opacity="0">'
                f'<animateMotion path="{d}" dur="4.8s" begin="{wait}s" repeatCount="indefinite" keyPoints="0;1;1" keyTimes="0;.22;1" calcMode="linear"/>'
                f'<animate attributeName="opacity" values="1;1;0;0" keyTimes="0;.2;.23;1" dur="4.8s" begin="{wait}s" repeatCount="indefinite"/></circle>')

    cols, bw = [48, 338, 628, 918], 234
    b += text(48, 64, "The 3D app", 30, 600) + text(1152, 64, "Runs in your browser", 20, 450, SOFT, "end")
    row = [("Launch or pick a flight", "launch.ts, missions.ts"), ("Orbit engine", "physics/cr3bp.ts"), ("Live 3D scene", "scene/, three.js"), ("Film and share", "film.ts, links.ts")]
    for i, ((a, s), x) in enumerate(zip(row, cols)):
        b += box(x, 92, bw, a, s, i == 1)
        if i:
            b += flow(cols[i - 1] + bw, 134, x, 134, 0.9 * (i - 1))
    b += flow(cols[1] + bw / 2, 424, cols[1] + bw / 2, 176, 2.9, BLUE, True)
    b += text(cols[1] + bw / 2 + 24, 292, "REBOUND flights check the browser engine", 21, 600, BLUE)
    b += text(cols[1] + bw / 2 + 24, 321, "npm test compares the two on every change", 19, 450, SOFT)
    b += text(48, 392, "The lab", 30, 600) + text(1152, 392, "Runs on a Python server", 20, 450, SOFT, "end")
    row = [("Choose two bodies", "app.py, Streamlit"), ("Physics and REBOUND", "physics.py, rebound_sim.py"), ("Rotating frame", "frames.py, NumPy"), ("Plots and video", "viz.py, manim_viz.py")]
    for i, ((a, s), x) in enumerate(zip(row, cols)):
        b += box(x, 424, bw, a, s, i == 1)
        if i:
            b += flow(cols[i - 1] + bw, 466, x, 466, 0.45 + 0.9 * (i - 1))
    b += text(48, 556, "Both solve the same equations. Neither one draws a path it did not compute.", 20, 450, QUIET)
    write("architecture.svg", w, h, "Architecture: a browser app with its own orbit engine, and a Python lab whose REBOUND flights check that engine.", b)


def divider():
    d = "M40 22C300 22 420 8 600 8S900 22 1160 22"
    b = (f'<defs><linearGradient id="g"><stop stop-color="#8a8a86" stop-opacity="0"/><stop offset=".5" stop-color="#8a8a86"/><stop offset="1" stop-color="#8a8a86" stop-opacity="0"/></linearGradient></defs>'
         f'<path d="{d}" fill="none" stroke="url(#g)" stroke-width="1.6"/>'
         f'<circle r="4.5" fill="#5b9be0" opacity="0"><animateMotion path="{d}" dur="9s" repeatCount="indefinite" calcMode="spline" keyTimes="0;1" keySplines=".45 .1 .55 .9"/>'
         '<animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.18;.82;1" dur="9s" repeatCount="indefinite"/></circle>')
    write("divider.svg", 1200, 32, "", b, panel=False)


def emblem():
    w, h = 1200, 420
    cx, cy, k = 330, 210, 150
    sun = (-0.75, 0.25, 0.55)
    b = sky(w, h, 130, 21)
    _, p = fly(push("L4", 20, 60), 82, 700)
    q = np.column_stack([p[:, 0] * k, -p[:, 1] * k])
    c = Clock(36, 0.0, 1.0)
    inner = f'<circle r="{MOON * k:.1f}" fill="none" stroke="#fff" stroke-opacity=".22"/>'
    l4, l5 = POINTS["L4"] * [k, -k], POINTS["L5"] * [k, -k]
    inner += f'<path d="M{EARTH * k:.1f} 0L{l4[0]:.1f} {l4[1]:.1f}L{MOON * k:.1f} 0L{l5[0]:.1f} {l5[1]:.1f}Z" fill="none" stroke="#fff" stroke-opacity=".16"/>'
    inner += "".join(cross(v[0] * k, -v[1] * k) for v in POINTS.values())
    inner += f'<circle cx="{MOON * k:.1f}" r="{R_MOON * k:.1f}" fill="#c9c8c3"/>' + c.probe(q, BLUE, 6.5)
    b += place(globe("earth", 140, sun, 78, 15), cx, cy, R_EARTH * k)
    b += f'<g transform="translate({cx} {cy})"><g>{inner}<animateTransform attributeName="transform" type="rotate" from="0" to="-1080" dur="36s" repeatCount="indefinite"/></g></g>'
    b += text(596, 196, "Celestia", 76, 700)
    b += text(600, 246, "Explore the balance. Disturb it.", 27, 500, SOFT) + text(600, 281, "See what happens.", 27, 500, SOFT)
    write("emblem.svg", w, h, "Celestia. A probe circles L4 as the whole system turns.", b)


if __name__ == "__main__":
    for draw in (hero, wall, launch, frames, five, architecture, divider, emblem):
        draw()
