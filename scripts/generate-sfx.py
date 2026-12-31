"""Generate warm, organic, non-harsh 44.1 kHz 16-bit mono WAV SFX for Remotion."""

import math
import os
import random
import struct
import wave

SAMPLE_RATE = 44100


def write_wav(path: str, samples: list[float]) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with wave.open(path, "w") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        frames = bytearray()
        for s in samples:
            clamped = max(-1.0, min(1.0, s))
            frames += struct.pack("<h", int(clamped * 32767))
        wf.writeframes(bytes(frames))


def make_soft_pop(duration_s: float = 0.11) -> list[float]:
    n = int(SAMPLE_RATE * duration_s)
    rng = random.Random(42)
    lp = 0.0
    out: list[float] = []
    phase = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        # Warm damped pitch glide 185 Hz -> 90 Hz
        freq = 90.0 + 95.0 * math.exp(-t * 36.0)
        phase += 2.0 * math.pi * freq / SAMPLE_RATE
        attack = min(1.0, t / 0.004)
        decay = math.exp(-t * 32.0)
        tone = math.sin(phase) * attack * decay * 0.72

        # Tiny soft paper tap transient
        noise = rng.uniform(-1.0, 1.0)
        lp = lp + 0.16 * (noise - lp)
        tap = lp * math.exp(-t * 140.0) * 0.25

        out.append(tone + tap)
    return out


def make_paper_whoosh(duration_s: float = 0.22) -> list[float]:
    n = int(SAMPLE_RATE * duration_s)
    rng = random.Random(108)
    lp1 = 0.0
    lp2 = 0.0
    out: list[float] = []
    for i in range(n):
        u = i / max(1, n - 1)
        # Smooth Hann swell
        env = 0.5 * (1.0 - math.cos(2.0 * math.pi * u))
        # Subtle warm air sweep cutoff modulation
        alpha = 0.06 + 0.10 * math.sin(math.pi * u)
        noise = rng.uniform(-1.0, 1.0)
        lp1 = lp1 + alpha * (noise - lp1)
        lp2 = lp2 + (alpha * 1.4) * (lp1 - lp2)
        out.append(lp2 * env * 1.65)
    return out


def make_pen_stroke(duration_s: float = 0.18) -> list[float]:
    n = int(SAMPLE_RATE * duration_s)
    rng = random.Random(77)
    lp = 0.0
    hp_prev = 0.0
    x_prev = 0.0
    out: list[float] = []
    for i in range(n):
        u = i / max(1, n - 1)
        env = math.sin(math.pi * u) ** 1.35
        raw = rng.uniform(-1.0, 1.0)
        # Gentle high-pass then low-pass for felt-tip paper texture
        hp = 0.85 * (hp_prev + raw - x_prev)
        hp_prev = hp
        x_prev = raw
        lp = lp + 0.22 * (hp - lp)
        out.append(lp * env * 0.95)
    return out


def main() -> None:
    out_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "public", "sfx")
    assets = {
        "soft-pop.wav": make_soft_pop(),
        "paper-whoosh.wav": make_paper_whoosh(),
        "pen-stroke.wav": make_pen_stroke(),
    }
    for name, samples in assets.items():
        target = os.path.join(out_dir, name)
        write_wav(target, samples)
        print(f"Generated {target} ({len(samples)} samples)")


if __name__ == "__main__":
    main()
