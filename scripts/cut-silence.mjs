#!/usr/bin/env node
/**
 * Detects and cuts speech silences/breath gaps longer than 0.3s using FFmpeg,
 * emits a trimmed MP4 plus a JSON timeline with 3-5s visual beat suggestions.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function printHelp() {
  console.log(`Usage:
  node scripts/cut-silence.mjs <input> [options]

Options:
  --out <path>          Output trimmed video path (default: <dir>/<name>-trimmed.mp4)
  --json <path>         Output timeline JSON path (default: <dir>/<name>-timeline.json)
  --min-silence <sec>   Minimum silence duration to cut (default: 0.3)
  --threshold <dB>      Silence noise threshold for ffmpeg (default: -32dB)
  --pad <sec>           Safety pad kept around speech edges (default: 0.04)
  --fps <number>        Target FPS for frame & beat calculation (default: 30)
  --dry-run             Analyze silences and write JSON only without rendering MP4
  --help, -h            Show this help message
`);
}

function resolveFfmpeg() {
  const bundled = path.resolve(
    process.cwd(),
    'node_modules',
    '@remotion',
    'compositor-win32-x64-msvc',
    'ffmpeg.exe',
  );
  if (fs.existsSync(bundled)) {
    return bundled;
  }
  return 'ffmpeg';
}

function parseArgs(argv) {
  const args = {
    input: null,
    out: null,
    json: null,
    minSilence: 0.3,
    threshold: '-32dB',
    pad: 0.04,
    fps: 30,
    dryRun: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') {
      args.help = true;
    } else if (token === '--dry-run') {
      args.dryRun = true;
    } else if (token === '--out') {
      args.out = argv[++i];
    } else if (token === '--json') {
      args.json = argv[++i];
    } else if (token === '--min-silence') {
      args.minSilence = Number(argv[++i]);
    } else if (token === '--threshold') {
      args.threshold = argv[++i];
    } else if (token === '--pad') {
      args.pad = Number(argv[++i]);
    } else if (token === '--fps') {
      args.fps = Number(argv[++i]);
    } else if (!token.startsWith('-') && !args.input) {
      args.input = token;
    } else {
      throw new Error(`Unknown or unexpected argument: ${token}`);
    }
  }
  return args;
}

function parseDurationSeconds(stderr) {
  const match = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  const s = Number(match[3]);
  return h * 3600 + m * 60 + s;
}

function parseSilences(stderr, totalDuration) {
  const silences = [];
  let currentStart = null;

  for (const line of stderr.split(/\r?\n/)) {
    const startMatch = line.match(/silence_start:\s*([0-9.]+)/);
    if (startMatch) {
      currentStart = Number(startMatch[1]);
      continue;
    }
    const endMatch = line.match(
      /silence_end:\s*([0-9.]+)\s*\|\s*silence_duration:\s*([0-9.]+)/,
    );
    if (endMatch) {
      const end = Number(endMatch[1]);
      const duration = Number(endMatch[2]);
      const start = currentStart !== null ? currentStart : Math.max(0, end - duration);
      silences.push({ start, end, duration });
      currentStart = null;
    }
  }

  if (currentStart !== null && totalDuration !== null && totalDuration > currentStart) {
    silences.push({
      start: currentStart,
      end: totalDuration,
      duration: totalDuration - currentStart,
    });
  }

  return silences;
}

function buildKeptSegments(silences, totalDuration, pad) {
  const kept = [];
  let cursor = 0;

  for (const s of silences) {
    const segStart = Math.max(0, cursor);
    const segEnd = Math.min(totalDuration, s.start + pad);
    if (segEnd - segStart > 0.04) {
      kept.push({ start: Number(segStart.toFixed(3)), end: Number(segEnd.toFixed(3)) });
    }
    cursor = Math.max(cursor, s.end - pad);
  }

  if (totalDuration - cursor > 0.04) {
    kept.push({
      start: Number(Math.max(0, cursor).toFixed(3)),
      end: Number(totalDuration.toFixed(3)),
    });
  }

  return kept;
}

function buildVisualBeatSuggestions(trimmedDuration, intervalSec = 4.0) {
  const scenes = ['typography', 'cards', 'diagram', 'table'];
  const backgrounds = ['#F3EFE6', '#EAE2D3', '#D8D0E5', '#2B231D'];
  const beats = [];
  let t = 0;
  let idx = 0;
  while (t < trimmedDuration) {
    const end = Math.min(trimmedDuration, Number((t + intervalSec).toFixed(3)));
    beats.push({
      index: idx,
      startSec: Number(t.toFixed(3)),
      endSec: end,
      recommendedVisual: scenes[idx % scenes.length],
      recommendedBackground: backgrounds[idx % backgrounds.length],
    });
    t = end;
    idx++;
  }
  return beats;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    process.exit(0);
  }
  if (!opts.input) {
    printHelp();
    console.error('Error: <input> file path is required.');
    process.exit(1);
  }

  const inputPath = path.resolve(opts.input);
  if (!fs.existsSync(inputPath)) {
    console.error(`Error: Input file not found: ${inputPath}`);
    process.exit(1);
  }

  const parsed = path.parse(inputPath);
  const outPath = path.resolve(
    opts.out ?? path.join(parsed.dir, `${parsed.name}-trimmed.mp4`),
  );
  const jsonPath = path.resolve(
    opts.json ?? path.join(parsed.dir, `${parsed.name}-timeline.json`),
  );

  const ffmpeg = resolveFfmpeg();
  console.log(`[cut-silence] FFmpeg: ${ffmpeg}`);
  console.log(
    `[cut-silence] Analyzing silences > ${opts.minSilence}s (threshold ${opts.threshold})...`,
  );

  const detect = spawnSync(
    ffmpeg,
    [
      '-hide_banner',
      '-i',
      inputPath,
      '-af',
      `silencedetect=noise=${opts.threshold}:d=${opts.minSilence}`,
      '-f',
      'null',
      '-',
    ],
    { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 },
  );

  if (detect.error) {
    console.error(`[cut-silence] Failed to execute FFmpeg: ${detect.error.message}`);
    process.exit(1);
  }

  const stderr = detect.stderr ?? '';
  const totalDuration = parseDurationSeconds(stderr);
  if (totalDuration === null) {
    console.error('[cut-silence] Could not parse media duration from FFmpeg output.');
    console.error(stderr);
    process.exit(1);
  }

  const silences = parseSilences(stderr, totalDuration);
  const kept = buildKeptSegments(silences, totalDuration, opts.pad);

  let trimmedCursor = 0;
  const timelineSegments = kept.map((seg, i) => {
    const dur = Number((seg.end - seg.start).toFixed(3));
    const entry = {
      index: i,
      sourceStart: seg.start,
      sourceEnd: seg.end,
      trimmedStart: Number(trimmedCursor.toFixed(3)),
      trimmedEnd: Number((trimmedCursor + dur).toFixed(3)),
      duration: dur,
      startFrame: Math.round(trimmedCursor * opts.fps),
      endFrame: Math.round((trimmedCursor + dur) * opts.fps),
    };
    trimmedCursor += dur;
    return entry;
  });

  const payload = {
    input: inputPath,
    output: opts.dryRun ? null : outPath,
    fps: opts.fps,
    minSilenceSec: opts.minSilence,
    threshold: opts.threshold,
    padSec: opts.pad,
    originalDurationSec: Number(totalDuration.toFixed(3)),
    trimmedDurationSec: Number(trimmedCursor.toFixed(3)),
    removedSilences: silences,
    keptSegments: timelineSegments,
    visualBeatsEvery4s: buildVisualBeatSuggestions(trimmedCursor, 4.0),
  };

  fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
  fs.writeFileSync(jsonPath, JSON.stringify(payload, null, 2), 'utf8');
  console.log(
    `[cut-silence] Found ${silences.length} silence(s) > ${opts.minSilence}s; kept ${kept.length} speech segment(s) (${payload.originalDurationSec}s -> ${payload.trimmedDurationSec}s).`,
  );
  console.log(`[cut-silence] Timeline JSON written to: ${jsonPath}`);

  if (opts.dryRun) {
    return;
  }

  if (kept.length === 0) {
    console.error('[cut-silence] No speech segments remained after filtering.');
    process.exit(1);
  }

  const filterParts = [];
  const concatInputs = [];
  kept.forEach((seg, idx) => {
    filterParts.push(
      `[0:v]trim=start=${seg.start}:end=${seg.end},setpts=PTS-STARTPTS[v${idx}]`,
    );
    filterParts.push(
      `[0:a]atrim=start=${seg.start}:end=${seg.end},asetpts=PTS-STARTPTS[a${idx}]`,
    );
    concatInputs.push(`[v${idx}][a${idx}]`);
  });
  filterParts.push(
    `${concatInputs.join('')}concat=n=${kept.length}:v=1:a=1[outv][outa]`,
  );

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  console.log(`[cut-silence] Rendering trimmed MP4 to: ${outPath}`);
  const render = spawnSync(
    ffmpeg,
    [
      '-y',
      '-hide_banner',
      '-i',
      inputPath,
      '-filter_complex',
      filterParts.join(';'),
      '-map',
      '[outv]',
      '-map',
      '[outa]',
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '18',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      outPath,
    ],
    { encoding: 'utf8', stdio: 'inherit' },
  );

  if (render.status !== 0) {
    process.exit(render.status ?? 1);
  }
  console.log(`[cut-silence] Done: ${outPath}`);
}

main();
