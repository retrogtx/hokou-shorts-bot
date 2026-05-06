# hokou-shorts-bot

Scrapes short YouTube videos for a query, trims each to a fixed length, appends a CTA outro, and drip-uploads the results back to YouTube as Shorts on a schedule.

## Pipeline

1. **scrape** — `yt-dlp` pulls the top results matching `config.query` (default: `"satisfying 3d animation"`) into `raw/`. Filtered to clips between 3s and 65s.
2. **process** — `ffmpeg` normalizes each clip to 1080×1920 @ 30fps, trims to `clipSeconds` (default 2s), then concats the prebuilt `assets/cta.mp4` outro. Output lands in `output/`.
3. **upload** — picks the N oldest unposted clips from `output/` and uploads them to YouTube via the Data API. Tracks what's been posted in `posted.json`.

## Setup

```bash
npm install
cp .env.example .env   # fill in YouTube OAuth credentials
```

Requires `yt-dlp` and `ffmpeg` on `PATH`:

```bash
brew install yt-dlp ffmpeg
```

`yt-dlp` reads cookies from your browser (default Chrome — override with `HOKOU_BROWSER`, e.g. `firefox`, `safari`, `brave`).

Drop your CTA outro at `assets/cta.mp4`. It will be normalized once on first run.

### YouTube auth

```bash
npm run youtube-auth
```

Walks the OAuth flow and prints a refresh token. Paste it into `.env` as `YT_REFRESH_TOKEN`.

## Usage

```bash
npm run scrape                       # download raw clips
npm run process                      # trim + add CTA
npm run run                          # scrape + process in one shot
npm run upload                       # upload YT_PER_RUN clips (default 3)
```

Override the query and count:

```bash
npm run run -- "satisfying 3d animation" 100
```

## Scheduled uploads (macOS)

`com.hokou.upload.plist` runs `npm run upload` daily at 09:00 local. Install with:

```bash
cp com.hokou.upload.plist ~/Library/LaunchAgents/
launchctl load ~/Library/LaunchAgents/com.hokou.upload.plist
```

Logs go to `upload.log` / `upload.err.log` in the project root.

## Env

| Var | Purpose |
| --- | --- |
| `YT_CLIENT_ID` / `YT_CLIENT_SECRET` | OAuth client from Google Cloud Console |
| `YT_REFRESH_TOKEN` | Produced by `npm run youtube-auth` |
| `YT_PRIVACY` | `public`, `unlisted`, or `private` |
| `YT_PER_RUN` | How many clips to upload per `npm run upload` |
| `YT_TITLE` / `YT_DESCRIPTION` / `YT_TAGS` | Metadata applied to every upload |
| `HOKOU_BROWSER` | Browser yt-dlp pulls cookies from (default `chrome`) |

## Layout

```
raw/        # downloaded source clips (gitignored)
trimmed/    # normalized + trimmed intermediates (gitignored)
output/     # final clip + CTA, ready to upload (gitignored)
assets/     # cta.mp4 lives here (mp4/mov gitignored)
posted.json # upload ledger
```
