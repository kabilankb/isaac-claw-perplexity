"""Turn a policy recording into ONE picture a vision model can read: a motion trail.

N moments, evenly spaced in time, are overlaid on the static background. A robot that
walked shows up as a row of copies along its path; a robot that stood still shows up
once. Stacked frames were tried first and the local model misread them; the trail is
the form it reads reliably.

    motion_trail.py <video.mp4> <out.jpg> [--frames 6]

Prints JSON: the frames used and, per frame, the share of the picture that differs
from the background (near zero once a robot stops moving).
Run with the Isaac Lab python (imageio, numpy and Pillow are already installed there).
"""
import argparse
import json

import imageio.v3 as iio
import numpy as np
from PIL import Image


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("out")
    ap.add_argument("--frames", type=int, default=6)
    ap.add_argument("--top", type=float, default=0.27, help="crop: fraction of height cut from the top (sky)")
    ap.add_argument("--bottom", type=float, default=0.66, help="crop: keep down to this fraction of height")
    ap.add_argument("--width", type=int, default=1280)
    a = ap.parse_args()

    frames = iio.imread(a.video)                       # (T, H, W, 3)
    total, h, w = frames.shape[:3]
    frames = frames[:, int(h * a.top):int(h * a.bottom)]
    background = np.median(frames[::max(1, total // 40)], axis=0).astype(np.uint8)
    n = max(2, min(a.frames, total))
    picks = [round(i * (total - 1) / (n - 1)) for i in range(n)]

    trail = background.copy()
    moving = []
    for k in picks:
        diff = np.abs(frames[k].astype(np.int16) - background.astype(np.int16)).sum(axis=2)
        mask = diff > 60
        moving.append(round(100 * float(mask.mean()), 2))
        trail[mask] = frames[k][mask]

    img = Image.fromarray(trail)
    img = img.resize((a.width, int(img.height * a.width / img.width)), Image.LANCZOS)
    img.save(a.out, quality=85)
    late = moving[len(moving) // 2:]
    print(json.dumps({"out": a.out, "moments": n, "of_frames": total, "size": list(img.size),
                      "moving_percent": moving,
                      "moving_percent_late": round(sum(late) / len(late), 2)}))


if __name__ == "__main__":
    main()
