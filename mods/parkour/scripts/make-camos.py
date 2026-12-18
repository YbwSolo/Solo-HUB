# Knife camos made here, from nothing but numbers: noise, a little geometry and colour ramps.
# No picture is read. Each one has its own seed, so a run gives the same files again.
#
#   python3 scripts/make-camos.py public/camos            every camo
#   python3 scripts/make-camos.py public/camos julia      only the named ones
#
# The names and order for the menu are in MADE at the foot; public/camos/camos.json lists them.
import os
import sys
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
from scipy.special import erf

N = 1024
OUT = 512
Y, X = np.mgrid[0:N, 0:N].astype(np.float32)
FX = np.fft.fftfreq(N) * N
KX, KY = np.meshgrid(FX, FX)


def raw(seed, k0, ax=1.0, ay=1.0):
    """Smooth noise that tiles; k0 is how many features cross the square."""
    spec = np.fft.fft2(np.random.default_rng(seed).standard_normal((N, N)))
    f = np.real(np.fft.ifft2(spec * np.exp(-((KX / (k0 * ax)) ** 2 + (KY / (k0 * ay)) ** 2))))
    return (f - f.mean()) / f.std()


def even(f):
    """Any field to 0..1 with every value as common as any other, so a threshold is an area."""
    f = (f - f.mean()) / f.std()
    return (0.5 + 0.5 * erf(f / np.sqrt(2))).astype(np.float32)


def field(seed, k0, ax=1.0, ay=1.0):
    return even(raw(seed, k0, ax, ay))


def fbm(seed, k0, octaves=4, gain=0.5):
    return even(sum(raw(seed + i * 17, k0 * 2 ** i) * gain ** i for i in range(octaves)))


def sample(img, dx=0, dy=0):
    return ndimage.map_coordinates(img, [(Y + dy) % N, (X + dx) % N], order=1, mode='grid-wrap')


def warped(seed, k0, amount, octaves=4, twice=True):
    a = fbm(seed, k0, octaves)
    wx, wy = (fbm(seed + 101, k0, 3) - 0.5) * amount, (fbm(seed + 202, k0, 3) - 0.5) * amount
    b = sample(a, wx, wy)
    return sample(a, wx + (b - 0.5) * amount, wy + (sample(a, wy, wx) - 0.5) * amount) if twice else b


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def tri(x):
    return 1 - np.abs(2 * (x % 1) - 1)


def ramp(v, stops):
    xs = [s[0] for s in stops]
    return np.stack([np.interp(v, xs, [s[1][c] for s in stops]) for c in range(3)], -1).astype(np.float32)


def hexc(h):
    return ((h >> 16) & 255, (h >> 8) & 255, h & 255)


def mix(a, b, t):
    return a + (b - a) * t[..., None]


def flat(colour):
    return np.broadcast_to(np.array(colour, np.float32), (N, N, 3)).copy()


def glitter(seed, power=7.0):
    """Grains two pixels wide here, one in the finished file."""
    g = np.random.default_rng(seed).random((N // 2, N // 2), dtype=np.float32) ** power
    return np.kron(g, np.ones((2, 2), np.float32))


def stars(seed, count, reach=22, core=1.6):
    """Points with a four-armed glint, wrapped at the edges."""
    r = np.random.default_rng(seed)
    pts = np.zeros((N, N), np.float32)
    pts[r.integers(0, N, count), r.integers(0, N, count)] = r.random(count) ** 2.5 + 0.08
    d = np.minimum(np.arange(N), N - np.arange(N)).astype(np.float32)
    dy, dx = np.meshgrid(d, d, indexing='ij')
    k = np.exp(-(dx ** 2 + dy ** 2) / (2 * core ** 2)) + 0.5 * np.exp(-dx / reach * 4) * (dy < 1.5) + 0.5 * np.exp(-dy / reach * 4) * (dx < 1.5)
    return np.clip(np.real(np.fft.ifft2(np.fft.fft2(pts) * np.fft.fft2(k))), 0, None).astype(np.float32)


def cells(seed, count, warp=0.0):
    """Nearest and second-nearest distance to scattered points (tiling), and which point."""
    r = np.random.default_rng(seed)
    p = r.random((count, 2))
    tiled = np.concatenate([p + (i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)])
    x, y = X / N, Y / N
    if warp:
        x = x + (fbm(seed + 9, 4, 3) - 0.5) * warp
        y = y + (fbm(seed + 10, 4, 3) - 0.5) * warp
    d, i = cKDTree(tiled).query(np.stack([x.ravel() % 1, y.ravel() % 1], -1), k=2, workers=2)
    return d[:, 0].reshape(N, N).astype(np.float32), d[:, 1].reshape(N, N).astype(np.float32), (i[:, 0] % count).reshape(N, N), p


def polar(cx=0.5, cy=0.5):
    x, y = X / N - cx, Y / N - cy
    return np.hypot(x, y), np.arctan2(y, x) / (2 * np.pi)


# --- the kinds ---------------------------------------------------------------------------------

def leopard(seed, ground, centre, ring, fur=False, sparkle=0.0, grid=8):
    """Rosettes: one to a cell, each a broken ring round a darker middle; the small ones are plain spots."""
    r = np.random.default_rng(seed)
    g = grid
    pts = (np.stack(np.meshgrid(np.arange(g), np.arange(g)), -1).reshape(-1, 2) + 0.5 + (r.random((g * g, 2)) - 0.5) * 0.5) / g
    x = (X / N + (fbm(seed + 9, 4, 3) - 0.5) * 0.05) % 1
    y = (Y / N + (fbm(seed + 10, 4, 3) - 0.5) * 0.05) % 1
    tiled = np.concatenate([pts + (i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)])
    d, i = cKDTree(tiled).query(np.stack([x.ravel(), y.ravel()], -1), k=2, workers=2)
    d1, d2, who = d[:, 0].reshape(N, N), d[:, 1].reshape(N, N), (i[:, 0] % (g * g)).reshape(N, N)
    dx, dy = ((x - pts[who, 0] + 0.5) % 1) - 0.5, ((y - pts[who, 1] + 0.5) % 1) - 0.5
    size = (0.7 + 0.42 * r.random(g * g))[who]
    arcs = r.integers(2, 4, g * g)[who]
    turn = (r.random(g * g) * 6.283)[who]
    streak = field(seed + 4, 70, 1.0, 0.06)
    t = d1 * g / 0.4 * (0.8 + 0.4 * field(seed + 3, 14)) / size
    if fur:
        t = t + (streak - 0.5) * 0.36
    gap = ss(-0.62, -0.4, np.sin(np.arctan2(dy, dx) * arcs + turn) + (field(seed + 5, 12) - 0.5) * 0.5)
    small = size < 0.77
    band = np.where(small, 1 - ss(0.5, 0.6, t), ss(0.5, 0.58, t) * (1 - ss(0.94, 1.04, t)) * gap)
    middle = np.where(small, 0, 1 - ss(0.5, 0.6, t))
    img = ramp(fbm(seed + 6, 3, 3), ground)
    img = mix(img, flat(centre), middle * 0.9)
    if fur:
        img *= (0.7 + 0.6 * streak)[..., None]
    img = mix(img, flat(ring), band)
    if sparkle:
        img = img * (0.6 + sparkle * 1.6 * glitter(seed + 7))[..., None] + (stars(seed + 8, 260, 16, 1.2) * 150 * sparkle)[..., None]
    return img


def chrome(seed, stops, k=2.0, bands=3.4, warp=200, slope=0.5):
    h = warped(seed, k, warp, 3, twice=False)
    gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)), (np.roll(h, -1, 0) - np.roll(h, 1, 0))
    s = slope / max(gx.std(), 1e-6)
    nx, ny = gx * s, gy * s
    nz = 1 / np.sqrt(1 + nx * nx + ny * ny)
    nx, ny = nx * nz, ny * nz
    e = 0.5 + 0.5 * np.sin(bands * (ny * 1.35 + nx * 0.55) + h * 7.0)
    img = ramp(e, stops)
    spec = np.clip(nx * -0.42 + ny * -0.5 + nz * 0.76, 0, 1) ** 38
    return img + (spec * 235)[..., None]


def marble(seed, stops, k=2.4, turns=5.0, warp=250):
    return ramp(tri(warped(seed, k, warp) * turns), stops)


def ink(seed, ground, line, k=2.2, turns=10.0, width=0.1, glow=0.24):
    a = warped(seed, k, 300) * turns
    d = np.abs((a % 1) - 0.5)
    weight = 0.62 + 0.38 * field(seed + 7, 5)
    v = (1 - ss(width * 0.5, width, d)) + 0.45 * np.exp(-(d / glow) ** 2)
    return mix(flat(ground), ramp(np.clip(a / turns, 0, 1), line), np.clip(v * weight, 0, 1))


def burst(seed, stops, spikes=22, fold=2.6):
    r, t = polar()
    v = tri(t * spikes + 0.5 * tri(np.log(r + 0.012) * fold))
    return ramp(v, stops) * (0.35 + 0.65 * ss(0.0, 0.06, r))[..., None]


def spin(seed, a, b, arms=34, twist=4.2):
    r, t = polar()
    u = tri(t * arms + np.log(r + 0.01) * twist)
    w = tri(t * arms - np.log(r + 0.01) * twist * 0.8 + 0.25)
    return ramp(u, a) * (0.55 + 0.45 * w)[..., None] + ramp(w, b) * 0.35


def swirl(seed, colours, arms=1, wind=5.5, log=False, sparkle=1.0):
    r, t = polar()
    r = r + (fbm(seed, 3, 3) - 0.5) * 0.012
    p = (t * arms + (np.log(r + 0.03) * wind * 0.22 if log else r * wind)) % 1
    n = len(colours)
    q = p * n
    i = np.floor(q).astype(int) % n
    edge = ss(0.0, 0.07, q % 1) * (1 - ss(0.93, 1.0, q % 1))
    cols = np.array(colours, np.float32)
    img = cols[i] * (0.55 + 0.45 * edge)[..., None]
    g = glitter(seed + 3, 5.0)
    return img * (0.66 + 1.25 * sparkle * g)[..., None] + (stars(seed + 4, 220, 18, 1.3) * 170 * sparkle)[..., None]


def julia(seed, stops, c=-0.7885 + 0.1375j, span=1.55, turns=2.2):
    z = ((X / N - 0.5) * 2 * span + 1j * (Y / N - 0.5) * 2 * span).astype(np.complex64)
    count = np.zeros((N, N), np.float32)
    live = np.ones((N, N), bool)
    for _ in range(220):
        z[live] = z[live] * z[live] + c
        out = live & (np.abs(z) > 8)
        count[out] = _ + 1 - np.log2(np.log(np.abs(z[out]) + 1e-9))
        live &= ~out
    v = np.where(live, 0, (np.sqrt(count / 220) * turns) % 1)
    img = ramp(tri(v), stops)
    img[live] = stops[0][1]
    return img


def agate(seed, stops, k=1.7, bands=10.0):
    a = warped(seed, k, 170, 3, twice=False)
    img = ramp((a * bands) % 1, stops)
    dark = 1 - ss(40, 90, img.max(-1))
    return img + (stars(seed + 5, 900, 9, 1.0) * 190 * dark)[..., None]


def night(seed, haze):
    img = ramp(fbm(seed, 2.2, 4) * 0.9, haze)
    s = stars(seed + 1, 240, 34, 1.9) * 1.25 + stars(seed + 2, 2200, 6, 0.9) * 0.6
    return img + (s * 255)[..., None]


def foil(seed, stops, count=520):
    d1, d2, who, pts = cells(seed, count, 0.02)
    r = np.random.default_rng(seed + 1)
    tilt = r.standard_normal((count, 2)).astype(np.float32)
    lift = r.random(count).astype(np.float32)
    px, py = pts[who, 0], pts[who, 1]
    dx, dy = ((X / N - px + 0.5) % 1) - 0.5, ((Y / N - py + 0.5) % 1) - 0.5
    v = lift[who] * 0.75 + (dx * tilt[who, 0] + dy * tilt[who, 1]) * 9
    crease = np.exp(-((d2 - d1) * 190) ** 2)
    v = ndimage.gaussian_filter(np.clip(v, 0, 1), 1.2, mode='wrap') ** 1.25
    return ramp(np.clip(v + crease * 0.5, 0, 1), stops) + (stars(seed + 2, 420, 14, 1.1) * 200)[..., None]


def veins(seed, ground, line, count=95, thin=95.0):
    d1, d2, _, _ = cells(seed, count, 0.11)
    rock = ramp(fbm(seed + 3, 9, 5), ground)
    rock *= (0.8 + 0.4 * raw(seed + 4, 70)[..., None] * 0.25)
    e = d2 - d1
    glow = np.exp(-(e * thin) ** 2) + 0.35 * np.exp(-(e * thin * 0.22) ** 2)
    glow *= 0.25 + 0.75 * field(seed + 5, 6)
    return rock + np.array(line, np.float32) * glow[..., None]


def deep(seed, stops, count=70):
    d1, d2, _, _ = cells(seed, count, 0.16)
    v = np.clip(1 - (d2 - d1) * 13, 0, 1) ** 2.2
    inner = np.clip(d1 * 9, 0, 1)
    return ramp(np.clip(v + 0.25 * tri(inner * 2.5 + fbm(seed + 2, 5, 3)), 0, 1), stops)


def tiedye(seed, stops, rings=4.6):
    r, t = polar(0.5, 0.52)
    wob = fbm(seed, 5, 4) - 0.5
    v = (r * rings + 0.035 * np.sin(t * 2 * np.pi * 14 + wob * 9) + wob * 0.42 - t) % 1
    fibre = 0.86 + 0.28 * field(seed + 3, 150, 1.0, 0.2) * field(seed + 4, 150, 0.2, 1.0)
    return ramp(v, stops) * fibre[..., None]


def heat(seed, ground, stops, k=2.0, turns=3.2, width=0.17):
    a = warped(seed, k, 280) * turns
    d = np.abs((a % 1) - 0.5) / width
    inside = np.clip(1 - d, 0, 1)
    img = mix(ramp(fbm(seed + 5, 3, 3), ground), ramp(inside, stops), ss(0.0, 0.16, inside))
    return img


def glitch(seed):
    base = marble(seed, [(0, hexc(0x1b0a3a)), (0.3, hexc(0xff2bd6)), (0.52, hexc(0xf4f4ff)), (0.7, hexc(0x19e6ff)), (1, hexc(0x2a35ff))], 2.0, 4.0, 300)
    r = np.random.default_rng(seed + 1)
    out = base.copy()
    y = 0
    while y < N:
        h = int(r.choice([6, 10, 18, 34, 60, 96]))
        kind = r.random()
        rows = slice(y, min(N, y + h))
        for c in range(3):
            shift = int(r.normal(0, 70 if kind < 0.55 else 10)) + (c - 1) * int(r.integers(4, 26))
            out[rows, :, c] = np.roll(base[rows, :, c], shift, axis=1)
        if kind > 0.8:
            out[rows] = ndimage.uniform_filter1d(out[rows], int(r.integers(60, 300)), axis=1, mode='wrap')
        if 0.55 < kind < 0.63:
            out[rows] = 255 - out[rows]
        y += h
    out[::4] *= 0.72
    blocks = r.random((N // 32, N // 32)) > 0.955
    tint = ramp(np.kron(r.random((N // 32, N // 32)), np.ones((32, 32))), [(0, hexc(0x19e6ff)), (0.5, hexc(0xffe14a)), (1, hexc(0xff2bd6))])
    return mix(out, tint, np.kron(blocks, np.ones((32, 32))).astype(np.float32) * 0.85)


def sonar(seed, ground, line, rows=44.0, lift=3.4):
    h = fbm(seed, 2.6, 3)
    v = (Y / N * rows + h * lift) % 1
    gy = np.abs(np.roll(h, -1, 0) - np.roll(h, 1, 0))
    bright = 0.25 + 0.75 * ss(0.0, 1.0, gy / (gy.mean() * 2.2))
    lines = (1 - ss(0.05, 0.16, np.abs(v - 0.5))) * bright
    return mix(flat(ground), flat(line), lines)




# --- more kinds (0.90.0) -----------------------------------------------------------------------

def stripes(colours, n=12, a=1, b=1, soft=0.04, wobble=0.0, seed=1):
    """Bands across at a slant that tiles (a, b whole numbers), in turn through the colours."""
    v = (a * X + b * Y) / N * n
    if wobble:
        v = v + (fbm(seed, 3, 3) - 0.5) * wobble
    k = len(colours)
    i = np.floor(v) % k
    img = np.zeros((N, N, 3), np.float32)
    for j, c in enumerate(colours):
        img[i == j] = c
    edge = ss(0.5 - soft, 0.5, np.abs((v % 1) - 0.5))
    return img * (0.82 + 0.18 * edge[..., None])


def checker(a_, b_, n=8, warp=0.0, seed=1, shine=0.0):
    x, y = X / N * n, Y / N * n
    if warp:
        x = x + (fbm(seed, 2.5, 3) - 0.5) * warp
        y = y + (fbm(seed + 5, 2.5, 3) - 0.5) * warp
    t = ((np.floor(x) + np.floor(y)) % 2).astype(np.float32)
    img = mix(flat(a_), flat(b_), t)
    if shine:
        img = img + (glitter(seed + 3, 9) * shine * 255)[..., None]
    return img


def plaid(ground, lines, n=4):
    img = flat(ground)
    for colour, width, at, alpha in lines:
        for v in (X / N * n, Y / N * n):
            d = np.abs(((v - at) % 1) - 0.5)
            m = (1 - ss(width * 0.5, width * 0.5 + 0.01, 0.5 - d)) * 0
            m = (d > 0.5 - width).astype(np.float32) * alpha
            img = mix(img, flat(colour), m)
    weave = 0.92 + 0.08 * ((np.floor(X / 2) + np.floor(Y / 2)) % 2)
    return img * weave[..., None]


def zebra(seed, ground, stripe, k=2.2, turns=7.0):
    a = warped(seed, k, 160, 3, twice=False)
    v = tri(a * turns + X / N * 2)
    return mix(flat(ground), flat(stripe), ss(0.48, 0.56, v))


def tiger(seed, ground, stripe, edge, turns=9.0):
    a = even(raw(seed, 3.0, 0.35, 1.6) + 0.35 * raw(seed + 4, 9))
    v = tri(a * turns)
    s = ss(0.62, 0.7, v) * ss(0.25, 0.55, field(seed + 8, 4))
    img = mix(flat(ground), flat(edge), ss(0.3, 0.9, field(seed + 2, 3)) * 0.35)
    return mix(img, flat(stripe), s)


def hexgrid(ground, line, n=10, width=0.06, glow=0.0, seed=1, fill=None):
    x, y = X / N * n, Y / N * n * 2 / np.sqrt(3)
    x = x - (np.floor(y) % 2) * 0.5
    fx, fy = (x % 1) - 0.5, (y % 1) - 0.5
    d = np.maximum(np.abs(fx), np.abs(fy) * 0.75 + np.abs(fx) * 0.5)
    e = 1 - ss(0.5 - width, 0.5 - width * 0.4, d)
    img = flat(ground)
    if fill is not None:
        img = ramp(field(seed, n / 2), fill)
    img = mix(img, flat(line), 1 - e)
    if glow:
        img = img + (np.exp(-((0.5 - d) / 0.05) ** 2) * glow * 255)[..., None] * np.array(line, np.float32) / 255
    return img


def dots(ground, dot, n=14, r=0.28, stagger=True, ring=None):
    x, y = X / N * n, Y / N * n
    if stagger:
        x = x + (np.floor(y) % 2) * 0.5
    d = np.hypot((x % 1) - 0.5, (y % 1) - 0.5)
    img = mix(flat(ground), flat(dot), 1 - ss(r - 0.02, r, d))
    if ring is not None:
        img = mix(img, flat(ring), (1 - ss(0.02, 0.04, np.abs(d - r - 0.06))))
    return img


def blobs(seed, palette, k=3.2, sharp=0.012):
    """Classic camouflage: layers of blots, each over the last."""
    img = flat(palette[0])
    for i, c in enumerate(palette[1:]):
        f = fbm(seed + i * 31, k * (1 + i * 0.25), 3)
        img = mix(img, flat(c), ss(0.55 - sharp, 0.55 + sharp, f))
    return img


def digital(seed, palette, k=3.0, px=16):
    img = blobs(seed, palette, k, 0.001)
    small = img[::px, ::px]
    return np.kron(small, np.ones((px, px, 1), np.float32))


def carbon(a_, b_, n=32, shine=0.35):
    x, y = X / N * n, Y / N * n
    cell = (np.floor(x) + np.floor(y)) % 2
    u = np.where(cell > 0, x % 1, y % 1)
    v = 0.5 + 0.5 * np.cos((u - 0.5) * np.pi * 2)
    img = mix(flat(a_), flat(b_), v * 0.8)
    return img + (v ** 12 * shine * 255)[..., None]


def brushed(seed, stops, shine=0.4):
    a = even(raw(seed, 60, 0.04, 1.0) + 0.6 * raw(seed + 1, 3))
    img = ramp(a, stops)
    band = 0.5 + 0.5 * np.sin(Y / N * np.pi * 4 + raw(seed + 2, 2) * 0.6)
    return img + (band ** 6 * shine * 255)[..., None]


def web(ground, line, n=2, spokes=12, rings=9, width=0.012):
    """A spider's web to a cell, tiling."""
    x, y = (X / N * n) % 1 - 0.5, (Y / N * n) % 1 - 0.5
    r, a = np.hypot(x, y), np.arctan2(y, x)
    sector = (a / (2 * np.pi) * spokes) % 1
    sag = 1 - 0.18 * np.cos((sector - 0.5) * np.pi * 2)
    ringd = np.abs(((r / sag) * rings * 2) % 1 - 0.5) / (rings * 2)
    spoke = np.abs(sector - 0.5) / spokes * 2 * np.pi * r
    m = np.maximum(1 - ss(width * 0.4, width, ringd), 1 - ss(width * 0.4, width, np.abs(0.5 / spokes * 2 * np.pi * r - spoke)))
    m = m * (r < 0.48)
    return mix(flat(ground), flat(line), m)


def hearts(ground, heart, n=6, size=0.32, outline=None, broken=False):
    x, y = X / N * n, Y / N * n
    x = x + (np.floor(y) % 2) * 0.5
    u, v = ((x % 1) - 0.5) / size, -((y % 1) - 0.52) / size
    f = (u * u + v * v - 1) ** 3 - u * u * v ** 3
    inside = (f < 0).astype(np.float32)
    if broken:
        crack = np.abs(u - 0.18 * np.sin(v * 9)) < 0.07
        inside = inside * (1 - crack)
    img = mix(flat(ground), flat(heart), inside)
    if outline is not None:
        img = mix(img, flat(outline), ((np.abs(f) < 0.05) & (f > -0.05)).astype(np.float32))
    return img


def flames(seed, ground, stops, rows=2.0):
    a = warped(seed, 3, 180, 3)
    h = (Y / N * rows + a * 1.3) % 1
    t = ss(0.15, 0.95, h) * ss(0.3, 0.8, a)
    return mix(flat(ground), ramp(h, stops), t)


def scales(seed, ground, stops, n=14):
    x, y = X / N * n, Y / N * n
    x = x + (np.floor(y) % 2) * 0.5
    fx, fy = (x % 1) - 0.5, (y % 1)
    d = np.hypot(fx, fy)
    shade = ss(0.0, 0.6, d)
    img = ramp(np.clip(shade, 0, 1), stops)
    rim = (1 - ss(0.0, 0.05, np.abs(d - 0.55)))
    return mix(img, flat(ground), rim * 0.8)


def crackle(seed, ground, glow, count=260, width=0.006, heat_=1.0):
    d1, d2, _i, _p = cells(seed, count, warp=0.04)
    e = d2 - d1
    m = 1 - ss(width * 0.4, width, e)
    halo = np.exp(-(e / (width * 4)) ** 2) * 0.6 * heat_
    return mix(flat(ground), flat(glow), np.clip(m + halo, 0, 1))


# --- the camos ---------------------------------------------------------------------------------

SILVER = [(0, hexc(0x07080b)), (0.3, hexc(0x4b5058)), (0.55, hexc(0xb9bec8)), (0.75, hexc(0xffffff)), (0.9, hexc(0x7b8290)), (1, hexc(0x15171c))]

MADE = [
    ('neon-leopard', 'Neon Leopard', lambda: leopard(11, [(0, hexc(0xd4127a)), (1, hexc(0xff4fb0))], hexc(0x8a0b52), hexc(0x070106), sparkle=1.0)),
    ('toxic-leopard', 'Toxic Leopard', lambda: leopard(12, [(0, hexc(0x21c40a)), (1, hexc(0x86ff2e))], hexc(0x0f7a05), hexc(0x020a01), fur=True)),
    ('ice-leopard', 'Ice Leopard', lambda: leopard(13, [(0, hexc(0x0b1c4d)), (1, hexc(0x1d49b8))], hexc(0x02040d), hexc(0xbfd9ff), sparkle=0.9, grid=9)),
    ('gold-leopard', 'Gold Leopard', lambda: leopard(14, [(0, hexc(0x140806)), (1, hexc(0x2b100a))], hexc(0x5a0d0d), hexc(0xe2a94a), sparkle=0.8, grid=8)),
    ('blush-leopard', 'Blush Leopard', lambda: leopard(15, [(0, hexc(0xffe9ee)), (1, hexc(0xffffff))], hexc(0xffb3c6), hexc(0xff4f86), fur=True, grid=7)),
    ('rose-chrome', 'Rose Chrome', lambda: chrome(21, [(0, hexc(0x2a0512)), (0.35, hexc(0xc2376b)), (0.6, hexc(0xffa9c6)), (0.8, hexc(0xffffff)), (1, hexc(0x7a1038))])),
    ('cobalt-chrome', 'Cobalt Chrome', lambda: chrome(22, [(0, hexc(0x020818)), (0.3, hexc(0x0b3bd1)), (0.55, hexc(0x9fb4c9)), (0.78, hexc(0xf2f7ff)), (1, hexc(0x06206e))], 2.6, 4.4, 220, 0.6)),
    ('pearl-oil', 'Pearl Oil', lambda: chrome(23, [(0, hexc(0xffffff)), (0.25, hexc(0x9fe9ff)), (0.45, hexc(0xf6f1ff)), (0.62, hexc(0xb44bff)), (0.8, hexc(0xffe9fb)), (1, hexc(0x3a6bff))], 1.7, 2.6, 240, 0.45)),
    ('hornet', 'Hornet', lambda: marble(31, [(0, hexc(0x050400)), (0.28, hexc(0x1a1400)), (0.4, hexc(0xffe600)), (0.72, hexc(0xfff36b)), (0.86, hexc(0xc58a00)), (1, hexc(0x080600))], 2.6, 4.2)),
    ('miami-pour', 'Miami Pour', lambda: marble(32, [(0, hexc(0x12062e)), (0.25, hexc(0x7a0f73)), (0.45, hexc(0xff1fb4)), (0.62, hexc(0x2a1b6b)), (0.78, hexc(0x18d8ff)), (1, hexc(0x0b2a7a))], 2.2, 3.6)),
    ('violet-pour', 'Violet Pour', lambda: marble(33, [(0, hexc(0x05010d)), (0.3, hexc(0x3a0ca3)), (0.5, hexc(0x8a3dff)), (0.6, hexc(0xe9d5ff)), (0.7, hexc(0x6a1fe0)), (1, hexc(0x0a0320))], 2.2, 3.8, 260)),
    ('blush-marble', 'Blush Marble', lambda: marble(34, [(0, hexc(0xd9d6d8)), (0.35, hexc(0xa9a3a8)), (0.5, hexc(0x7a1e2c)), (0.58, hexc(0xff5a6e)), (0.66, hexc(0xffe3e6)), (1, hexc(0xc9c5c8))], 1.8, 3.0, 210)),
    ('teal-ink', 'Teal Ink', lambda: ink(41, hexc(0x020405), [(0, hexc(0x12f0c0)), (0.5, hexc(0x26b89a)), (0.8, hexc(0x7b5cff)), (1, hexc(0x12f0c0))])),
    ('hypno-burst', 'Hypno Burst', lambda: burst(51, SILVER)),
    ('hypno-spin', 'Hypno Spin', lambda: spin(52, [(0, hexc(0x0a1a7a)), (0.5, hexc(0x2f6bff)), (1, hexc(0xd8e6ff))], [(0, hexc(0x000000)), (0.6, hexc(0xa86a00)), (1, hexc(0xffd24a))])),
    ('candy-swirl', 'Candy Swirl', lambda: swirl(61, [hexc(0xd8121c), hexc(0xf1eeee)], 1, 6.0)),
    ('festive-swirl', 'Festive Swirl', lambda: swirl(62, [hexc(0xc4101a), hexc(0xf6f3f0), hexc(0x0f7a3a), hexc(0xf6f3f0)], 2, 7.0, log=True)),
    ('julia', 'Julia', lambda: julia(71, [(0, hexc(0x06010f)), (0.3, hexc(0x3b0f8c)), (0.55, hexc(0xd43fd0)), (0.72, hexc(0xffb3ec)), (0.85, hexc(0x4f7bff)), (1, hexc(0x0a0320))])),
    ('ember-julia', 'Ember Julia', lambda: julia(72, [(0, hexc(0x050003)), (0.3, hexc(0x5b0508)), (0.55, hexc(0xff2a1f)), (0.7, hexc(0xffc46b)), (0.85, hexc(0x8a2be2)), (1, hexc(0x12021a))], -0.4 + 0.6j, 1.35, 2.6)),
    ('black-agate', 'Black Agate', lambda: agate(81, [(0, hexc(0x08070a)), (0.34, hexc(0x26222b)), (0.4, hexc(0x0b0a0d)), (0.52, hexc(0x3a343f)), (0.6, hexc(0xff2e6a)), (0.66, hexc(0xffc2d4)), (0.72, hexc(0xc81e52)), (0.8, hexc(0x15131a)), (1, hexc(0x08070a))])),
    ('night-diamonds', 'Night Diamonds', lambda: night(91, [(0, hexc(0x000000)), (0.6, hexc(0x05060c)), (1, hexc(0x101728))])),
    ('crushed-foil', 'Crushed Foil', lambda: foil(101, [(0, hexc(0x0c0d10)), (0.35, hexc(0x5a5f69)), (0.65, hexc(0xc4c9d2)), (0.88, hexc(0xffffff)), (1, hexc(0xffffff))])),
    ('pink-veins', 'Pink Veins', lambda: veins(111, [(0, hexc(0x050506)), (1, hexc(0x1d1c20))], hexc(0xff1f8f))),
    ('deep-cells', 'Deep Cells', lambda: deep(121, [(0, hexc(0x020a3a)), (0.35, hexc(0x0a2bd0)), (0.6, hexc(0x0b6bff)), (0.82, hexc(0x2ff0ff)), (1, hexc(0xe9ffff))])),
    ('tie-dye', 'Tie-Dye', lambda: tiedye(131, [(0, hexc(0x0c0a0d)), (0.18, hexc(0x3a3538)), (0.3, hexc(0xff2d86)), (0.42, hexc(0xffd5e6)), (0.55, hexc(0xc0125c)), (0.7, hexc(0x141114)), (0.85, hexc(0x8a8388)), (1, hexc(0x0c0a0d))])),
    ('heat-map', 'Heat Map', lambda: heat(141, [(0, hexc(0x01030d)), (1, hexc(0x06123a))], [(0, hexc(0x0b3bff)), (0.3, hexc(0x12e0ff)), (0.5, hexc(0x4dff5a)), (0.7, hexc(0xffe83a)), (0.88, hexc(0xff5a1f)), (1, hexc(0xff1f1f))])),
    ('glitch', 'Glitch', lambda: glitch(151)),
    ('sonar', 'Sonar', lambda: sonar(161, hexc(0x030304), hexc(0xb9bcc4))),
]


# --- more camos (0.90.0): only from cases ------------------------------------------------------
MORE = [
    # Chromes
    ('gold-chrome', 'Gold Chrome', lambda: chrome(201, [(0, hexc(0x1a0e00)), (0.3, hexc(0x9a6a00)), (0.55, hexc(0xffd46b)), (0.78, hexc(0xfffbe6)), (1, hexc(0x5a3a00))])),
    ('black-chrome', 'Black Chrome', lambda: chrome(202, [(0, hexc(0x000000)), (0.35, hexc(0x15171c)), (0.6, hexc(0x5a606a)), (0.8, hexc(0xd8dde6)), (1, hexc(0x050506))], 2.4, 4.0)),
    ('emerald-chrome', 'Emerald Chrome', lambda: chrome(203, [(0, hexc(0x001a0c)), (0.3, hexc(0x007a3d)), (0.55, hexc(0x7dffc0)), (0.8, hexc(0xf0fff7)), (1, hexc(0x00351a))])),
    ('ruby-chrome', 'Ruby Chrome', lambda: chrome(204, [(0, hexc(0x1a0003)), (0.3, hexc(0x9a0018)), (0.55, hexc(0xff4a62)), (0.8, hexc(0xffe6ea)), (1, hexc(0x4a0008))], 2.2, 3.8)),
    ('prism-chrome', 'Prism Chrome', lambda: chrome(205, [(0, hexc(0xff2a6a)), (0.2, hexc(0xffb02a)), (0.4, hexc(0xf6ff4a)), (0.6, hexc(0x2affc8)), (0.8, hexc(0x3a6bff)), (1, hexc(0xc04aff))], 1.8, 3.0, 240, 0.45)),
    ('ice-chrome', 'Ice Chrome', lambda: chrome(206, [(0, hexc(0x06203a)), (0.3, hexc(0x4aa0d8)), (0.55, hexc(0xd6f2ff)), (0.8, hexc(0xffffff)), (1, hexc(0x1a5a8a))], 2.8, 4.6)),
    ('violet-chrome', 'Violet Chrome', lambda: chrome(207, [(0, hexc(0x0a0014)), (0.3, hexc(0x5a12b0)), (0.55, hexc(0xc89aff)), (0.8, hexc(0xfaf2ff)), (1, hexc(0x23004a))])),
    ('liquid-mercury', 'Liquid Mercury', lambda: chrome(208, SILVER, 1.4, 2.2, 300, 0.7)),
    ('rose-gold-chrome', 'Rose Gold', lambda: chrome(209, [(0, hexc(0x2a0c08)), (0.3, hexc(0xb0604a)), (0.55, hexc(0xffc4a8)), (0.8, hexc(0xfff2ea)), (1, hexc(0x6a2a1a))], 2.0, 3.2)),
    # Emo and scene
    ('scene-stripes', 'Scene Stripes', lambda: stripes([hexc(0x0a0a0c), hexc(0xff2aa8), hexc(0x0a0a0c), hexc(0x1affd8)], 16, 1, 1)),
    ('emo-checker', 'Emo Checker', lambda: checker(hexc(0x0b0b0d), hexc(0xff3aa0), 10)),
    ('warped-checker', 'Warped Checker', lambda: checker(hexc(0x0a0a0a), hexc(0xf2f2f2), 9, 1.6, 7)),
    ('broken-hearts', 'Broken Hearts', lambda: hearts(hexc(0x0b0a0d), hexc(0xd8123c), 6, 0.3, None, True)),
    ('black-hearts', 'Black Hearts', lambda: hearts(hexc(0xff4fa8), hexc(0x0a0a0c), 7, 0.3)),
    ('spider-web', 'Spider Web', lambda: web(hexc(0x050506), hexc(0xd8d8e0))),
    ('pink-web', 'Pink Web', lambda: web(hexc(0x0b0108), hexc(0xff3aa8), 3, 14, 8)),
    ('black-glitter', 'Black Glitter', lambda: flat(hexc(0x0b0b10)) + (glitter(211, 5) * 255)[..., None] * np.array([1, 0.4, 0.8], np.float32)),
    ('scene-zebra', 'Scene Zebra', lambda: zebra(212, hexc(0x0b0b0d), hexc(0xff2aa8))),
    ('bleeding-black', 'Bleeding Black', lambda: flames(213, hexc(0x050506), [(0, hexc(0x2a0004)), (0.5, hexc(0xb0001a)), (1, hexc(0xff3a4a))], 3)),
    # Patterns
    ('racing-checker', 'Racing Checker', lambda: checker(hexc(0x0a0a0a), hexc(0xf4f4f4), 14)),
    ('candy-stripe', 'Candy Stripe', lambda: stripes([hexc(0xf6f2f2), hexc(0xe0182a)], 14, 1, 1)),
    ('hazard', 'Hazard', lambda: stripes([hexc(0x101010), hexc(0xffd21a)], 10, 1, -1)),
    ('neon-hazard', 'Neon Hazard', lambda: stripes([hexc(0x07070a), hexc(0x3dff8a)], 10, 1, -1)),
    ('tartan', 'Tartan', lambda: plaid(hexc(0x8a0a12), [(hexc(0x0a1a3a), 0.22, 0.0, 0.85), (hexc(0x0b2a12), 0.1, 0.5, 0.8), (hexc(0xf0d040), 0.02, 0.32, 1.0)], 4)),
    ('grunge-plaid', 'Grunge Plaid', lambda: plaid(hexc(0x1a1a1e), [(hexc(0x6a0a10), 0.24, 0.0, 0.8), (hexc(0x050506), 0.12, 0.5, 0.9), (hexc(0xc8c8cc), 0.02, 0.28, 0.9)], 4)),
    ('zebra', 'Zebra', lambda: zebra(221, hexc(0xf2f0ea), hexc(0x0a0a0b))),
    ('ice-zebra', 'Ice Zebra', lambda: zebra(222, hexc(0xdaf4ff), hexc(0x0a3a8a))),
    ('amber-swirl', 'Amber Swirl', lambda: tiger(223, hexc(0xe07a14), hexc(0x0b0603), hexc(0xffd08a))),
    ('frost-swirl', 'Frost Swirl', lambda: tiger(224, hexc(0xeef0f4), hexc(0x101216), hexc(0xb8c0cc))),
    ('neon-swirl', 'Neon Swirl', lambda: tiger(225, hexc(0x0a0a10), hexc(0xff2a8a), hexc(0x2a1a40))),
    ('honeycomb', 'Honeycomb', lambda: hexgrid(hexc(0x2a1800), hexc(0x0a0600), 10, 0.07, 0, 226, [(0, hexc(0xb06a00)), (0.6, hexc(0xffb21a)), (1, hexc(0xffe38a))])),
    ('neon-hex', 'Neon Hex', lambda: hexgrid(hexc(0x05070a), hexc(0x1affd8), 12, 0.05, 0.6)),
    ('polka', 'Polka', lambda: dots(hexc(0xf6f2ee), hexc(0x0a0a0c), 12, 0.26)),
    ('pop-dots', 'Pop Dots', lambda: dots(hexc(0xffd21a), hexc(0xe0182a), 16, 0.22, True, hexc(0x0a0a0c))),
    ('carbon-red', 'Red Carbon Weave', lambda: carbon(hexc(0x0a0a0c), hexc(0x9a1020))),
    ('carbon-blue', 'Blue Carbon Weave', lambda: carbon(hexc(0x06080c), hexc(0x1a4aa0))),
    ('brushed-steel', 'Brushed Steel', lambda: brushed(227, [(0, hexc(0x6a6e76)), (0.5, hexc(0xb8bcc4)), (1, hexc(0xe8ebf0))])),
    ('brushed-gold', 'Brushed Gold', lambda: brushed(228, [(0, hexc(0x7a5200)), (0.5, hexc(0xd8a83a)), (1, hexc(0xfff0b0))])),
    ('dragon-scale', 'Dragon Scale', lambda: scales(229, hexc(0x050a06), [(0, hexc(0x3dff8a)), (0.5, hexc(0x0a6a3a)), (1, hexc(0x02140a))])),
    ('gold-scale', 'Gold Scale', lambda: scales(230, hexc(0x140a00), [(0, hexc(0xfff0b0)), (0.5, hexc(0xc88a1a)), (1, hexc(0x3a2000))], 16)),
    # Camouflage
    ('woodland-camo', 'Woodland', lambda: blobs(231, [hexc(0x4a5a2a), hexc(0x2a3a1a), hexc(0x6a5030), hexc(0x101208)])),
    ('urban-camo', 'Urban', lambda: blobs(232, [hexc(0x8a8e94), hexc(0x5a5e66), hexc(0xc8ccd2), hexc(0x1e2024)])),
    ('desert-digital', 'Desert Digital', lambda: digital(233, [hexc(0xc8a878), hexc(0x9a7a4a), hexc(0xe8d4a8), hexc(0x5a4428)])),
    ('night-digital', 'Night Digital', lambda: digital(234, [hexc(0x0a0c14), hexc(0x1a2a4a), hexc(0x050608), hexc(0x3a4a6a)], 3.0, 12)),
    ('pink-camo', 'Pink Camo', lambda: blobs(235, [hexc(0xffb8d6), hexc(0xff5aa0), hexc(0xffe6f0), hexc(0xb0105a)])),
    ('arctic-camo', 'Arctic', lambda: blobs(236, [hexc(0xf2f6fa), hexc(0xb8c8d8), hexc(0xffffff), hexc(0x6a7a8a)])),
    ('toxic-digital', 'Toxic Digital', lambda: digital(237, [hexc(0x0a1a05), hexc(0x3dff2a), hexc(0x051005), hexc(0x9aff6a)], 3.2, 16)),
    # Fire and stone
    ('hellfire', 'Hellfire', lambda: flames(241, hexc(0x0a0200), [(0, hexc(0x6a0a00)), (0.5, hexc(0xff4a00)), (0.85, hexc(0xffd24a)), (1, hexc(0xffffff))])),
    ('blue-flame', 'Blue Flame', lambda: flames(242, hexc(0x01030a), [(0, hexc(0x001a6a)), (0.5, hexc(0x1a6aff)), (0.85, hexc(0x8ad8ff)), (1, hexc(0xffffff))])),
    ('green-flame', 'Ghost Flame', lambda: flames(243, hexc(0x020a04), [(0, hexc(0x003a10)), (0.5, hexc(0x1aff5a)), (1, hexc(0xe6ffe6))])),
    ('lava-crackle', 'Lava Crackle', lambda: crackle(244, hexc(0x120806), hexc(0xff5a10))),
    ('ice-crackle', 'Ice Crackle', lambda: crackle(245, hexc(0x0a1a2a), hexc(0x8ae8ff))),
    ('void-crackle', 'Void Crackle', lambda: crackle(246, hexc(0x05020a), hexc(0xb04aff), 320)),
    # More of the old kinds, new colours
    ('ruby-leopard', 'Ruby Leopard', lambda: leopard(251, [(0, hexc(0x3a0008)), (1, hexc(0x8a0018))], hexc(0x1a0004), hexc(0xff4a62), sparkle=0.9)),
    ('snow-leopard', 'Snow Leopard', lambda: leopard(252, [(0, hexc(0xe8ecf0)), (1, hexc(0xffffff))], hexc(0xb8c0c8), hexc(0x2a2e34), fur=True, grid=8)),
    ('sunset-pour', 'Sunset Pour', lambda: marble(253, [(0, hexc(0x2a0014)), (0.3, hexc(0xff2a5a)), (0.5, hexc(0xffa02a)), (0.65, hexc(0xffe6a0)), (0.8, hexc(0x6a1aa0)), (1, hexc(0x14002a))], 2.2, 3.6)),
    ('mint-marble', 'Mint Marble', lambda: marble(254, [(0, hexc(0xe6fff4)), (0.4, hexc(0xa0ffd8)), (0.5, hexc(0x0a6a4a)), (0.58, hexc(0x3dffb0)), (1, hexc(0xe6fff4))], 1.8, 3.0)),
    ('aqua-julia', 'Aqua Julia', lambda: julia(255, [(0, hexc(0x00060a)), (0.3, hexc(0x003a5a)), (0.55, hexc(0x1affd8)), (0.72, hexc(0xe6fffa)), (0.85, hexc(0x2a6aff)), (1, hexc(0x00101a))], 0.285 + 0.01j, 1.5, 2.4)),
    ('acid-tie-dye', 'Acid Tie-Dye', lambda: tiedye(256, [(0, hexc(0x0a0a0c)), (0.2, hexc(0x3dff2a)), (0.4, hexc(0xfff21a)), (0.55, hexc(0xff2aa8)), (0.7, hexc(0x1a6aff)), (0.85, hexc(0x3dff2a)), (1, hexc(0x0a0a0c))])),
    ('gold-foil', 'Gold Leaf', lambda: foil(257, [(0, hexc(0x2a1800)), (0.35, hexc(0x8a6000)), (0.65, hexc(0xe8b83a)), (0.88, hexc(0xfff6d0)), (1, hexc(0xffffff))])),
    ('ice-veins', 'Ice Veins', lambda: veins(258, [(0, hexc(0x04060c)), (1, hexc(0x0c1424))], hexc(0x6ad8ff))),
    ('toxic-ink', 'Toxic Ink', lambda: ink(259, hexc(0x030503), [(0, hexc(0x9aff2a)), (0.5, hexc(0x3dff8a)), (0.8, hexc(0xfff21a)), (1, hexc(0x9aff2a))])),
]
MADE = MADE + MORE

# 0.91.0: thirty more, all from the cases (Shay, 18 December 2026)
MORE2 = [
    ('midnight-mirror', 'Midnight Mirror', lambda: chrome(301, [(0, hexc(0x000a1e)), (0.3, hexc(0x0a3aa0)), (0.55, hexc(0x6ab0ff)), (0.8, hexc(0xeef6ff)), (1, hexc(0x001a4a))], 2.6, 4.2)),
    ('sunset-chrome', 'Sunset Chrome', lambda: chrome(302, [(0, hexc(0x1a0010)), (0.25, hexc(0xc0104a)), (0.5, hexc(0xff7a2a)), (0.75, hexc(0xffe08a)), (1, hexc(0x3a0a40))], 1.9, 3.2, 260, 0.45)),
    ('toxic-chrome', 'Toxic Chrome', lambda: chrome(303, [(0, hexc(0x061000)), (0.3, hexc(0x3a8a00)), (0.55, hexc(0xc8ff3a)), (0.8, hexc(0xf6ffe0)), (1, hexc(0x142a00))], 2.2, 3.6)),
    ('petrol-sheen', 'Petrol Sheen', lambda: chrome(304, [(0, hexc(0x050508)), (0.2, hexc(0x2a0a4a)), (0.4, hexc(0x0a5a6a)), (0.6, hexc(0x6a8a0a)), (0.8, hexc(0x8a2a5a)), (1, hexc(0x050508))], 1.6, 2.8, 320, 0.6)),
    ('blood-marble', 'Blood Marble', lambda: marble(305, [(0, hexc(0x0a0002)), (0.35, hexc(0x5a0008)), (0.5, hexc(0xff2a3a)), (0.6, hexc(0x2a0004)), (1, hexc(0x0a0002))], 2.0, 6.0)),
    ('galaxy-marble', 'Galaxy Marble', lambda: marble(306, [(0, hexc(0x02020a)), (0.3, hexc(0x2a0a6a)), (0.5, hexc(0xff4ad8)), (0.62, hexc(0x1ad8ff)), (0.8, hexc(0x0a0420)), (1, hexc(0x02020a))], 2.6, 7.0)),
    ('cream-marble', 'Cream Marble', lambda: marble(307, [(0, hexc(0xf6f0e6)), (0.42, hexc(0xe8dcc8)), (0.5, hexc(0x8a6a3a)), (0.56, hexc(0xd8c4a0)), (1, hexc(0xf6f0e6))], 2.2, 4.5)),
    ('cyber-zebra', 'Cyber Zebra', lambda: zebra(308, hexc(0x06060a), hexc(0x1affd8))),
    ('lava-zebra', 'Lava Zebra', lambda: zebra(309, hexc(0x0a0200), hexc(0xff5a10))),
    ('violet-swirl', 'Violet Swirl', lambda: tiger(310, hexc(0x1a0a3a), hexc(0x0a0412), hexc(0xc89aff))),
    ('jungle-swirl', 'Jungle Swirl', lambda: tiger(311, hexc(0x2a5a1a), hexc(0x050a03), hexc(0x9ad84a))),
    ('gold-hex', 'Gold Hex', lambda: hexgrid(hexc(0x0a0600), hexc(0xffc84a), 11, 0.05, 0.5)),
    ('crimson-hex', 'Crimson Hex', lambda: hexgrid(hexc(0x0a0002), hexc(0xff2a4a), 9, 0.06, 0.4)),
    ('purple-carbon', 'Purple Carbon Weave', lambda: carbon(hexc(0x08060c), hexc(0x6a1ab0))),
    ('gold-carbon', 'Gold Carbon Weave', lambda: carbon(hexc(0x0a0804), hexc(0xb08a1a))),
    ('brushed-copper', 'Brushed Copper', lambda: brushed(312, [(0, hexc(0x5a2a10)), (0.5, hexc(0xc06a3a)), (1, hexc(0xffd0a8))])),
    ('cobra-scale', 'Cobra Scale', lambda: scales(313, hexc(0x0a0800), [(0, hexc(0xffe04a)), (0.5, hexc(0x6a5a0a)), (1, hexc(0x0a0800))], 14)),
    ('ice-scale', 'Ice Scale', lambda: scales(314, hexc(0x020812), [(0, hexc(0xe6f8ff)), (0.5, hexc(0x3a8ad8)), (1, hexc(0x020812))])),
    ('jungle-camo', 'Jungle', lambda: blobs(315, [hexc(0x2a4a1a), hexc(0x4a7a2a), hexc(0x1a2a10), hexc(0x8a9a4a)])),
    ('ocean-camo', 'Ocean', lambda: blobs(316, [hexc(0x0a3a6a), hexc(0x1a6aa0), hexc(0x052040), hexc(0x6ab0d8)])),
    ('blood-digital', 'Blood Digital', lambda: digital(317, [hexc(0x1a0004), hexc(0xb0001a), hexc(0x050001), hexc(0xff3a4a)], 3.0, 14)),
    ('ice-digital', 'Ice Digital', lambda: digital(318, [hexc(0xe6f6ff), hexc(0x8ac8f0), hexc(0xffffff), hexc(0x3a7ab0)])),
    ('purple-flame', 'Purple Flame', lambda: flames(319, hexc(0x050008), [(0, hexc(0x2a006a)), (0.5, hexc(0xb02aff)), (0.85, hexc(0xff9aff)), (1, hexc(0xffffff))])),
    ('gold-flame', 'Gold Flame', lambda: flames(320, hexc(0x0a0600), [(0, hexc(0x4a2a00)), (0.5, hexc(0xe0a000)), (0.85, hexc(0xfff08a)), (1, hexc(0xffffff))])),
    ('jade-crackle', 'Jade Crackle', lambda: crackle(321, hexc(0x02140a), hexc(0x3dffa0))),
    ('gold-crackle', 'Gold Crackle', lambda: crackle(322, hexc(0x0a0804), hexc(0xffc84a), 300)),
    ('pink-leopard', 'Pink Leopard', lambda: leopard(323, [(0, hexc(0xff8ac0)), (1, hexc(0xffc0dc))], hexc(0x5a0a30), hexc(0x1a0010), sparkle=0.6)),
    ('neon-ink', 'Neon Ink', lambda: ink(324, hexc(0x04020a), [(0, hexc(0xff2aa8)), (0.5, hexc(0x8a2aff)), (0.8, hexc(0x1ad8ff)), (1, hexc(0xff2aa8))])),
    ('blood-veins', 'Blood Veins', lambda: veins(325, [(0, hexc(0x0a0002)), (1, hexc(0x1a0206))], hexc(0xff2a3a))),
    ('rainbow-tie-dye', 'Rainbow Tie-Dye', lambda: tiedye(326, [(0, hexc(0xff2a4a)), (0.17, hexc(0xff9a1a)), (0.34, hexc(0xfff21a)), (0.5, hexc(0x3dff8a)), (0.67, hexc(0x1a8aff)), (0.84, hexc(0xa02aff)), (1, hexc(0xff2a4a))])),
]
MADE = MADE + MORE2


def main():
    out = sys.argv[1]
    only = set(sys.argv[2:])
    for key, _name, make in MADE:
        if only and key not in only:
            continue
        img = np.clip(make(), 0, 255).astype(np.uint8)
        Image.fromarray(img).resize((OUT, OUT), Image.LANCZOS).save(os.path.join(out, key + '.jpg'), quality=88)
        print(key)


if __name__ == '__main__':
    main()
