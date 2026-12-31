#!/usr/bin/env python3
"""
Pure-stdlib ambient background music generator for Motion Studio.
Synthesizes warm, royalty-free stereo tracks (winter-cozy, lofi-chill,
cinematic-ambient, upbeat-minimal) with zero third-party Python deps.
"""
import argparse
import math
import os
import shutil
import struct
import subprocess
import tempfile
import wave
from pathlib import Path

SR = 44100


def note_freq(midi: float) -> float:
    return 440.0 * (2.0 ** ((midi - 69.0) / 12.0))


def synthesize_mood(mood: str, duration_sec: float) -> tuple[list[float], list[float]]:
    n_samples = max(SR, int(duration_sec * SR))
    left = [0.0] * n_samples
    right = [0.0] * n_samples

    if mood == "winter-cozy":
        # Warm Cmaj9 -> Am9 -> Fmaj7 -> G6 holiday/winter progression + soft celesta bells
        chords = [
            [48, 55, 59, 62, 64],
            [45, 52, 55, 59, 60],
            [41, 48, 52, 55, 57],
            [43, 50, 52, 55, 59],
        ]
        melody = [76, 79, 74, 72, 71, 72, 74, 67, 72, 74, 76, 79, 74, 72, 71, 72]
        chord_len = 4.0
        bell_step = 1.0
    elif mood == "lofi-chill":
        chords = [
            [50, 53, 57, 60, 64],
            [43, 47, 50, 53, 57],
            [48, 52, 55, 59, 62],
            [45, 48, 52, 55, 59],
        ]
        melody = [72, 69, 67, 69, 71, 67, 64, 67]
        chord_len = 3.2
        bell_step = 1.6
    elif mood == "cinematic-ambient":
        chords = [
            [45, 52, 57, 60, 64],
            [41, 48, 53, 57, 60],
            [48, 55, 60, 64, 67],
            [43, 50, 55, 59, 62],
        ]
        melody = [64, 67, 72, 71, 69, 67, 64, 62]
        chord_len = 5.0
        bell_step = 2.5
    else:  # upbeat-minimal
        chords = [
            [48, 52, 55, 59],
            [43, 47, 50, 55],
            [45, 48, 52, 57],
            [41, 45, 48, 52],
        ]
        melody = [72, 76, 79, 76, 74, 71, 74, 79]
        chord_len = 2.0
        bell_step = 0.5

    # Warm pad chords
    chord_samples = int(chord_len * SR)
    total_chords = math.ceil(duration_sec / chord_len)
    for ci in range(total_chords):
        notes = chords[ci % len(chords)]
        start = ci * chord_samples
        end = min(n_samples, start + chord_samples + int(0.8 * SR))
        freqs = [note_freq(m) for m in notes]
        for i in range(start, end):
            t = (i - start) / SR
            env = min(1.0, t / 0.6) * max(0.0, 1.0 - max(0.0, t - chord_len + 0.4) / 1.2)
            s_l = 0.0
            s_r = 0.0
            for idx, f in enumerate(freqs):
                detune = 1.0 + (idx - 2) * 0.0012
                w = math.sin(2.0 * math.pi * f * t) + 0.25 * math.sin(2.0 * math.pi * f * 2.0 * t)
                w2 = math.sin(2.0 * math.pi * f * detune * t)
                pan = 0.35 + (idx / max(1, len(freqs) - 1)) * 0.3
                s_l += w * (1.0 - pan) * 0.075
                s_r += w2 * pan * 0.075
            left[i] += s_l * env
            right[i] += s_r * env

    # Delicate celesta / bell motif
    bell_samples = int(bell_step * SR)
    total_bells = math.ceil(duration_sec / bell_step)
    bell_decay = 2.8 if mood == "winter-cozy" else 3.6
    for bi in range(total_bells):
        midi = melody[bi % len(melody)]
        f = note_freq(midi)
        start = bi * bell_samples + (int(0.04 * SR) if bi % 2 == 1 else 0)
        if start >= n_samples:
            break
        end = min(n_samples, start + int(1.6 * SR))
        pan = 0.42 if bi % 2 == 0 else 0.58
        amp = 0.14 if mood == "winter-cozy" else 0.09
        for i in range(start, end):
            t = (i - start) / SR
            env = min(1.0, t / 0.015) * math.exp(-t * bell_decay)
            tone = (
                math.sin(2.0 * math.pi * f * t)
                + 0.35 * math.sin(2.0 * math.pi * f * 2.0 * t) * math.exp(-t * 5.0)
                + 0.12 * math.sin(2.0 * math.pi * f * 3.0 * t) * math.exp(-t * 9.0)
            )
            val = tone * env * amp
            left[i] += val * (1.0 - pan) * 2.0
            right[i] += val * pan * 2.0

    # Global fade-in / fade-out + gentle soft-clip limiter
    fade_in = min(int(1.2 * SR), n_samples // 4)
    fade_out = min(int(2.0 * SR), n_samples // 3)
    for i in range(n_samples):
        g = 1.0
        if i < fade_in:
            g *= i / max(1, fade_in)
        if i >= n_samples - fade_out:
            g *= (n_samples - 1 - i) / max(1, fade_out)
        left[i] = math.tanh(left[i] * g * 1.15) * 0.85
        right[i] = math.tanh(right[i] * g * 1.15) * 0.85

    return left, right


def write_wav(path: Path, left: list[float], right: list[float]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        buf = bytearray()
        for l_val, r_val in zip(left, right):
            li = max(-32767, min(32767, int(l_val * 32767)))
            ri = max(-32767, min(32767, int(r_val * 32767)))
            buf += struct.pack("<hh", li, ri)
        wf.writeframes(bytes(buf))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--mood", default="winter-cozy")
    ap.add_argument("--duration", type=float, default=20.0)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    duration = max(3.0, min(300.0, args.duration))

    left, right = synthesize_mood(args.mood, duration)

    if out_path.suffix.lower() == ".wav":
        write_wav(out_path, left, right)
    else:
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
            tmp_wav = Path(tf.name)
        try:
            write_wav(tmp_wav, left, right)
            ffmpeg = shutil.which("ffmpeg")
            if not ffmpeg:
                # Fallback to wav if ffmpeg unavailable
                wav_fallback = out_path.with_suffix(".wav")
                os.replace(tmp_wav, wav_fallback)
                print(f"Generated (wav fallback): {wav_fallback}")
                return
            subprocess.check_call(
                [
                    ffmpeg, "-y", "-hide_banner", "-loglevel", "error",
                    "-i", str(tmp_wav),
                    "-c:a", "aac", "-b:a", "160k", "-ar", "44100", "-ac", "2",
                    str(out_path),
                ]
            )
        finally:
            if tmp_wav.exists():
                tmp_wav.unlink()

    print(f"Generated music ({args.mood}, {duration:.1f}s) -> {out_path} ({out_path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
