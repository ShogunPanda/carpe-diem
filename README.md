# Carpe Diem

Carpe Diem is a React meeting planner built with Vite. The UI calculates meeting scores in the browser.

The UI runs on Cloudflare Workers Static Assets. A Worker handles authentication and availability. Vite and the official Cloudflare plugin provide local development and production previews.

## Development

Use Node.js 22.19 or newer and pnpm.

Configure the roster, recurring weekday and production `baseUrl` in `config.yml`.
Set `JWT_SECRET_KEY` in a root `.env` file. Use a randomly generated secret with at least 32 bytes, and never commit it. The Worker and login CLI must use the same value.

```sh
pnpm install
pnpm dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`).
Vite provides live UI updates through HMR. The Cloudflare plugin integrates the local Workers runtime; no separate `wrangler dev` process is needed.

Use the root `.env` as the single local configuration file for both the Worker and login CLI. The Cloudflare plugin loads it for the Worker. Load the same file into your shell environment before running the login CLI, which reads `JWT_SECRET_KEY` from its environment.

R2 is emulated locally by the Cloudflare Vite plugin. `pnpm dev` uses a local bucket with state persisted under `.wrangler/state` at the project root. No Cloudflare login, remote bucket or separate storage service is needed. Local data survives development server restarts and is separate from production data. Preview uses the same local state directory.

## Sign in

Generate a magic link for a username configured in `config.yml`:

```sh
pnpm run login
pnpm run login ShogunPanda
pnpm run login --open ShogunPanda
```

Without arguments, the CLI asks for the base URL, username and whether to open the link in your browser. Press Enter to accept the default URL; opening the browser defaults to no. Interactive mode requires a terminal. Supplying a username keeps the command non-interactive.

By default, links target `http://localhost:5173`. To use another dev port, the preview server, or a deployed Worker, specify its origin:

```sh
pnpm run login --base-url http://localhost:4173 ShogunPanda
pnpm run login --base-url https://carpe-diem.example.com ShogunPanda
```

With `NODE_ENV=production`, the default origin comes from `baseUrl` in `config.yml`. Non-local origins must use HTTPS. The CLI only generates and optionally opens a link; it does not send email or call a server.

Magic links expire after 10 minutes and establish a 24-hour session using a Secure, HttpOnly, SameSite=Lax cookie. Use `localhost` for local browser development because the cookie is always Secure. Links can be reused until they expire; keep them private.

## Build and preview

```sh
pnpm build
pnpm preview
```

The build type-checks the UI, CLI and Worker. It writes public assets to `src/client/dist/client` and the Worker bundle and generated Wrangler configuration to `src/client/dist/worker`.
Preview serves that build locally in the Workers runtime. Both development and preview support direct navigation to `/me` through the SPA fallback.

## API and storage

| Endpoint | Purpose |
| --- | --- |
| `GET /login?token=…` | Exchange a magic link for a session cookie and redirect to `/`. |
| `POST /logout` | Clear the session cookie. |
| `GET /config` | Return the current member, groups, recurring weekday and all members' availability. |
| `POST /availability` | Save the current member's time zone and 24 hourly preferences. |

All endpoints except login require a session. Availability accepts integer votes from 0 to 5, `null` or `"?"`, and a valid time zone. JSON request bodies are limited to 8 KiB. API responses are never cached.

Availability is stored as a single `availability.json` object in a private R2 bucket, keyed by stable member IDs from the roster, such as `email:member@example.com`. A missing object or member gives that member UTC and 24 unset preferences. The first save creates the object automatically. The roster is bundled only into the Worker; neither it nor the R2 object is served as a public file.

`src/server/storage.ts` isolates `readAvailability(bucket)` and `writeAvailability(bucket, memberId, value)`. Reading `/config` fetches the JSON once for the whole roster. Each save reads the latest object, changes only the authenticated member and writes conditionally against its ETag. If another save wins, it re-reads and retries, up to five attempts. Initial creation is conditional too, so simultaneous first saves cannot overwrite one another.

The `AVAILABILITY_BUCKET` binding in `wrangler.jsonc` connects the Worker to the bucket without storage API keys in the application. In production, writes persist across Worker restarts and deployments.

## Deploy

Authenticate with Cloudflare through an existing Wrangler session or the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` environment variables. Then create the private production bucket once:

```sh
pnpm run deploy:bucket
```

Then configure the secret and deploy:

```sh
pnpm run deploy:secret
pnpm run deploy
```

Set the deployed secret to the same value used by the CLI. The local `.env` file does not provision production secrets.

Keep the bucket name in `wrangler.jsonc` in sync if you choose a different production name. Keep the bucket private; the Worker accesses it through the binding. Deploying does not upload the emulator's local data to production.

`pnpm run deploy` runs the build before publishing and explicitly selects `src/client/dist/worker/wrangler.json`, the generated deployment configuration. CI can authenticate using the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` environment variables instead of an interactive login.

`wrangler.jsonc` defines the Worker entrypoint, runtime compatibility date and SPA fallback. API paths run the Worker before asset handling so that authentication failures cannot fall through to the SPA. The Cloudflare Vite plugin determines the assets directory; it should not be hard-coded in that file.

The local `.env` file and Cloudflare state are ignored by Git. Never put secrets in `VITE_*` variables, which are exposed to the browser.
