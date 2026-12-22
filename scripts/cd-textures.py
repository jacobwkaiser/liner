"""Draws the pixel textures for the orbiting CDs: public/ui/cd-shine.png, cd-shade.png and cd-rim.png."""
import math, struct, zlib

N = 72  # shown at 144px, so each dot is 2px, the same as the sky
BAYER = [(n + .5) / 16 for n in (0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5)]


def save(name, pixel):
    rows = b''
    for y in range(N):
        rows += b'\0'
        for x in range(N):
            X, Y = (x + .5) / N * 2 - 1, (y + .5) / N * 2 - 1
            d = math.hypot(X, Y)
            rows += bytes(pixel(X, Y, d, BAYER[(y & 3) * 4 + (x & 3)]) if d <= 1 else (0, 0, 0, 0))
    chunk = lambda t, b: struct.pack('>I', len(b)) + t + b + struct.pack('>I', zlib.crc32(t + b))
    open(f'public/ui/{name}.png', 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', N, N, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b''))


RAINBOW = [(214, 96, 190), (232, 170, 120), (236, 232, 220), (120, 200, 226), (126, 108, 226)]


def shine(X, Y, d, dot):
    if d < .1: return (7, 6, 13, 255)          # hole
    if d < .135: return (150, 144, 178, 255)
    if d < .235: return (46, 40, 70, 235)      # smoky plastic middle
    if d < .27: return (112, 104, 144, 255)
    a = (math.degrees(math.atan2(Y, X)) + 62) % 180  # two soft streaks, opposite each other
    if a < 34:
        k = 1 - abs(a / 34 * 2 - 1)
        if k * .62 > dot: return (*RAINBOW[min(4, int(a / 34 * 5))], 105)
    return (0, 0, 0, 0)


def shade(X, Y, d, dot):
    # The sun is to the right. The far side falls into the dark of the sky.
    k = max(0, min(1, (.5 - X) / 1.5 + max(0, d - .8) * .5))
    return (9, 6, 24, [0, 40, 85, 130, 165][min(4, int(k * 4 + dot))])


def rim(X, Y, d, dot):
    k = max(0, X / max(d, .01)) ** 1.5 * max(0, (d - .8) / .2) + max(0, X - .2) * .28
    return (255, 255, 255, 170 if k > dot else 0)


save('cd-shine', shine); save('cd-shade', shade); save('cd-rim', rim)
