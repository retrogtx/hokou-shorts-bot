import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const config = {
  root,
  query: "satisfying 3d animation",
  count: 100,
  clipSeconds: 2,
  width: 1080,
  height: 1920,
  fps: 30,
  // Browser to pull YouTube cookies from. Override with HOKOU_BROWSER env var.
  // yt-dlp supports: chrome, chromium, edge, firefox, safari, brave, opera, vivaldi, whale.
  cookiesFromBrowser: process.env.HOKOU_BROWSER ?? "chrome",
  rawDir: path.join(root, "raw"),
  trimmedDir: path.join(root, "trimmed"),
  outputDir: path.join(root, "output"),
  ctaPath: path.join(root, "assets", "cta.mp4"),
  ctaNormalizedPath: path.join(root, "assets", "cta.normalized.mp4"),
} as const;
