import http from "node:http";
import { URL } from "node:url";
import { exec } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { google } from "googleapis";
import { config } from "./config.js";

const SCOPES = ["https://www.googleapis.com/auth/youtube.upload"];
const PORT = 53682;

async function main(): Promise<void> {
  const clientId = process.env.YT_CLIENT_ID;
  const clientSecret = process.env.YT_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error(
      "Set YT_CLIENT_ID and YT_CLIENT_SECRET in env (from Google Cloud OAuth Desktop client).",
    );
  }

  const redirectUri = `http://localhost:${PORT}`;
  const oauth2 = new google.auth.OAuth2(clientId, clientSecret, redirectUri);

  const url = oauth2.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: SCOPES,
  });

  const code = await new Promise<string>((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const parsed = new URL(req.url ?? "", redirectUri);
        const c = parsed.searchParams.get("code");
        const err = parsed.searchParams.get("error");
        if (err) {
          res.end(`Auth error: ${err}`);
          server.close();
          reject(new Error(err));
          return;
        }
        if (c) {
          res.end("Authorized. You can close this tab.");
          server.close();
          resolve(c);
        }
      } catch (e) {
        reject(e as Error);
      }
    });
    server.listen(PORT, () => {
      console.log(`Open this URL in your browser to authorize:\n\n${url}\n`);
      exec(`open "${url}"`);
    });
  });

  const { tokens } = await oauth2.getToken(code);
  if (!tokens.refresh_token) {
    throw new Error(
      "No refresh_token returned. Revoke the app at https://myaccount.google.com/permissions and re-run.",
    );
  }

  const envPath = path.join(config.root, ".env");
  const existing = await fs.readFile(envPath, "utf8").catch(() => "");
  const lines = existing.split("\n").filter((l) => !l.startsWith("YT_REFRESH_TOKEN="));
  lines.push(`YT_REFRESH_TOKEN=${tokens.refresh_token}`);
  await fs.writeFile(envPath, lines.filter(Boolean).join("\n") + "\n");

  console.log(`Saved YT_REFRESH_TOKEN to ${envPath}`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
