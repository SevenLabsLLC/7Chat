#!/usr/bin/env python3
"""Rasterize the 7Chat mark. Geometry matches apps/web/public/favicon.svg."""

import struct
import zlib
from pathlib import Path

INK = (0x11, 0x13, 0x18, 255)
BRASS = (0xE0, 0xA1, 0x5A, 255)
MARK = (0x1A, 0x14, 0x0C, 255)
POLY = [(32, 6), (52.33, 15.79), (57.35, 37.79), (43.28, 55.43), (20.72, 55.43), (6.65, 37.79), (11.67, 15.79)]
STROKE = [(22, 24), (44, 24), (30, 48)]
STROKE_WIDTH = 4.0


def point_in_poly(x: float, y: float, poly: list[tuple[float, float]]) -> bool:
    inside = False
    j = len(poly) - 1
    for i, (xi, yi) in enumerate(poly):
        xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def dist_to_segment(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    dx, dy = bx - ax, by - ay
    length = dx * dx + dy * dy
    if length == 0:
        return ((px - ax) ** 2 + (py - ay) ** 2) ** 0.5
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / length))
    qx, qy = ax + t * dx, ay + t * dy
    return ((px - qx) ** 2 + (py - qy) ** 2) ** 0.5


def render(size: int) -> bytes:
    scale = size / 64
    poly = [(x * scale, y * scale) for x, y in POLY]
    stroke = [(x * scale, y * scale) for x, y in STROKE]
    radius = STROKE_WIDTH * scale / 2
    rows = bytearray()
    for y in range(size):
        rows.append(0)
        cy = y + 0.5
        for x in range(size):
            cx = x + 0.5
            color = INK
            if point_in_poly(cx, cy, poly):
                color = BRASS
            for index in range(len(stroke) - 1):
                ax, ay = stroke[index]
                bx, by = stroke[index + 1]
                if dist_to_segment(cx, cy, ax, ay, bx, by) <= radius:
                    color = MARK
                    break
            rows.extend(color)
    return png(size, bytes(rows))


def chunk(tag: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def png(size: int, raw: bytes) -> bytes:
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


def main() -> None:
    out = Path(__file__).resolve().parents[2] / "apps" / "web" / "public"
    (out / "icon-192.png").write_bytes(render(192))
    (out / "icon-512.png").write_bytes(render(512))
    print(out / "icon-192.png")
    print(out / "icon-512.png")


if __name__ == "__main__":
    main()
