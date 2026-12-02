# Project Instructions

- Do not add or run automated tests in this repository unless the user explicitly requests them.
- Use builds, type checks and lint for verification instead.
- Use the root `.env` as the single local configuration file for the Worker and login CLI. Do not introduce separate `.dev.vars` files or templates; they override the Worker's `.env` configuration and can cause mismatched secrets.
- Keep `JWT_SECRET_KEY` identical between the Worker and login CLI. Configure production secrets through Wrangler, not through committed files or `VITE_*` variables.
