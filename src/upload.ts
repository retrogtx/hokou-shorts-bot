import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { google } from "googleapis";
import { config } from "./config.js";

const POSTED_PATH = path.join(config.root, "posted.json");
const PER_RUN = Number(process.env.YT_PER_RUN ?? 3);

type Posted = { uploaded: Record<string, { videoId: string; at: string }> };

async function loadPosted(): Promise<Posted> {
  try {
    const raw = await fsp.readFile(POSTED_PATH, "utf8");
    return JSON.parse(raw) as Posted;
  } catch {
    return { uploaded: {} };
  }
}

async function savePosted(p: Posted): Promise<void> {
  await fsp.writeFile(POSTED_PATH, JSON.stringify(p, null, 2));
}

async function pickNext(posted: Posted, n: number): Promise<string[]> {
  const files = await fsp.readdir(config.outputDir);
  const candidates = await Promise.all(
    files
      .filter((f) => f.endsWith(".mp4"))
      .filter((f) => !posted.uploaded[path.basename(f, ".mp4")])
      .map(async (f) => {
        const p = path.join(config.outputDir, f);
        const stat = await fsp.stat(p);
        return { p, mtime: stat.mtimeMs };
      }),
  );
  candidates.sort((a, b) => a.mtime - b.mtime);
  return candidates.slice(0, n).map((c) => c.p);
}

function makeMetadata(id: string): { title: string; description: string; tags: string[] } {
  const title = (process.env.YT_TITLE ?? "Satisfying 3D Animation #shorts").slice(0, 95);
  const description =
    process.env.YT_DESCRIPTION ??
    "Daily satisfying 3D animation shorts.\n\n#shorts #3d #animation #satisfying";
  const tags = (process.env.YT_TAGS ?? "shorts,3d,animation,satisfying")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  return { title: `${title} [${id}]`.slice(0, 100), description, tags };
}

async function uploadOne(
  youtube: ReturnType<typeof google.youtube>,
  filePath: string,
): Promise<string> {
  const id = path.basename(filePath, ".mp4");
  const meta = makeMetadata(id);
  const fileSize = (await fsp.stat(filePath)).size;

  const res = await youtube.videos.insert(
    {
      part: ["snippet", "status"],
      notifySubscribers: false,
      requestBody: {
        snippet: {
          title: meta.title,
          description: meta.description,
          tags: meta.tags,
          categoryId: "24",
        },
        status: {
          privacyStatus: process.env.YT_PRIVACY ?? "public",
          selfDeclaredMadeForKids: false,
        },
      },
      media: { body: fs.createReadStream(filePath) },
    },
    {
      onUploadProgress: (evt: { bytesRead: number }) => {
        const pct = ((evt.bytesRead / fileSize) * 100).toFixed(0);
        process.stdout.write(`\r[upload] ${id} ${pct}%`);
      },
    },
  );
  process.stdout.write("\n");

  const videoId = res.data.id;
  if (!videoId) throw new Error(`No video id returned for ${id}`);
  return videoId;
}

async function main(): Promise<void> {
  const clientId = process.env.YT_CLIENT_ID;
  const clientSecret = process.env.YT_CLIENT_SECRET;
  const refreshToken = process.env.YT_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("Missing YT_CLIENT_ID / YT_CLIENT_SECRET / YT_REFRESH_TOKEN in env.");
  }

  const oauth2 = new google.auth.OAuth2(clientId, clientSecret);
  oauth2.setCredentials({ refresh_token: refreshToken });
  const youtube = google.youtube({ version: "v3", auth: oauth2 });

  const posted = await loadPosted();
  const next = await pickNext(posted, PER_RUN);
  if (next.length === 0) {
    console.log("[upload] nothing left to upload");
    return;
  }

  console.log(`[upload] uploading ${next.length} clip(s)`);
  for (const filePath of next) {
    const id = path.basename(filePath, ".mp4");
    try {
      const videoId = await uploadOne(youtube, filePath);
      posted.uploaded[id] = { videoId, at: new Date().toISOString() };
      await savePosted(posted);
      console.log(`[upload] ${id} → https://youtu.be/${videoId}`);
    } catch (err) {
      console.error(`[upload] failed on ${id}:`, (err as Error).message);
    }
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
