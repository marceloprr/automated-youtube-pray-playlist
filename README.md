# Vigil

An agent that keeps two YouTube prayer playlists up to date for you, every day.

- **Oração da Manhã** — today's episode of *Programa Manhã de luz com Pe. Alex Nogueira* from
  [Educadora FM 90.9 de Jacarezinho-PR](https://www.youtube.com/@RadioEducadoradeJacarezinho),
  followed by *Oração da Couraça de São Patrício*, *Consagração a São José*, and — on weekdays —
  *Milagroso Terço de Nossa Senhora Desatadora dos Nós* as the last video.
- **Oração da Tarde** — *"Boa noite, meu Jesus"* from
  [Padre Alex Nogueira](https://www.youtube.com/@padrealexnogueira), picked up as soon as it is
  published, then *Terço da Divina Providência*, which stays the last video even when a novena is added.

Each routine has its own build time and time zone. At that moment the agent fetches the latest
uploads from the channels you follow, keeps only the ones that are actually from today, drops them
into the order you defined alongside your pinned videos, and reconciles the YouTube playlist with
the smallest possible set of add / remove / reorder calls. If today's video is not up yet it leaves
the playlist alone and checks again every ten minutes until it appears.

## Running it

```bash
npm install
npm run dev
```

Open <http://localhost:43117>. No credentials are needed to try it.

## Reading YouTube without an API key

Every channel on YouTube publishes a public Atom feed of its recent uploads, and every video's title
and thumbnail are available through oEmbed. The agent reads both, so out of the box it sees the real
episode that went up this morning — no API key, no quota, nothing to configure. Set
`YOUTUBE_API_KEY` if you would rather go through the YouTube Data API; the feeds are used only as
the default.

Writing is the part that needs your account. Until OAuth is configured the agent builds its
playlists **locally** (stored in `data/store.json`) and the header shows *Preview mode*, so you can
watch it pick today's videos and put them in order before anything touches YouTube.

## Listening before you connect an account

Every routine card has a **Listen** button. It hands today's video ids to YouTube's
`watch_videos` endpoint, which assembles a throwaway playlist and starts playing it — no account, no
saved playlist, works on a phone. That means the agent is useful from the first minute; connecting
your account later just means the playlist becomes a permanent, bookmarkable one on your channel.

## Connecting your YouTube account

Copy `.env.example` to `.env.local` and fill it in.

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project and enable the
   **YouTube Data API v3**.
2. Create an **OAuth client ID** of type *Web application* and add
   `http://localhost:43128/callback` as an authorized redirect URI. Set `YOUTUBE_CLIENT_ID` and
   `YOUTUBE_CLIENT_SECRET`.
3. Run the one-off consent flow and paste the token it prints into `.env.local`:

   ```bash
   npm run youtube:auth
   ```

4. Restart the dev server. The badge in the header switches to *Connected to YouTube* and the agent
   starts writing real playlists on your account.

A brand-new Google Cloud project is in "testing" mode, which expires refresh tokens after seven
days. Add yourself as a test user and publish the app (no verification is required for personal use
of your own account) to get a token that lasts.

## How a routine is put together

A routine is an ordered list of **slots**. Each slot resolves to zero or more videos when the agent
runs:

| Slot type | What it does |
| --- | --- |
| Daily | Uploads from one channel, filtered by age and optionally by title |
| Fixed | One specific video, always in the same place |

The morning routine ships as *Manhã de Luz → Couraça de São Patrício → Consagração a São José →
Milagroso Terço de Nossa Senhora Desatadora dos Nós* on weekdays, so only the first slot changes
from day to day. The afternoon one watches Padre Alex for *"Boa noite, meu Jesus"* (around 15:45),
then pins *Terço da Divina Providência* last — that closer stays after any novena added later. Both routines are editable in the UI — add channels by
handle, link or name, pin videos by link, and reorder the slots.

Per-slot settings worth knowing:

- **Uploaded within** — how fresh a video has to be to count as "today's". A 20-hour window means a
  video from yesterday morning will not sneak into today's playlist.
- **Title must contain** — plain text, or a `/regex/` if you need it. Accents are ignored, so
  `manhã de luz` and `manha de luz` both match. Useful when a channel posts several kinds of videos
  and you only want one of them.
- **If several match** — keep the most recent upload (default) or the oldest. Use oldest for
  seasonal series that exist in more than one year.
- **Finished date** — optional end date (`activeUntil`) for Daily or Fixed slots. After that day
  in the routine timezone the slot is skipped, so seasonal novenas stop without a manual cleanup.
- **Required** — when checked, the agent refuses to publish an incomplete playlist and retries
  instead. Uncheck it for optional extras.

Playlist titles and descriptions are templates. Available placeholders: `{date}`, `{date_short}`,
`{weekday}`, `{count}`, `{duration}`, `{tracklist}`, `{timestamp}`. Dates are rendered in the routine's language,
Portuguese by default — *Oração da Manhã — sexta-feira, 28 de agosto de 2026*.

You can either keep refreshing one playlist forever (default — the link you bookmark never changes)
or create a new dated playlist each day, which leaves you with an archive.

## Running it every day

There are three ways to keep the agent working, depending on what you have to run it on.

### Getting this onto GitHub

The scheduled workflow below only runs if the code is on GitHub, so if this repository lives
elsewhere, mirror it there first. From a clone, with the [GitHub CLI](https://cli.github.com):

```bash
gh auth login
gh repo create automated-youtube-pray-playlist --private --source=. --remote=github --push
```

That creates the repository, adds it as a remote called `github`, and pushes `main`. Both remotes can
coexist — `git push origin main` and `git push github main` are independent.

Without the CLI: create an empty private repository on <https://github.com/new> (no README, no
`.gitignore`, no licence), then

```bash
git remote add github https://github.com/<your-username>/<repo-name>.git
git push -u github main
```

GitHub will ask for a password when you push. It means a
[personal access token](https://github.com/settings/tokens), not your account password.

### On GitHub Actions, with nothing to host

`.github/workflows/prayer-playlists.yml` runs the agent with no server involved. It
works because the agent needs no database of its own once the playlists already exist: it reads the
settings from `vigil.config.json` in the repository and reconciles the playlists named there from
scratch on every run.

1. **Create the two playlists by hand on YouTube**, once. Open each one and copy the `list=` value
   out of the URL — that is the playlist id, and it starts with `PL`.
2. **Put those ids in `vigil.config.json`** under `playlistId`, and commit. Everything else in that
   file — the channels, the filters, the times — comes from the dashboard, and the *Download
   vigil.config.json* button in the app exports it for you whenever you change something.
3. **Get an OAuth refresh token** by following *Connecting your YouTube account* above.
4. **Add three repository secrets** under Settings → Secrets and variables → Actions:
   `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` and `YOUTUBE_REFRESH_TOKEN`.
5. **Run it once by hand** from the Actions tab ("Run workflow") to confirm it works before trusting
   the schedule.

The agent refuses to run if a routine has no `playlistId`, rather than creating one. That is
deliberate: a scheduled job has nowhere to remember a newly created id, so it would make a fresh
playlist every single day.

#### Punctual builds (cron-job.org)

Routines in `vigil.config.json` use **`America/New_York`** (US Eastern Time). That zone observes
daylight saving, so **8 AM and 5 PM stay the same on your clock** when DST starts or ends — you
never need to adjust the times by hand.

Use [cron-job.org](https://cron-job.org) (or any external cron) to **trigger the workflow on time**
via the GitHub API. Each job calls `workflow_dispatch` with `routine` set to `morning` or
`afternoon`. There is **no** built-in GitHub `schedule:` — if cron-job.org does not fire, nothing
runs until the next external trigger.

1. Create a [fine-grained personal access token](https://github.com/settings/tokens?type=beta):
   - **Repository access:** only `marceloprr/automated-youtube-pray-playlist` (or your fork)
   - **Permissions:** **Actions: Read and write**, **Contents: Read**, **Metadata: Read**

   Or a [classic token](https://github.com/settings/tokens) with the **`repo`** scope (works on
   private repos; for a public repo, **`public_repo`** is enough).

2. Test from PowerShell (workflow file must already be on `main`):

   ```powershell
   $token = "YOUR_TOKEN_HERE"
   $headers = @{
     Authorization = "Bearer $token"
     Accept = "application/vnd.github+json"
   }
   $body = '{"ref":"main","inputs":{"routine":"morning"}}'
   Invoke-RestMethod -Method POST `
     -Uri "https://api.github.com/repos/marceloprr/automated-youtube-pray-playlist/actions/workflows/prayer-playlists.yml/dispatches" `
     -Headers $headers -Body $body -ContentType "application/json"
   ```

   A **204 No Content** response means it worked — check the
   [Actions tab](https://github.com/marceloprr/automated-youtube-pray-playlist/actions).

3. Sign up at [cron-job.org](https://cron-job.org) and create **two** jobs (one per routine).
   Set the job timezone to **`America/New_York`** (not UTC — this keeps 8 AM / 5 PM correct when
   daylight saving ends). Method **POST**, headers:
   `Authorization: Bearer YOUR_TOKEN`, `Accept: application/vnd.github+json`,
   `Content-Type: application/json`.

   **URL (both jobs):**
   `https://api.github.com/repos/marceloprr/automated-youtube-pray-playlist/actions/workflows/prayer-playlists.yml/dispatches`

   On the schedule screen, choose **Custom** and paste the crontab expression. Each job fires
   every 15 minutes across the whole window, so you get automatic retries without separate jobs.

   | Job | Crontab | Window (Eastern Time) | Body |
   | --- | --- | --- | --- |
   | Morning | `*/15 5-8 * * *` | 05:00 – 08:45 (first real attempt 05:45, deadline 08:00) | `{"ref":"main","inputs":{"routine":"morning"}}` |
   | Afternoon | `*/15 16-17 * * *` | 16:00 – 17:45 (deadline 17:00 / 5 PM) | `{"ref":"main","inputs":{"routine":"afternoon"}}` |

   The first morning run at 05:00 ET may arrive before the radio episode is up; later attempts in
   the same window pick it up. Rebuilding when nothing changed makes no YouTube writes.

If you need builds on a machine you host yourself, call `/api/cron` on a schedule instead (see
below). The local dashboard and dev server **do not** auto-build unless you set
`PRAYER_ENABLE_SCHEDULER=1`.

Things worth knowing about this setup:

- **Adjust the external cron table** if you change `runAt`, `retryUntil`, or `timezone` in
  `vigil.config.json`. Keep cron-job.org on **`America/New_York`** unless you change the config
  timezone.
- **GitHub disables scheduled workflows in a repository with no activity for 60 days.** It emails
  you first; re-enable it from the Actions tab or push any commit.
- Actions minutes are unlimited on public repositories. On a private one the external cron uses
  roughly 2–3 minutes a day out of the 2,000 free monthly minutes.

### On a machine that stays on

A VPS, a Raspberry Pi, or a container host. Call `/api/cron` every few minutes (see below), or run
`npm run agent -- --due` from your own system cron. Settings and history live in `data/store.json`.

```bash
npm ci && npm run build && npm start
```

### Behind an external cron (self-hosted)

Point your cron at the HTTP endpoint (no in-process scheduler needed):

```
GET /api/cron?secret=$CRON_SECRET
```

It only builds the routines that are due, so calling it every few minutes is safe. This is also the
Vercel path — but note that serverless filesystems are read-only, so settings fall back to memory
and reset on every cold start. Commit `vigil.config.json` and pin your `playlistId`s if you go that
way, and remember that Vercel's free plan only allows one cron run per day, within an hour of the
requested time.

## Layout

```
src/cli/run.ts                 headless runner used by the scheduled job
src/lib/agent.ts               plan a routine, then reconcile the playlist
src/lib/config-file.ts         reads and exports the committed vigil.config.json
src/lib/scheduler.ts           decide what is due, retry windows, the minute tick
src/lib/store.ts               JSON-file state (config, run history, local playlists)
src/lib/defaults.ts            the two routines and the channels they follow
src/lib/youtube/feed.ts        keyless reads: channel Atom feeds and oEmbed
src/lib/youtube/real.ts        YouTube Data API v3 client
src/lib/youtube/simulated.ts   local playlists used until OAuth is configured
src/app/api/                   state, per-routine plan and run, resolve, cron
src/components/                dashboard, routine cards, editor, activity log
```

## Environment variables

| Variable | Purpose |
| --- | --- |
| `YOUTUBE_API_KEY` | Optional: read through the Data API instead of the public feeds |
| `YOUTUBE_CLIENT_ID` / `YOUTUBE_CLIENT_SECRET` / `YOUTUBE_REFRESH_TOKEN` | Write access to playlists |
| `PRAYER_TIMEZONE` | Default time zone for routines |
| `PRAYER_LOCALE` | Default language for dates in playlist titles |
| `PRAYER_DATA_DIR` | Where `store.json` lives (default `./data`) |
| `VIGIL_CONFIG_FILE` | Path to the committed config (default `./vigil.config.json`) |
| `PRAYER_ENABLE_SCHEDULER` | `1` to auto-build on the dev/server minute tick (off by default) |
| `CRON_SECRET` | Shared secret required by `/api/cron` |
| `VIGIL_GITHUB_REPO` | `owner/repo` for the dashboard GitHub Actions panel |
| `VIGIL_CRON_JOB_URL` | Link to your cron-job.org jobs page (default: console) |
| `GITHUB_TOKEN` | Optional — read workflow runs for a private repository |
| `NOTIFY_EMAIL_TO` / `NOTIFY_SMTP_*` | Email report after **`npm run agent`** (GitHub Actions). Dashboard and `/api/cron` do not send mail. |
