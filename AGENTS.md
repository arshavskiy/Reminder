# Repository Guidelines

## Project Structure & Module Organization

This repository is split into a Vue client and a TypeScript Node server. Client code lives in `client/src`: reusable UI in `components/`, pages in `views/`, Pinia stores in `stores/`, API wrappers in `services/`, shared types in `shared/`, and assets/styles in `assets/` and `styles/`. Server code lives in `server/src`: routes in `routes/`, auth in `auth/`, database code in `db/`, document processing in `pipeline/`, and tests in `__tests__`. Deployment notes and scripts are in `DEPLOYMENT.md`, `deploy/`, and `scripts/`. Avoid editing generated output such as `client/dist/` or dependency folders.

## Build, Test, and Development Commands

Run commands from the relevant package directory:

```powershell
cd client; npm install; npm run dev
cd client; npm run build
cd server; npm install; npm run dev
cd server; npm run build
cd server; npm test
```

`client npm run dev` starts Vite on port `4173` and proxies API, auth, and WebSocket traffic to `127.0.0.1:3737`. `server npm run dev` runs `tsx watch src/index.ts`. `server npm run build` performs TypeScript checking with `tsc --noEmit`. The root `npm test` is a placeholder; use the server test command.

## Coding Style & Naming Conventions

Use TypeScript with ES modules and strict typing on the server. Existing code uses two-space indentation, double quotes, semicolons, and aliases such as `@shared/*`, `@server/*`, and client-side `@/*`. Name Vue components and pages in PascalCase, for example `ProfilePage.vue`. Name stores, services, routes, and utilities in lower camel case, for example `apiService.ts` and `renderEmail.ts`.

## Frontend UI (theme + icons)

Do not introduce Lucide, Heroicons, Font Awesome, emoji-as-icons, or a second icon pack.

- **Components:** Vue 3 + Naive UI (`n-config-provider` in `client/src/App.vue`). Hebrew UI is RTL; English admin is LTR.
- **Icons:** `@vicons/ionicons5` Outline set only, rendered with Naive `<n-icon :component="EyeOutline" :size="14" />` (or `h(NIcon, { component, class: "btn-icon" })`). Import named icons per file. Sizes: 14–16px compact table/actions, 18–22px app bar.
- **Icon-only buttons:** use `btn btn--ghost btn--xs icon-btn` plus `n-tooltip` (not native `title` alone).
- **Theme:** `html[data-theme="dark|light"]` tokens in `client/src/styles/global.css` (`--brand-color`, `--bg-card`, `--text-primary`, …). Naive `darkTheme` + `themeOverrides` (primary `#63e2b7` dark / `#18a058` light). Tailwind is imported globally; prefer tokens + Naive over new utility-only UI.
- **Fonts:** `--font-ui` / `--font-base` start with Segoe UI (Lato has no Hebrew).

## Testing Guidelines

Backend tests use Vitest and live in `server/src/__tests__` with `*.test.ts` names, for example `profile.test.ts`. Add focused tests when changing auth, roles, email rendering, profile behavior, or data processing. Run `cd server; npm test` before submitting server changes. There is no configured client test runner, so validate client changes with `npm run build` and targeted browser checks.

## Commit & Pull Request Guidelines

Recent commits use short imperative summaries, sometimes with conventional prefixes such as `fix:`. Prefer `fix: explain regression` or `Implement concise feature name`; keep the subject specific and under about 72 characters. Pull requests should include a clear description, commands run, linked issue or task, screenshots for UI changes, and notes for environment or deployment changes.

## Security & Configuration Tips

Keep secrets in local `.env` files and update `server/.env.example` when adding required variables. Do not commit database files from `server/data/`, production credentials, uploaded documents, or generated build artifacts.

## Commands
- dev: `npm run dev`
- start: `npm run start`

## Documents
- [DEPLOYMENT](DEPLOYMENT.md)
- [REMINDER FLOW](REMINDER_FLOW.md)
- [SCHEDULER STATUS FLOW](SCHEDULER_STATUS_FLOW.md)
- [ADMIN MAGIC LINKS](docs/ADMIN_MAGIC_LINKS.md)
- [API](docs/API.md)
- [API QUICK REFERENCE](docs/API_QUICK_REFERENCE.md)
- [ARCHITECTURE](docs/ARCHITECTURE.md)
- [CLIENTSIDE UI IMPROVEMENTS COMPLETED](docs/CLIENTSIDE_UI_IMPROVEMENTS_COMPLETED.md)
- [CLIENTSIDE UXUI ANALYSIS](docs/CLIENTSIDE_UXUI_ANALYSIS.md)
- [CLIENTSIDE UXUI TODO](docs/CLIENTSIDE_UXUI_TODO.md)
- [CLIENT ENTRY POINT](docs/CLIENT_ENTRY_POINT.md)
- [CONTRACT DOCUMENT REMINDER FLOW](docs/CONTRACT_DOCUMENT_REMINDER_FLOW.md)

## External services
- MongoDB (env MONGODB_DB, MONGODB_LOCAL_URI, MONGODB_PRODUCTION_DB)
- AWS S3 (or S3-compatible) (env AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, BUCKET)
- Resend (env RESEND_API_KEY, RESEND_INBOUND_API_KEY, RESEND_WEBHOOK_SECRET)
- SMTP mail (env SMTP_HOST, SMTP_PASS, SMTP_PORT)
- OpenAI (env OPENAI_LOCAL_API_KEY, OPENAI_MODEL)
- Google OAuth / APIs (env GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET)
- DigitalOcean Spaces (env DO_SPACES_BUCKET, DO_SPACES_CDN_URL, DO_SPACES_ENDPOINT)
- Cloudflare R2 (env MIRROR_R2_ACCESS_KEY_ID, MIRROR_R2_BUCKET, MIRROR_R2_ENDPOINT)
- Payment links (env PAYMENT_TIER_UPDATE_SECRET)
- SQLite (local file)

## Agent safety
- [SEC-AGENT-PERM-BROAD] Do not allow a shell, interpreter, `curl`, `rm` or `git push` with any arguments. Allow the exact command.

## More documents
- [DEVELOPER GUIDE](docs/DEVELOPER_GUIDE.md)
- [FEATURES](docs/FEATURES.md)
- [FEATURE IDEAS](docs/FEATURE_IDEAS.md)
- [GMAIL INVOICE IMPORT FLOW](docs/GMAIL_INVOICE_IMPORT_FLOW.md)
- [GOOGLE CALENDAR SYNC](docs/GOOGLE_CALENDAR_SYNC.md)
- [GOOGLE OAUTH AND GMAIL API](docs/GOOGLE_OAUTH_AND_GMAIL_API.md)
- [GOOGLE OAUTH DEMO VIDEO](docs/GOOGLE_OAUTH_DEMO_VIDEO.md)
- [GOOGLE SIGNIN SETUP](docs/GOOGLE_SIGNIN_SETUP.md)
- [INSPECTION TEMPLATE FLOW](docs/INSPECTION_TEMPLATE_FLOW.md)
- [MONGO BACKUP](docs/MONGO_BACKUP.md)
- [MORNING PAYMENT LINK TEXTS](docs/MORNING_PAYMENT_LINK_TEXTS.md)
- [OCR BENCHMARK REPORT](docs/OCR_BENCHMARK_REPORT.md)
