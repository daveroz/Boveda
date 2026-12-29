"""Draws the app's light, in one language: grainy, big and soft shapes out of near black, cut off by the edges, and
soft at theirs.

    python3 tools/light.py            (needs numpy and Pillow)

    assets/ground.webp   behind the top of every page: silk, falling in long folds
    assets/ramp.png      the orders of colour, a row each (the page's, then each kind of money's), for js/light.js, which draws the same moving
    assets/grain.png     a tile of film's grain, for js/light.js too
    assets/veil-*.webp   on a section's total: two soft swirls over the whole card, in its money's colour

The rules: most of it stays near black; the colours keep one order, as heat has, and two opposite ones, as vivid, meet only through a soft yellow; the grain is
film's: each a little more or less of the light there, strongest midway and none in the dark. On the total the light is quieter behind the words, so they read."""
import os

import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets')
K = 3                        # pixels to each of a picture's units (a phone's px)
# the page's: teal, then a line of soft yellow, then copper in the heart of a fold, as vivid: each turns towards the yellow first,
# so the two opposite colours never touch
HEAT = [(0, '#030A0A'), (.20, '#001B1B'), (.31, '#015957'), (.395, '#09B89B'), (.47, '#FFDA7E'), (.55, '#FFC489'), (.635, '#F87724'), (.74, '#753515'), (.85, '#140804')]
SOFT = 22.6                  # how far they run into each other
# each kind of money, in its family's steps (css/app.css): from the same near black through its colour in the charts (js/app.js,
# FAMILY), a step lighter at the brightest, and back into the dark. css/app.css numbers them as here (--light)
TONES = dict(
    navy=['#151C28', '#1D293B', '#45566D', '#AAB9CD', '#8E9DB2', '#263247', '#151C28'],
    olive=['#1A1A10', '#303126', '#625A49', '#BCB8A0', '#AAA58C', '#454638', '#1A1A10'],
    chestnut=['#231614', '#372625', '#795652', '#CFAFAB', '#B9908C', '#604541', '#231614'],
    stone=['#1B1916', '#2D2B26', '#57534B', '#A09B90', '#827D73', '#45423B', '#1B1916'],
    sand=['#1F180F', '#322A1E', '#6F5D44', '#B5A18A', '#8D7A61', '#4E4130', '#1F180F'])
MOMENT = 20                  # of the silk's time, in seconds: one that looks well still
rng = np.random.default_rng(4)


def ease(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def ramp(t, stops, soft=26):
    """The stops as one continuous blend, smoothed, so that none of them leaves a ring."""
    g = np.linspace(-.2, 1.2, 1024)
    k = np.exp(-.5 * (np.arange(-120, 121) / soft) ** 2)
    k /= k.sum()
    cols = np.array([[int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)] for _, c in stops])
    return np.stack([np.interp(t, g, np.convolve(np.pad(np.interp(g, [p for p, _ in stops], cols[:, i]), 120, 'edge'), k, 'valid'))
                     for i in range(3)], -1)


def tone(name):
    return [HEAT[0]] + list(zip((.18, .34, .50, .62, .75, .90, 1), TONES[name]))


def film():
    """A tile of film's grain, going on at every side without a seam: thousands of tiny round clouds of dye, anywhere, no two the
    same size (theirs spread as silver crystals' do), each giving light or taking it. Its wide blotches are taken out."""
    n, size, spread = 512, .24 * K, .3
    r = size * np.exp(spread * np.clip(rng.normal(size=int(3 * n * n / (np.pi * size ** 2 * np.exp(2 * spread ** 2)))), -2.5, 2.5))
    x, y, sign, out = rng.random(len(r)) * n, rng.random(len(r)) * n, rng.choice([-1., 1.], len(r)), np.zeros((n, n))
    for j in range(-3, 4):
        for i in range(-3, 4):                                                                          # each cloud's pixels, by how much of each it covers
            px, py = np.floor(x) + i, np.floor(y) + j
            np.add.at(out, (py.astype(int) % n, px.astype(int) % n), sign * np.clip(r + .5 - np.hypot(px + .5 - x, py + .5 - y), 0, 1))
    reach = 4
    wide = sum(np.roll(out, i, 1) for i in range(-reach, reach + 1)) / (2 * reach + 1)
    out -= sum(np.roll(wide, i, 0) for i in range(-reach, reach + 1)) / (2 * reach + 1)
    out /= out.std()
    out /= np.sqrt(1 + .15 * out ** 2)                                                                   # the rare clump is held back
    out = np.round(np.clip(.5 + .24 * (out - out.mean()) / out.std(), 0, 1) * 30) / 30                   # 31 steps are plenty, and a smaller file
    Image.fromarray((out * 254 + .5).astype(np.uint8)).save(os.path.join(OUT, 'grain.png'), optimize=True)
    return out


def save(name, rgb):
    light = rgb @ (.2126, .7152, .0722)
    h, w = light.shape
    tile = np.tile(GRAIN, (h // 512 + 1, w // 512 + 1))[:h, :w, None]
    rgb = rgb + (tile * 2 - 1) * np.minimum((.52 * light * (1 - light))[..., None], np.minimum(rgb, 1 - rgb))
    Image.fromarray((np.clip(rgb, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, name), quality=80, method=6)


def ground():
    """A moment of js/light.js's silk, by the same figures."""
    w, h, t = 390, 850, MOMENT
    line = np.linspace(0, 1, 256)
    rows = np.stack([ramp(line, HEAT, SOFT)] + [ramp(line, tone(t)) for t in TONES])
    Image.fromarray((np.clip(rows, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, 'ramp.png'), optimize=True)
    y, x = (np.mgrid[0:h * K, 0:w * K] + .5) / K

    def chance(*p):                                                                                    # the shader's hash
        p = np.array(p) * .1031 % 1
        p = p + p @ (p[::-1] + 31.32)
        return (p[0] + p[1]) * p[2] % 1

    rx, ry, v = x * .921 + y * .389, y * .921 - x * .389, 0                                             # along the folds, across them
    for i in range(-3, 10):
        own, g = chance(i + 20, 3, 7), chance(i + 20, 9, 2)
        a, b = rx * (.0085 + .003 * own) + 6.28 * g + t * (.16 + .08 * own), rx * .0047 + 2.6 * i - t * .13
        lean = 20 * (.0085 * np.cos(a) + .0037 * np.cos(b))
        d = (ry - (i + .35 * (own - .5)) * 118 - 20 * (np.sin(a) + .8 * np.sin(b))) / np.sqrt(1 + lean ** 2)
        on = .42 + .58 * (.5 + .5 * np.sin(rx * .0105 + 4 * g + 1.9 * i + t * .17))
        v = np.maximum(v, (.5 + .16 * g) * on * np.where(d > 0, np.exp(-(np.abs(d) / (30 * (.8 + .5 * own))) ** 1.7), np.exp(-(np.abs(d) / (62 * (.8 + .5 * g))) ** 1.4)))
    save('ground.webp', ramp(.10 + .92 * v, HEAT, SOFT) * (.66 + .34 * ease(y, 14, 50))[..., None])            # quieter behind the clock


def swirl(x, y, x0, y0, x1, y1, peak, soft, melt, curl):
    """A soft swirl from (x0, y0) to (x1, y1), an S that curls by `curl`: softly ended under it, melting longer over it."""
    u = (x - x0) / (x1 - x0)
    k = np.clip(u, 0, 1)
    lean = ((y1 - y0) * 6 * k * (1 - k) + 2 * np.pi * curl * np.cos(2 * np.pi * k)) / (x1 - x0)
    d = (y - (y0 + (y1 - y0) * k * k * (3 - 2 * k)) - curl * np.sin(2 * np.pi * k)) / np.sqrt(1 + lean ** 2)
    on = ease(u, -.05, .35) * (1 - ease(u, .7, 1.08))
    w = 1 + .8 * (1 - on)
    return peak * on * np.where(d > 0, np.exp(-(np.abs(d) / (soft * w)) ** 1.7), np.exp(-(np.abs(d) / (melt * w)) ** 1.4))


def veil():
    """Where js/light.js starts from, at its t = 0."""
    w, h = 346, 101
    y, x = (np.mgrid[0:h * K, 0:w * K] + .5) / K
    one = swirl(x + 12 * np.sin(y * .02), y + 7 * np.sin(x * .013) + 3 * np.sin(-x * .021), 20, -10, 450, 66, .61, 24, 42, -20)
    two = swirl(x + 12 * np.sin(2 - y * .02), y + 7 * np.sin(1.7 + x * .012) + 3 * np.sin(x * .023), -110, 34, 330, 112, .58, 23, 42, 18)
    v = np.maximum(one, two) * (.68 + .32 * ease(x, 215, 320)) * (1 - .4 * ease(y, 58, 78))   # quieter behind the words and the bar
    for t in TONES:
        save(f'veil-{t}.webp', ramp(v, tone(t)))


GRAIN = film()
ground()
veil()
