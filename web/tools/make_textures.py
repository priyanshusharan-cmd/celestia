"""Bake the Earth and Moon surfaces into web/public/textures.

Run from web/:  python tools/make_textures.py
Needs numpy and pillow, plus `npm install` for the coastline data.

Coastlines are real (Natural Earth, through the world-atlas package). Land
colour comes from latitude and the main dry, wet and icy regions. The Moon's
seas and rayed craters sit at their real coordinates; smaller craters and the
clouds are generated.
"""

import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

WEB = Path(__file__).resolve().parents[1]
OUT = WEB / "public/textures"
W, H = 2048, 1024


# numpy built on Apple's Accelerate raises false floating-point warnings for `@`.
np.seterr(divide="ignore", over="ignore", invalid="ignore")


def grid():
    lon = (np.arange(W, dtype=np.float32) + 0.5) / W * 2 * np.pi - np.pi
    lat = np.pi / 2 - (np.arange(H, dtype=np.float32) + 0.5) / H * np.pi
    return np.meshgrid(lon, lat)


def sphere(lon, lat):
    c = np.cos(lat)
    return np.stack([c * np.cos(lon), c * np.sin(lon), np.sin(lat)], -1)


def noise(p, seed, freq):
    rng = np.random.default_rng(seed)
    values = rng.random(4096, dtype=np.float32)
    perm = rng.permutation(4096)
    q = p * freq
    i = np.floor(q).astype(np.int32)
    f = q - i
    f = f * f * (3 - 2 * f)
    total = np.zeros(p.shape[:-1], np.float32)
    for dx in (0, 1):
        ax = perm[(i[..., 0] + dx) & 4095]
        wx = f[..., 0] if dx else 1 - f[..., 0]
        for dy in (0, 1):
            ay = perm[(ax + i[..., 1] + dy) & 4095]
            wy = wx * (f[..., 1] if dy else 1 - f[..., 1])
            for dz in (0, 1):
                w = wy * (f[..., 2] if dz else 1 - f[..., 2])
                total += values[perm[(ay + i[..., 2] + dz) & 4095]] * w
    return total


def fbm(p, seed, freq, octaves):
    total, amp, norm = 0, 0.5, 0
    for k in range(octaves):
        total = total + amp * noise(p, seed + k, freq * 2**k)
        norm += amp
        amp *= 0.5
    return total / norm


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def save(name, rgb, quality=88):
    data = np.clip(rgb * 255 + 0.5, 0, 255).astype(np.uint8)
    full = Image.fromarray(data)
    full.save(OUT / name, quality=quality, method=6)
    # A light copy that shows first. Large screens then swap in the full one.
    small = full.resize((W // 2, H // 2), Image.LANCZOS)
    small.save(OUT / "small" / name, quality=quality - 14, method=6)


def land_mask():
    topo = json.loads((WEB / "node_modules/world-atlas/land-50m.json").read_text())
    sx, sy = topo["transform"]["scale"]
    tx, ty = topo["transform"]["translate"]
    arcs = []
    for arc in topo["arcs"]:
        pts = np.cumsum(np.array(arc), axis=0)
        arcs.append(np.column_stack([pts[:, 0] * sx + tx, pts[:, 1] * sy + ty]))
    s = 2
    img = Image.new("L", (W * s, H * s), 0)
    draw = ImageDraw.Draw(img)

    def ring(ids, fill):
        parts = [arcs[i] if i >= 0 else arcs[~i][::-1] for i in ids]
        pts = np.concatenate([p if n == 0 else p[1:] for n, p in enumerate(parts)])
        # Shapes that cross the date line jump by 360 degrees. Follow them
        # round instead, and draw a copy on each side of the map.
        x = np.degrees(np.unwrap(np.radians(pts[:, 0])))
        y = (90 - pts[:, 1]) / 180 * H * s
        for turn in (-360, 0, 360):
            px = (x + turn + 180) / 360 * W * s
            draw.polygon(list(zip(px.tolist(), y.tolist())), fill=fill)

    for geom in topo["objects"]["land"]["geometries"]:
        polys = geom["arcs"] if geom["type"] == "MultiPolygon" else [geom["arcs"]]
        for poly in polys:
            ring(poly[0], 255)
            for hole in poly[1:]:
                ring(hole, 0)
    draw.rectangle([0, H * s * (180 - 6) / 180, W * s, H * s], fill=255)
    full = img.resize((W, H), Image.LANCZOS)
    shelf = full.filter(ImageFilter.GaussianBlur(9))
    return np.asarray(full, np.float32) / 255, np.asarray(shelf, np.float32) / 255


def blobs(lon, lat, spots):
    lon, lat = np.degrees(lon), np.degrees(lat)
    total = np.zeros_like(lon)
    for x, y, rx, ry in spots:
        dx = (lon - x + 180) % 360 - 180
        total = np.maximum(total, np.exp(-((dx / rx) ** 2 + ((lat - y) / ry) ** 2)))
    return total


DRY = [
    (8, 23, 26, 8), (28, 23, 12, 8), (47, 23, 11, 8), (59, 32, 11, 7), (71, 27, 6, 5),
    (62, 42, 12, 5), (84, 39, 9, 4), (103, 42, 14, 5), (131, -25, 15, 7), (20, -24, 7, 7),
    (-69, -24, 3, 8), (-69, -45, 4, 7), (-111, 34, 9, 8), (-103, 27, 5, 5), (45, 7, 6, 6),
]
WET = [
    (-62, -4, 15, 10), (-50, -22, 7, 8), (22, 0, 11, 6), (-4, 7, 14, 3), (112, 1, 20, 8),
    (143, -5, 9, 4), (100, 17, 8, 8), (92, 25, 6, 4), (77, 12, 4, 7), (113, 27, 9, 7),
    (-83, 36, 10, 8), (-88, 15, 7, 5), (12, 49, 18, 7), (138, 37, 5, 6), (48, -18, 3, 7),
    (-124, 47, 4, 8), (172, -42, 5, 5), (147, -37, 4, 4),
]


def earth_surface():
    lon, lat = grid()
    p = sphere(lon, lat)
    land, shelf = land_mask()
    rough = fbm(p, 10, 6, 6)
    fine = fbm(p, 40, 28, 4)
    deg = np.abs(np.degrees(lat))
    dry = np.clip(blobs(lon, lat, DRY) * 1.35 + (rough - 0.5) * 0.7, 0, 1)
    wet = np.clip(blobs(lon, lat, WET) * 1.4 + (rough - 0.5) * 0.5, 0, 1)

    def mix(a, b, t):
        return a + (b - a) * t[..., None]

    # Colours below are linear light.
    plain = mix(np.array([0.155, 0.140, 0.062]), np.array([0.060, 0.082, 0.034]), smooth(28, 52, deg))
    ground = mix(plain, np.array([0.028, 0.056, 0.020]), wet)
    ground = mix(ground, np.array([0.400, 0.275, 0.150]), dry * (1 - 0.75 * wet))
    ground = mix(ground, np.array([0.150, 0.138, 0.112]), smooth(60, 71, deg + (rough - 0.5) * 14))
    ground = ground * (0.72 + 0.56 * fine)[..., None]
    ice = np.maximum(
        blobs(lon, lat, [(-41, 74, 24, 12), (-43, 65, 9, 7)]) * 1.5,
        smooth(-62, -69, np.degrees(lat) + (rough - 0.5) * 6),
    )
    ice = smooth(0.42, 0.62, ice + (rough - 0.5) * 0.35)
    ground = mix(ground, np.array([0.76, 0.80, 0.85]), ice)

    sea = mix(np.array([0.0075, 0.026, 0.078]), np.array([0.017, 0.070, 0.125]), smooth(0.02, 0.7, shelf))
    sea = mix(sea, np.array([0.70, 0.76, 0.82]), smooth(77, 84, np.degrees(lat) + (rough - 0.5) * 16))
    colour = mix(sea, ground, land)
    save("earth.webp", np.clip(colour, 0, 1) ** (1 / 2.2), 90)


def earth_clouds():
    lon, lat = grid()
    p = sphere(lon, lat)
    warp = np.stack([fbm(p, 200 + 20 * i, 2.1, 4) - 0.5 for i in range(3)], -1)
    q = (p + warp * 0.62) * np.array([1.0, 1.0, 1.75], np.float32)
    big = fbm(q, 300, 2.7, 7)
    wisps = fbm(q * 1.4 + 5 + warp, 340, 7.5, 5)
    d = np.degrees(lat)
    belt = (
        0.075 * np.exp(-(((d - 6) / 8) ** 2))
        + 0.07 * np.exp(-(((np.abs(d) - 52) / 15) ** 2))
        - 0.065 * np.exp(-(((np.abs(d) - 23) / 9) ** 2))
    )
    fine = fbm(q * 1.1 + 9 + warp * 2, 360, 21, 4)
    thick = smooth(0.47, 0.80, big + belt + (fine - 0.5) * 0.10)
    thin = smooth(0.48, 0.86, wisps + belt + (fine - 0.5) * 0.16)
    cover = 1 - (1 - thick * (0.62 + 0.62 * fine)) * (1 - 0.55 * thin)
    save("clouds.webp", np.clip(cover, 0, 1), 86)


# lon, lat, radius in degrees, darkness
SEAS = [
    (-16, 34, 18, 1.0), (18, 28, 11, 1.0), (30, 8, 13, 1.0), (59, 17, 7.5, 1.0), (51, -7, 12, 0.9),
    (35, -15, 5.5, 0.9), (-16, -20, 11, 0.85), (-39, -24, 6.5, 0.95), (-23, -10, 8, 0.8),
    (-54, 20, 19, 0.95), (-48, 2, 12, 0.85), (-60, 42, 12, 0.7), (0, 56, 9, 0.7), (-28, 57, 9, 0.65),
    (28, 56, 8, 0.6), (4, 13, 4.5, 0.8), (-32, 7, 8, 0.75), (87, 13, 6, 0.55), (86, -2, 5, 0.5),
    (-93, -19, 5, 0.6), (148, 27, 5, 0.75), (164, -34, 5, 0.6), (129, -20, 3.2, 0.75), (-170, -52, 22, 0.32),
]
RAYED = [(-11, -43, 1.5, 34, 1.0), (-20, 10, 1.6, 15, 0.75), (-38, 8, 0.8, 9, 0.6), (-47, 24, 0.9, 7, 0.8),
         (61, -9, 1.6, 9, 0.4), (103, 36, 0.8, 26, 0.8), (-113.5, 18.4, 1.05, 14, 0.7), (-10, 73.5, 0.8, 12, 0.5)]


def moon():
    lon, lat = grid()
    p = sphere(lon, lat)
    edge = (fbm(p, 500, 3.2, 6) - 0.5) * 1.7 + (fbm(p, 510, 9, 4) - 0.5) * 0.5
    sea = np.zeros((H, W), np.float32)
    for x, y, r, dark in SEAS:
        c = sphere(np.radians(x), np.radians(y))
        away = np.degrees(np.arccos(np.clip(p @ c, -1, 1)))
        sea = np.maximum(sea, dark * smooth(1.18, 0.86, away / r + edge * 0.85))

    height = (fbm(p, 520, 4, 7) - 0.5) * 0.05 * (1 - 0.8 * np.clip(sea * 1.2, 0, 1))
    bright = np.zeros((H, W), np.float32)
    rng = np.random.default_rng(12)
    lat1, lon1 = lat[:, 0], lon[0]
    count = 5200
    centres = rng.normal(size=(count, 3))
    centres /= np.linalg.norm(centres, axis=1, keepdims=True)
    radii = np.minimum(0.105, 0.0042 / rng.random(count) ** 0.62)
    order = np.argsort(-radii)
    for c, r in zip(centres[order], radii[order]):
        clat, clon = np.arcsin(c[2]), np.arctan2(c[1], c[0])
        reach = 2.1 * r
        rows = np.nonzero(np.abs(lat1 - clat) < reach)[0]
        spread = reach / max(0.02, np.cos(min(np.pi / 2, abs(clat) + reach)))
        dlon = np.abs((lon1 - clon + np.pi) % (2 * np.pi) - np.pi)
        cols = np.nonzero(dlon < spread)[0] if spread < np.pi else np.arange(W)
        if not len(rows) or not len(cols):
            continue
        cell = np.ix_(rows, cols)
        a = np.arccos(np.clip(p[cell] @ c.astype(np.float32), -1, 1)) / r
        flooded = sea[cell].max() if r < 0.012 else sea[rows[len(rows) // 2], cols[len(cols) // 2]]
        keep = 1 - 0.86 * min(1, flooded * 1.25)
        depth = 0.30 if r < 0.03 else 0.30 * (0.03 / r) ** 0.55
        bowl = np.where(a < 1, np.maximum(a**2, 0.16) * 1.0 - 0.82, 0.18 * np.exp(-(a - 1) * 3.4))
        height[cell] += np.where(a < 2.1, bowl * r * depth * keep, 0)
        if rng.random() < 0.05:
            bright[cell] = np.maximum(bright[cell], 0.35 * np.exp(-np.maximum(a - 0.8, 0) * 2.2) * (a < 2.1))

    for x, y, r, length, power in RAYED:
        c = sphere(np.radians(x), np.radians(y))
        away = np.degrees(np.arccos(np.clip(p @ c, -1, 1)))
        north = np.array([0, 0, 1.0]) - c * c[2]
        north /= np.linalg.norm(north)
        east = np.cross(north, c)
        bearing = np.arctan2(p @ east, p @ north)
        ring = np.stack([np.cos(bearing), np.sin(bearing), np.full_like(bearing, x)], -1)
        streak = smooth(0.52, 0.78, noise(ring, 700 + int(abs(x)), 5.5) * 0.6 + noise(ring, 720 + int(abs(x)), 15) * 0.4)
        ray = streak * np.exp(-away / (length * 0.55)) * (0.55 + 0.9 * fbm(p, 740, 22, 3))
        bright = np.maximum(bright, power * np.maximum(ray, np.exp(-((away / (r * 2.6)) ** 2))))

    tone = 0.60 + (fbm(p, 560, 3, 5) - 0.5) * 0.20 + (fbm(p, 580, 34, 3) - 0.5) * 0.13
    tone = tone * (1 - 0.50 * np.clip(sea, 0, 1)) + 0.30 * bright
    colour = tone[..., None] * np.array([1.0, 0.982, 0.955])
    save("moon.webp", np.clip(colour, 0, 1), 90)

    cos = np.maximum(np.cos(lat), 0.05)
    east = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * 2 * np.pi / W) / cos
    south = np.gradient(height, axis=0) / (np.pi / H)
    n = np.stack([-east, south, np.full_like(east, 1.0)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    save("moon-normal.webp", n * 0.5 + 0.5, 92)


if __name__ == "__main__":
    (OUT / "small").mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(3) as pool:
        for job in [pool.submit(f) for f in (earth_surface, earth_clouds, moon)]:
            job.result()
    for f in sorted(OUT.rglob("*.webp")):
        print(f.relative_to(OUT), f.stat().st_size // 1024, "KB")
