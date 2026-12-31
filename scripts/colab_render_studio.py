import os
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

WORK_DIR = Path("/content/studio")
ZIP_PATH = Path("/content/studio_bundle.zip")
DEPS_MARKER = Path("/tmp/.remotion_studio_deps_ready")


def run(cmd: list[str], cwd: Path | None = None) -> None:
    print(f"$ {' '.join(cmd)}", flush=True)
    proc = subprocess.Popen(
        cmd,
        cwd=str(cwd) if cwd else None,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    assert proc.stdout is not None
    for line in proc.stdout:
        print(line, end="", flush=True)
    rc = proc.wait()
    if rc != 0:
        raise RuntimeError(f"Command failed ({rc}): {' '.join(cmd)}")


def extract_zip_posix(zip_path: Path, target_dir: Path) -> None:
    target_dir.mkdir(parents=True, exist_ok=True)
    root_resolved = target_dir.resolve()
    with zipfile.ZipFile(zip_path, "r") as zf:
        for member in zf.infolist():
            rel = member.filename.replace("\\", "/").lstrip("/")
            if not rel or rel.endswith("/"):
                continue
            dest = (target_dir / rel).resolve()
            if root_resolved not in dest.parents and dest != root_resolved:
                raise RuntimeError(f"Unsafe zip entry: {member.filename}")
            dest.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(member, "r") as src, open(dest, "wb") as dst:
                shutil.copyfileobj(src, dst)


def ensure_system_deps() -> None:
    if DEPS_MARKER.exists() and shutil.which("node") and shutil.which("npm"):
        return

    if shutil.which("node") is None or shutil.which("npm") is None:
        run(
            [
                "bash",
                "-lc",
                "curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && "
                "DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nodejs",
            ]
        )

    run(
        [
            "bash",
            "-lc",
            "DEBIAN_FRONTEND=noninteractive apt-get update -qq && "
            "DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "
            "libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 "
            "libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 "
            "libgbm1 libpango-1.0-0 libcairo2 && "
            "(DEBIAN_FRONTEND=noninteractive apt-get install -y -qq libasound2t64 || "
            "DEBIAN_FRONTEND=noninteractive apt-get install -y -qq libasound2)",
        ]
    )
    DEPS_MARKER.write_text("ok", encoding="utf-8")


def sync_bundle() -> None:
    if not ZIP_PATH.exists():
        raise RuntimeError(f"Missing bundle zip: {ZIP_PATH}")

    # Preserve node_modules across consecutive renders on the same VM
    had_nm = (WORK_DIR / "node_modules" / "remotion").exists()
    extract_zip_posix(ZIP_PATH, WORK_DIR)

    if not had_nm:
        run(["npm", "install", "--no-audit", "--no-fund"], cwd=WORK_DIR)


def stage_audio_if_any(audio_file: str) -> None:
    if not audio_file:
        return
    src = Path("/content") / Path(audio_file).name
    if not src.exists():
        # Maybe already included in zip under public/
        in_bundle = WORK_DIR / "public" / audio_file.replace("\\", "/").lstrip("/")
        if in_bundle.exists():
            return
        raise RuntimeError(f"Missing uploaded audio file: {src}")

    dest = WORK_DIR / "public" / audio_file.replace("\\", "/").lstrip("/")
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dest)


def main() -> None:
    props_rel = os.environ.get("PROPS_PATH", "props/scenes.json")
    audio_file = os.environ.get("AUDIO_FILE", "").strip()
    output_name = os.environ.get("OUTPUT_NAME", "render-out.mp4").strip()
    preview_frames = os.environ.get("PREVIEW_FRAMES", "").strip()
    scale = os.environ.get("SCALE", "").strip()

    out_path = Path("/content") / output_name
    if out_path.exists():
        out_path.unlink()

    print(
        f"[studio] mode={'preview' if preview_frames else 'full'} "
        f"props={props_rel} output={output_name} frames={preview_frames or 'ALL'} scale={scale or '1'}",
        flush=True,
    )

    ensure_system_deps()
    sync_bundle()
    stage_audio_if_any(audio_file)

    entry_file = WORK_DIR / "src" / "index.ts"
    props_file = WORK_DIR / props_rel.replace("\\", "/")
    if not entry_file.is_file():
        raise RuntimeError(f"Entry missing: {entry_file}")
    if not props_file.is_file():
        raise RuntimeError(f"Props JSON missing: {props_file}")

    # Auto-generate ambient/winter music if requested and no custom audio uploaded
    import json
    plan = json.loads(props_file.read_text(encoding="utf-8"))
    if (
        plan.get("musicFile") == "project_assets/bgm_auto.m4a"
        and plan.get("musicMood")
        and plan.get("musicMood") != "none"
    ):
        bgm_out = WORK_DIR / "public" / "project_assets" / "bgm_auto.m4a"
        dur_sec = max(5.0, float(plan.get("durationInFrames", 300)) / float(plan.get("fps", 30)))
        gen_script = WORK_DIR / "scripts" / "generate_music.py"
        if gen_script.is_file() and not bgm_out.exists():
            run(["python3", str(gen_script), "--mood", str(plan["musicMood"]), "--duration", f"{dur_sec:.1f}", "--out", str(bgm_out)])

    cmd = [
        "npx",
        "remotion",
        "render",
        "src/index.ts",
        "StudioComposition",
        str(out_path),
        f"--props={props_rel.replace(chr(92), '/')}",
        "--concurrency=2",
        "--log=info",
    ]
    if preview_frames:
        cmd.append(f"--frames={preview_frames}")
    if scale and scale != "1":
        cmd.append(f"--scale={scale}")

    run(cmd, cwd=WORK_DIR)
    size = out_path.stat().st_size
    print(f"[studio] Rendered -> {out_path} ({size} bytes)", flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"[studio] ERROR: {exc}", file=sys.stderr, flush=True)
        sys.exit(1)
