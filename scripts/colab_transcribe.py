import glob
import os
import site
import subprocess
import sys

WORKER_CODE = r'''
import ctypes
import glob
import json
import os
import subprocess
import time
import wave
from pathlib import Path

import numpy as np


def preload_cuda12_libs() -> None:
    lib_dirs = [p for p in os.environ.get("LD_LIBRARY_PATH", "").split(":") if p]
    patterns = [
        "libcublasLt.so.12*",
        "libcublas.so.12*",
        "libcudnn.so.9*",
        "libcudnn_ops.so.9*",
        "libcudnn_cnn.so.9*",
    ]
    loaded = []
    for d in lib_dirs:
        for pat in patterns:
            for so_path in sorted(glob.glob(os.path.join(d, pat))):
                try:
                    ctypes.CDLL(so_path, mode=ctypes.RTLD_GLOBAL)
                    loaded.append(os.path.basename(so_path))
                except OSError:
                    pass
    if loaded:
        print(f"Preloaded CUDA libs: {', '.join(dict.fromkeys(loaded))}")


preload_cuda12_libs()

from faster_whisper import WhisperModel  # noqa: E402

AUDIO_PATH = os.environ.get("AUDIO_PATH", "/content/speech_for_whisper.mp3")
JSON_OUT = os.environ.get("JSON_OUT", "/content/transcript.json")
TXT_OUT = os.environ.get("TXT_OUT", "/content/transcript.txt")


def fmt_ts(sec: float) -> str:
    m = int(sec // 60)
    s = sec - m * 60
    return f"{m:02d}:{s:05.2f}"


def load_audio_16k_mono(path: str) -> np.ndarray:
    wav_path = "/tmp/whisper_16k.wav"
    subprocess.check_call(
        [
            "ffmpeg",
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            path,
            "-ac",
            "1",
            "-ar",
            "16000",
            "-c:a",
            "pcm_s16le",
            wav_path,
        ]
    )
    with wave.open(wav_path, "rb") as wf:
        frames = wf.readframes(wf.getnframes())
    return np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0


def group_sentences(segments_data: list[dict]) -> list[dict]:
    all_words = []
    for seg in segments_data:
        for w in seg["words"]:
            text = w["word"].strip()
            if not text:
                continue
            all_words.append(
                {
                    "start": round(float(w["start"]), 3),
                    "end": round(float(w["end"]), 3),
                    "word": text,
                    "probability": round(float(w["probability"]), 3),
                }
            )

    sentences = []
    current_words = []
    sentence_idx = 1

    def flush():
        nonlocal sentence_idx, current_words
        if not current_words:
            return
        sentences.append(
            {
                "id": sentence_idx,
                "start": current_words[0]["start"],
                "end": current_words[-1]["end"],
                "duration": round(
                    current_words[-1]["end"] - current_words[0]["start"], 3
                ),
                "text": " ".join(item["word"] for item in current_words),
                "words": current_words,
            }
        )
        sentence_idx += 1
        current_words = []

    for w in all_words:
        if current_words:
            gap = w["start"] - current_words[-1]["end"]
            if gap >= 0.45:
                flush()
        current_words.append(w)
        token = w["word"]
        ends_sentence = token.endswith((".", "?", "!"))
        if ends_sentence or len(current_words) >= 18:
            flush()

    flush()
    return sentences


def main() -> None:
    t0 = time.time()
    audio_array = load_audio_16k_mono(AUDIO_PATH)
    print(f"Loaded audio array: {len(audio_array) / 16000:.2f}s")

    try:
        print("Loading WhisperModel large-v3-turbo (float16)...")
        model = WhisperModel("large-v3-turbo", device="cuda", compute_type="float16")
        model_name = "large-v3-turbo"
    except Exception as exc:
        print(f"Fallback to large-v3 int8_float16 due to: {exc}")
        model = WhisperModel("large-v3", device="cuda", compute_type="int8_float16")
        model_name = "large-v3"

    segments_gen, info = model.transcribe(
        audio_array,
        language="tr",
        beam_size=5,
        word_timestamps=True,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 300},
    )

    segments_data = []
    for idx, seg in enumerate(segments_gen, start=1):
        if idx % 25 == 0:
            print(
                f"Progress: segment {idx} ({seg.end:.1f}s / {len(audio_array) / 16000:.1f}s)",
                flush=True,
            )
        words = []
        if seg.words:
            for w in seg.words:
                words.append(
                    {
                        "start": round(float(w.start), 3),
                        "end": round(float(w.end), 3),
                        "word": w.word,
                        "probability": round(float(w.probability), 3),
                    }
                )
        segments_data.append(
            {
                "id": idx,
                "start": round(float(seg.start), 3),
                "end": round(float(seg.end), 3),
                "text": seg.text.strip(),
                "words": words,
            }
        )

    sentences = group_sentences(segments_data)
    elapsed = round(time.time() - t0, 2)

    payload = {
        "model": model_name,
        "language": info.language,
        "language_probability": round(float(info.language_probability), 4),
        "duration": round(float(info.duration), 3),
        "transcribe_elapsed_sec": elapsed,
        "segment_count": len(segments_data),
        "sentence_count": len(sentences),
        "segments": segments_data,
        "sentences": sentences,
    }

    Path(JSON_OUT).write_text(
        json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    lines = [
        f"[{fmt_ts(s['start'])} - {fmt_ts(s['end'])}] (#{s['id']}) {s['text']}"
        for s in sentences
    ]
    Path(TXT_OUT).write_text("\n".join(lines) + "\n", encoding="utf-8")

    print(
        f"Done in {elapsed}s! {len(segments_data)} segments, {len(sentences)} sentences, audio duration {info.duration:.2f}s"
    )


if __name__ == "__main__":
    main()
'''


def find_nvidia_lib_dirs() -> list[str]:
    roots = list(dict.fromkeys([*site.getsitepackages(), *sys.path]))
    found: list[str] = []
    for root in roots:
        if not root or not os.path.isdir(root):
            continue
        for lib_dir in glob.glob(os.path.join(root, "nvidia", "*", "lib")):
            if os.path.isdir(lib_dir) and lib_dir not in found:
                found.append(lib_dir)
    return found


def launch() -> None:
    try:
        import torch
        if torch.cuda.is_available():
            print(f"GPU: {torch.cuda.get_device_name(0)}")
    except Exception:
        pass

    print("Installing faster-whisper + CUDA 12 runtime libs (cublas/cudnn)...")
    subprocess.check_call(
        [
            sys.executable,
            "-m",
            "pip",
            "install",
            "-q",
            "faster-whisper",
            "nvidia-cublas-cu12",
            "nvidia-cudnn-cu12",
        ]
    )

    lib_dirs = find_nvidia_lib_dirs()
    env = os.environ.copy()
    existing_ld = env.get("LD_LIBRARY_PATH", "")
    env["LD_LIBRARY_PATH"] = ":".join(
        [*lib_dirs, *([existing_ld] if existing_ld else [])]
    )
    print(f"Discovered NVIDIA lib dirs: {lib_dirs}")

    worker_path = "/tmp/run_whisper_worker.py"
    with open(worker_path, "w", encoding="utf-8") as f:
        f.write(WORKER_CODE)

    proc = subprocess.Popen(
        [sys.executable, "-u", worker_path],
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    assert proc.stdout is not None
    for line in proc.stdout:
        print(line, end="", flush=True)
    ret = proc.wait()
    if ret != 0:
        raise RuntimeError(f"Whisper worker exited with code {ret}")


if __name__ == "__main__":
    launch()
