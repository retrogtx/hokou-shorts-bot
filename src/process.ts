import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { config } from "./config.js";
import { run } from "./run.js";

const NORMALIZE_VF = `scale=${config.width}:${config.height}:force_original_aspect_ratio=increase,crop=${config.width}:${config.height},fps=${config.fps},setsar=1`;

async function exists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function normalizeAndTrim(input: string, output: string): Promise<void> {
  await run("ffmpeg", [
    "-y",
    "-loglevel",
    "error",
    "-i",
    input,
    "-t",
    String(config.clipSeconds),
    "-vf",
    NORMALIZE_VF,
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "20",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-ar",
    "48000",
    "-ac",
    "2",
    "-b:a",
    "128k",
    "-movflags",
    "+faststart",
    output,
  ]);
}

async function normalizeCta(): Promise<string> {
  if (!(await exists(config.ctaPath))) {
    throw new Error(
      `CTA video not found at ${config.ctaPath}. Drop your prebuilt CTA mp4 there and re-run.`,
    );
  }
  if (await exists(config.ctaNormalizedPath)) return config.ctaNormalizedPath;

  console.log("[process] normalizing CTA once");
  await run("ffmpeg", [
    "-y",
    "-loglevel",
    "error",
    "-i",
    config.ctaPath,
    "-vf",
    NORMALIZE_VF,
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "20",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-ar",
    "48000",
    "-ac",
    "2",
    "-b:a",
    "128k",
    "-movflags",
    "+faststart",
    config.ctaNormalizedPath,
  ]);
  return config.ctaNormalizedPath;
}

async function concat(trimmed: string, cta: string, output: string): Promise<void> {
  const list = path.join(os.tmpdir(), `concat-${path.basename(trimmed, ".mp4")}.txt`);
  const body =
    `file '${trimmed.replace(/'/g, "'\\''")}'\n` +
    `file '${cta.replace(/'/g, "'\\''")}'\n`;
  await fs.writeFile(list, body);
  try {
    await run("ffmpeg", [
      "-y",
      "-loglevel",
      "error",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      list,
      "-c",
      "copy",
      "-movflags",
      "+faststart",
      output,
    ]);
  } finally {
    await fs.unlink(list).catch(() => {});
  }
}

export async function processAll(): Promise<string[]> {
  await fs.mkdir(config.trimmedDir, { recursive: true });
  await fs.mkdir(config.outputDir, { recursive: true });

  const cta = await normalizeCta();

  const raws = (await fs.readdir(config.rawDir))
    .filter((f) => f.endsWith(".mp4"))
    .map((f) => path.join(config.rawDir, f));

  if (raws.length === 0) {
    console.warn("[process] no raw clips found — run scrape first");
    return [];
  }

  const outputs: string[] = [];
  for (let i = 0; i < raws.length; i++) {
    const raw = raws[i]!;
    const id = path.basename(raw, ".mp4");
    const trimmed = path.join(config.trimmedDir, `${id}.mp4`);
    const out = path.join(config.outputDir, `${id}.mp4`);

    if (await exists(out)) {
      console.log(`[${i + 1}/${raws.length}] skip ${id} (already done)`);
      outputs.push(out);
      continue;
    }

    try {
      console.log(`[${i + 1}/${raws.length}] processing ${id}`);
      await normalizeAndTrim(raw, trimmed);
      await concat(trimmed, cta, out);
      outputs.push(out);
    } catch (err) {
      console.warn(`[process] failed on ${id}: ${(err as Error).message}`);
    }
  }

  console.log(`[process] produced ${outputs.length} clips → ${config.outputDir}`);
  return outputs;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  processAll().catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
}
