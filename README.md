# Carpe Diem

Carpe Diem runs in one Watt runtime:

- `src/gateway` (`@platformatic/gateway`) serves the public origin. It routes `/config`, `/availability`, `/login` and `/logout` to the API, and pages and assets to the UI.
- `src/api` (`@platformatic/service`) handles login, sessions and availability.
- `src/client` (`@platformatic/vite`) serves the React planner and calculates meeting scores in the browser.

## Run

Use Node.js 22.19 or newer and pnpm. Set `JWT_SECRET_KEY` in the environment for both the runtime and the login CLI. Configure the roster, recurring weekday and production `baseUrl` in `config.yml`.

```sh
pnpm install
pnpm dev
```

Open `http://localhost:5173`. To sign in, run `pnpm login-link <username>` and open the printed URL, or use `pnpm login-link --open <username>` to open it in your default browser. The link expires after 10 minutes. For production links, run the CLI with `NODE_ENV=production`.

```sh
pnpm build
pnpm start
```

The production runtime serves the compiled UI from `src/client/dist`. Set `baseUrl` to its public HTTPS origin.

## Storage

Availability is stored in `availability.sqlite` at the project root. Each row contains one member's local time zone, 24 votes and last update, keyed by their configured username. To deploy, set `AVAILABILITY_DB` to a file on a writable persistent volume. The YAML roster remains the source of truth for membership.
