import fs from "node:fs/promises";
import path from "node:path";
import { config } from "./config.js";
import { run } from "./run.js";

export async function scrape(query: string, count: number): Promise<string[]> {
  await fs.mkdir(config.rawDir, { recursive: true });

  // YouTube search URL with the "short videos" (<4min) filter applied (sp=EgIYAQ%253D%253D)
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=EgIYAQ%253D%253D`;

  const args = [
    searchUrl,
    "--match-filter",
    "duration <= 65 & duration >= 3",
    "--playlist-end",
    String(count * 3),
    "--max-downloads",
    String(count),
    "-f",
    "bv*+ba/b",
    "--merge-output-format",
    "mp4",
    "-o",
    path.join(config.rawDir, "%(id)s.%(ext)s"),
    "--no-warnings",
    "--ignore-errors",
    "--retries",
    "3",
    "--no-update",
    "--cookies-from-browser",
    config.cookiesFromBrowser,
    "--remote-components",
    "ejs:github",
    "--sleep-requests",
    "1",
    "--sleep-interval",
    "2",
    "--max-sleep-interval",
    "6",
  ];

  console.log(`[scrape] yt-dlp ${args.join(" ")}`);
  try {
    await run("yt-dlp", args);
  } catch (err) {
    console.warn(`[scrape] yt-dlp finished with errors: ${(err as Error).message}`);
  }

  const files = (await fs.readdir(config.rawDir))
    .filter((f) => f.endsWith(".mp4"))
    .map((f) => path.join(config.rawDir, f));

  console.log(`[scrape] downloaded ${files.length} clips`);
  return files;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const query = process.argv[2] ?? config.query;
  const count = Number(process.argv[3] ?? config.count);
  scrape(query, count).catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
}
