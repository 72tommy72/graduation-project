# Anemia Detection API

Backend for an anemia screening app. Users create an account, fill in a short health profile and take a photo of the inner lower eyelid (conjunctiva). Two hosted computer-vision models (Roboflow) check that the photo shows an eyelid and estimate whether it shows signs of anemia. Results are kept in the user's history.

> **Medical disclaimer:** results are model estimates, not a diagnosis. Users accept a versioned disclaimer before their first scan, and the API returns it with every result.

**Stack:** Node.js 22+ · Express 5 · MongoDB / Mongoose 9 · Joi · JWT (access + rotating refresh tokens) · Cloudinary · Nodemailer · Pino · Vitest + Supertest · Docker · GitHub Actions

---

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [API overview](#api-overview)
- [Authentication flow](#authentication-flow)
- [Building the web frontend](#building-the-web-frontend)
- [Image analysis (Roboflow models)](#image-analysis-roboflow-models)
- [Migrating from v1](#migrating-from-v1)
- [Testing](#testing)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)

---

## Features

- **Accounts:** registration with email confirmation, login, logout, logout from all devices, device (session) list, password reset with a 6-digit emailed code, password change, verified email change, account deletion.
- **Consent:** a versioned medical disclaimer (English/Arabic) accepted at sign-up and recorded with its version and time; scans are refused until the current version is accepted.
- **Languages:** each user picks English or Arabic; every email (activation, reset code, security notices) and the API-hosted confirmation pages are sent in that language, right-to-left for Arabic.
- **Health profile:** category (infant, child, adult male, adult female, pregnant), weight, height, diet, B12, illnesses, medications, period.
- **Anemia screening:** upload a JPEG/PNG → auto-rotation, downscaling and metadata removal → eyelid detection → anemia classification (borderline answers become "inconclusive") → stored result with confidence; paginated history, summary for the home screen, weekly/monthly trend for charts (in the user's time zone), delete.
- **Admin (read-only):** user list with search/filters, user detail, aggregate statistics.
- **Security:** short-lived access tokens bound to revocable sessions, refresh-token rotation with reuse detection, rate limits, Helmet, CORS allow-list, validated input (unknown fields rejected), magic-byte image checks, redacted structured logs.
- **Operations:** `/health` and `/ready` probes, request ids (`X-Request-Id`), graceful shutdown, OpenAPI docs at `/docs`.
- **Backwards compatible:** every original (v1) endpoint still works, marked with a `Deprecation` header — except `GET /auth`, which exposed every account and now answers `410 Gone`.

---

## Architecture

```mermaid
flowchart LR
  App[Mobile / web client] -->|HTTPS JSON| MW
  subgraph API[Express app]
    MW[helmet · cors · pino-http · rate limits] --> R[/api/v2 routers/]
    MW --> L[legacy v1 routes]
    R --> V[Joi validation] --> C[controllers] --> S[services]
    L --> S
  end
  S --> DB[(MongoDB\nusers · sessions · scans)]
  S --> RF[Roboflow models]
  S --> CL[Cloudinary\navatars]
  S --> SMTP[SMTP email]
```

A request goes through the global middleware, then `validate()` (which stores clean values in `req.validated`), then a thin controller that calls a service. Services hold the business rules and are shared by the new and the legacy routes. Errors are thrown as `AppError` and turned into one JSON shape by the error handler.

```
src/
├── app.js                 # builds the Express app (no listen) — used by server, tests, Vercel
├── server.js              # connects to MongoDB, listens, graceful shutdown
├── routes.js              # mounts /api/v2 routers
├── config/                # env validation, logger, database connection
├── common/
│   ├── errors/            # AppError + error codes
│   ├── middleware/        # authenticate/authorize, validate, rate limits, upload, errors
│   ├── services/          # mailer, email templates, Cloudinary storage
│   └── utils/             # crypto, password, pagination, image signatures, responses
├── modules/
│   ├── auth/              # register, confirm, login, refresh, sessions, reset
│   ├── users/             # profile, health profile, password, email, avatar, deletion
│   ├── scans/             # Roboflow client, result interpretation, history
│   ├── admin/             # users list, stats
│   ├── health/            # /health, /ready
│   └── legacy/            # original v1 routes → same services
└── docs/openapi.js        # OpenAPI 3 spec served at /docs
scripts/                   # migrate-v2.js, make-admin.js
tests/                     # unit/ and integration/ (Vitest + Supertest + in-memory MongoDB)
docs/AUDIT.md              # full technical audit and roadmap
```

---

## Quick start

Requirements: **Node.js 22.12+** and a MongoDB (local install, Docker, or a free Atlas cluster).

```bash
npm install
cp .env.example .env        # Windows (cmd): copy .env.example .env
# edit .env → at least MONGODB_URI and JWT_ACCESS_SECRET
npm run dev                 # http://localhost:3000  ·  docs: http://localhost:3000/docs
```

Without SMTP credentials, emails are not sent in development; their text (with the confirmation link or reset code) is printed to the console instead. Without Roboflow/Cloudinary keys, the scan and avatar endpoints answer `503 FEATURE_NOT_CONFIGURED`; everything else works.

**With Docker** (API + MongoDB):

```bash
cp .env.example .env
docker compose up --build
```

**Useful scripts**

| Command                                  | What it does                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------ |
| `npm run dev`                            | Start with auto-reload and pretty logs                                   |
| `npm start`                              | Start the server (JSON logs). Without `NODE_ENV`, production rules apply |
| `npm test` / `npm run test:coverage`     | Run all tests (downloads a MongoDB binary on first run)                  |
| `npm run lint` / `npm run format`        | ESLint / Prettier                                                        |
| `npm run db:seed`                        | Demo accounts + scan history for frontend work (not in production)       |
| `npm run db:migrate -- --dry-run`        | Preview the v1 → v2 data migration                                       |
| `npm run admin:grant -- you@example.com` | Give a confirmed user the admin role (`--revoke` to remove it)           |
| `npm run model:check -- photo.jpg`       | Test the real Roboflow models with your key and explain any failure      |

---

## Configuration

All variables are validated at startup; the app refuses to start with a clear list of what is wrong. See [`.env.example`](.env.example) for every option with comments.

| Variable                                       | Required       | Notes                                                         |
| ---------------------------------------------- | -------------- | ------------------------------------------------------------- |
| `MONGODB_URI`                                  | yes            | `mongodb://` or `mongodb+srv://`                              |
| `JWT_ACCESS_SECRET`                            | yes            | 32+ characters in production                                  |
| `PUBLIC_BASE_URL`                              | production     | Public URL of the API, used in email links                    |
| `SMTP_USER`, `SMTP_PASS`                       | production     | Gmail: use an App Password                                    |
| `ROBOFLOW_API_KEY`                             | for scans      | Private key of the workspace that owns the models             |
| `ROBOFLOW_EYE_MODEL` / `ROBOFLOW_ANEMIA_MODEL` | no             | `project/version`; change after retraining                    |
| `ROBOFLOW_MOCK`                                | no             | `true` = **simulated** results (development only)             |
| `CLOUDINARY_CLOUD_NAME/_API_KEY/_API_SECRET`   | for avatars    |                                                               |
| `TRUST_PROXY`                                  | behind a proxy | `1` on Render/Railway/Nginx so rate limits see real IPs       |
| `CORS_ORIGINS`                                 | for web apps   | Comma-separated browser origins; mobile apps don't need it    |
| `ENABLE_LEGACY_ROUTES`                         | no             | `true` by default; set `false` once all clients use `/api/v2` |

The v1 variable names (`CONNECTED_WITH_DB`, `SECRET_KEY`, `SALT_ROUNDS`, `EMAIL`, `PASS`, `CLOUD_NAME`, `API_KEY`, `API_SECRET`, `MODEL_API_KEY`, `BEARER_TOKEN`) still work and log a warning.

---

## API overview

Base path: `/api/v2`. Full, interactive documentation: **`/docs`** (raw spec: `/docs.json`).

Success: `{ "success": true, "message": "...", "data": { ... }, "meta": { ...pagination } }`
Error: `{ "success": false, "message": "...", "error": { "code": "VALIDATION_ERROR", "details": [...] }, "requestId": "..." }`

Clients should branch on `error.code`, not on the message.

| Method               | Path                                                               | Auth        | Purpose                                                               |
| -------------------- | ------------------------------------------------------------------ | ----------- | --------------------------------------------------------------------- |
| POST                 | `/auth/register`                                                   | –           | Create account (`acceptedDisclaimer: true`), send confirmation email  |
| POST                 | `/auth/confirm-email`                                              | –           | Confirm email from the web app (`{ token }`)                          |
| GET                  | `/auth/confirm-email/:token`                                       | –           | Confirm email via an API-hosted link (when `FRONTEND_URL` is not set) |
| POST                 | `/auth/resend-activation`                                          | –           | Resend confirmation email                                             |
| POST                 | `/auth/login`                                                      | –           | `accessToken` in JSON; refresh token as an httpOnly cookie            |
| POST                 | `/auth/refresh`                                                    | cookie      | New access token (rotates the refresh cookie)                         |
| POST                 | `/auth/logout`                                                     | ✓ or cookie | End this session (works with an expired access token)                 |
| POST                 | `/auth/logout-all`                                                 | ✓           | End every session                                                     |
| GET · DELETE         | `/auth/sessions` · `/auth/sessions/:id`                            | ✓           | List devices / sign one out                                           |
| POST                 | `/auth/forgot-password`                                            | –           | Email a 6-digit code                                                  |
| POST                 | `/auth/reset-password`                                             | –           | New password with the code                                            |
| POST · GET           | `/auth/confirm-email-change` · `/auth/confirm-email-change/:token` | –           | Confirm a new email (web app · API-hosted link)                       |
| GET                  | `/users/health-options`                                            | –           | Health categories                                                     |
| GET                  | `/users/disclaimer?lang=en\|ar`                                    | –           | Current disclaimer text + version                                     |
| POST                 | `/users/me/consent`                                                | ✓           | Accept the current disclaimer (`{ disclaimerVersion }`)               |
| GET · PATCH · DELETE | `/users/me`                                                        | ✓           | Profile · change name / language · delete account                     |
| PUT · PATCH          | `/users/me/health-profile`                                         | ✓           | Save full profile · update some fields                                |
| PATCH                | `/users/me/password`                                               | ✓           | Change password                                                       |
| POST · DELETE        | `/users/me/email-change`                                           | ✓           | Request / cancel email change                                         |
| PUT · DELETE         | `/users/me/avatar`                                                 | ✓           | Upload (`image` field) / remove photo                                 |
| POST                 | `/scans`                                                           | ✓           | Analyze an eye photo (`image` field)                                  |
| GET                  | `/scans?page&limit&result`                                         | ✓           | History                                                               |
| GET                  | `/scans/summary`                                                   | ✓           | Totals + latest result                                                |
| GET                  | `/scans/trend?days&bucket&tz`                                      | ✓           | Results per week/month for a chart                                    |
| GET · DELETE         | `/scans/:id`                                                       | ✓           | One scan (owner only)                                                 |
| GET                  | `/admin/users`, `/admin/users/:id`, `/admin/stats`                 | admin       | Read-only admin views                                                 |
| GET                  | `/health`, `/ready`                                                | –           | Liveness / readiness (outside `/api/v2`)                              |

---

## Authentication flow

1. `POST /auth/login` → `accessToken` (15 min) in the JSON body. The refresh token (30 days, single use) is set as an **httpOnly cookie** (`refresh_token`, path `/api/v2/auth`) — JavaScript never sees it. Native apps can use `REFRESH_TOKEN_TRANSPORT=body` to get it in JSON instead.
2. Send `Authorization: Bearer <accessToken>` on every request. Keep the access token **in memory** (not `localStorage`).
3. On `401` with `error.code = "TOKEN_EXPIRED"`, call `POST /auth/refresh` with `credentials: "include"`, then retry once.
4. On `REFRESH_TOKEN_INVALID` / `REFRESH_TOKEN_REUSED` / `SESSION_REVOKED`, send the user to the login screen.

Each login is a session (device). Logging out, changing the password, resetting it or confirming a new email revokes sessions immediately — access tokens are checked against their session on every request. Replaying an old refresh token (any earlier generation) is treated as theft and ends that session.

---

## Building the web frontend

**Local setup (e.g. Vite on `http://localhost:5173`)** — these are already in `.env.example`:

```ini
NODE_ENV=development
FRONTEND_URL=http://localhost:5173     # email links + trusted (credentialed) CORS origin
REFRESH_TOKEN_TRANSPORT=cookie
ROBOFLOW_MOCK=true                     # SIMULATED results, no Roboflow key needed
```

Then run `npm run db:seed`. It prints the demo logins: `demo.user@example.com` / `DemoUser1` (user with 3 months of history), `demo.new@example.com` / `DemoUser1` (empty states), `demo.legacy@example.com` / `DemoUser1` (no disclaimer consent yet → consent dialog) and `demo.admin@example.com` with a **new random password on every run**. The seed only runs outside production and only against a local database (pass `--allow-remote` to override). `localhost:5173` and `localhost:3000` count as the same _site_, so the `SameSite=Strict` cookie works without HTTPS.

**Production** — serve the app and the API from the same site so the cookie stays first-party: `app.example.com` + `api.example.com`, or proxy `/api` from the frontend host to the API. Set `FRONTEND_URL` (must be `https`), keep `REFRESH_COOKIE_SAMESITE=strict`, set `TRUST_PROXY=1`. Over HTTPS the cookie is named `__Host-refresh_token` (host-only, `Path=/`), so a sibling subdomain cannot plant or shadow it. Only for unrelated domains (e.g. `*.vercel.app` + `*.onrender.com`) use `REFRESH_COOKIE_SAMESITE=none`; browsers that block third-party cookies (Safari) will then drop the session, so prefer a shared domain.

Only origins listed explicitly (`FRONTEND_URL`, `CORS_ORIGINS`) receive credentialed CORS and may call `/auth/refresh` and `/auth/logout` from a browser. A `*` in `CORS_ORIGINS` only allows non-credentialed requests.

**Minimal fetch wrapper** (one shared refresh for all parallel requests):

```js
const API = 'http://localhost:3000/api/v2';
let accessToken = null; // memory only, never localStorage
let refreshing = null; // single in-flight refresh shared by all callers

function refresh() {
  refreshing ??= fetch(`${API}/auth/refresh`, { method: 'POST', credentials: 'include' })
    .then(async (res) => {
      if (!res.ok) throw new Error('logged-out');
      accessToken = (await res.json()).data.tokens.accessToken;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function api(path, options = {}, retried = false) {
  const res = await fetch(`${API}${path}`, {
    ...options,
    credentials: 'include',
    headers: { ...options.headers, ...(accessToken && { Authorization: `Bearer ${accessToken}` }) },
  });
  if (res.status === 401 && !retried) {
    const { error } = await res.clone().json();
    if (error?.code === 'TOKEN_EXPIRED' || error?.code === 'TOKEN_MISSING') {
      await refresh(); // throws → redirect to the login page
      return api(path, options, true);
    }
  }
  return res;
}
// On app start: try `await refresh()` to restore the session from the cookie.
```

Parallel refreshes of the same token within a few seconds all succeed with the same new tokens, so several tabs or simultaneous requests never log the user out. Replaying an old token later is treated as theft and ends the session.

**Pages the app needs for email links:** the token is in the URL **fragment**, which browsers never send to servers (so it cannot reach logs or analytics):

- `/confirm-email#token=…` → read `location.hash`, remove it with `history.replaceState`, then `POST /auth/confirm-email { token }`.
- `/confirm-email-change#token=…` → same, with `POST /auth/confirm-email-change { token }`, then send the user to login (every device is signed out).

**Uploads:** use `<input type="file" accept="image/*" capture="environment">` (opens the rear camera on phones) and resize to a JPEG of at most ~1600 px on a `<canvas>` before sending it as the `multipart/form-data` field `image`. The API accepts only real JPEG/PNG files up to 5 MB, and iPhones may produce HEIC.

**Disclaimer and consent:**

- Sign-up page: show the text from `GET /users/disclaimer?lang=…` (or behind a "read the disclaimer" link) with a required checkbox, and send `acceptedDisclaimer: true` plus the `disclaimerVersion` you displayed with `POST /auth/register` (`409 DISCLAIMER_OUTDATED` → reload the text).
- Before a scan: if `user.consent.disclaimerAccepted` is `false` (accounts created by the old app, or after the disclaimer text changed), show the disclaimer in a dialog and call `POST /users/me/consent { disclaimerVersion: <version you showed> }`. `POST /scans` answers `403 CONSENT_REQUIRED` until then, and `409 DISCLAIMER_OUTDATED` means the text changed in the meantime: fetch it again.

**Language:** send `language: "ar" | "en"` at sign-up (otherwise the browser's `Accept-Language` decides) and let users change it with `PATCH /users/me { language }`. It sets the language of the emails; use `user.language` as the default UI language too, with `dir="rtl"` for Arabic.

**History chart:** `GET /scans/trend?days=90&bucket=week&tz=${Intl.DateTimeFormat().resolvedOptions().timeZone}` returns consecutive buckets (empty ones included) with counts per result and the average anemia probability, ready for a line or stacked-bar chart. `tz` makes weeks start on the user's local Monday, also across daylight-saving changes (`tzOffset` in minutes is a fixed-offset fallback). The window is rounded down to whole weeks/months; `from` is its real start.

**Errors:** show messages by `error.code` (translate them in the app); field errors are in `error.details[].field` (e.g. `body.email`).

**Mock mode:** with `ROBOFLOW_MOCK=true`, send the header `X-Mock-Result: anemia | non_anemia | inconclusive | not_eye` on `POST /scans` to see each result screen. Simulated (and seeded) results carry `"simulated": true` — show a "demo result" badge for them.

**Native apps on the same API:** set `REFRESH_TOKEN_TRANSPORT=both`. Requests with an `Origin` header (browsers) still get only the cookie; requests without one (native apps) get the refresh token in JSON and send it back in the body of `/auth/refresh`.

---

## Image analysis (Roboflow models)

`POST /scans` runs three steps:

1. **Prepare the photo** (sharp): apply the phone's EXIF rotation, downscale to `ROBOFLOW_IMAGE_MAX_SIDE` (1024 px), flatten to JPEG and drop all metadata (GPS, device) before it leaves the server. Files that cannot be decoded, or above 30 MP, get `400 INVALID_IMAGE`. Photos are decoded one at a time to keep memory low (`503 SERVER_BUSY` if more than 10 are waiting).
2. **Eyelid detector** (`ROBOFLOW_EYE_MODEL`, object detection): no detection at or above `ROBOFLOW_EYE_MIN_CONFIDENCE` (0.5) → `422 NOT_AN_EYE_IMAGE`; the classifier is not called.
3. **Anemia classifier** (`ROBOFLOW_ANEMIA_MODEL`, classes `anemia` / `non_anemia`): both or neither class predicted, or a winning confidence below `ROBOFLOW_ANEMIA_MIN_CONFIDENCE` (0.6) → `inconclusive` (the app asks for a retake instead of giving a firm answer).

`ROBOFLOW_TIMEOUT_MS` (25 s) is the time budget for both models together, including at most one retry of a network error or Roboflow 5xx. Both models are called through Roboflow's Serverless API (`https://serverless.roboflow.com/<project>/<version>`). The `detect.roboflow.com` / `classify.roboflow.com` hosts used by v1 are deprecated; old `ROBOFLOW_*_MODEL_URL` values still work and log a warning.

**Checking the models** — run on the machine that has your `.env`:

```bash
npm run model:check                          # key + both models, with a generated image
npm run model:check -- path/to/eyelid.jpg    # what the app would answer for a real photo
```

It always calls the real models (even with `ROBOFLOW_MOCK=true`) and explains failures: wrong key (401/403), model deleted or owned by another workspace (404), quota (402/429), timeouts, and class names that are not `anemia` / `non_anemia`.

**Results look random?** Check `ROBOFLOW_MOCK` first: with `true` (the `.env.example` default for frontend work), every result is simulated and carries `"simulated": true`.

**Replacing the model** (e.g. retrained on more photos): train a classification model in Roboflow with exactly the classes `anemia` and `non_anemia`, deploy it, put its `project/version` in `ROBOFLOW_ANEMIA_MODEL` (same for the eyelid detector), run `npm run model:check` with a few known photos, then restart the server. Each scan stores the model ids it used (`models.eye`, `models.anemia`), so old and new results stay distinguishable.

---

## Migrating from v1

### Data

Back up the database, then:

```bash
npm run db:migrate -- --dry-run   # shows what would change
npm run db:migrate                # applies; safe to re-run
```

It hashes pending activation codes (already-sent links keep working for 7 days), removes plaintext reset codes and dead fields, back-fills `createdAt`, detaches users from the shared default avatar, converts heights stored in metres and moves any other out-of-range health value to `legacyHealthData` (nothing is deleted), drops the old `tokens` collection (everyone logs in again once) and builds the new indexes. It stops without changing anything if two accounts share an email. Existing accounts have no recorded consent, so the new app shows them the disclaimer once before their first `/api/v2` scan (the old `/model` route is unaffected). Details and the operator checklist: [`docs/AUDIT.md`](docs/AUDIT.md#8-operator-checklist-to-go-live-with-v2).

### Endpoints (old → new)

The old paths still work (with a `Deprecation` header) while `ENABLE_LEGACY_ROUTES=true`: they return the v1 response shapes (user documents with `_id`, top-level health fields and `profileImage.url`, minus secrets), and the old `token` header is accepted — set `LEGACY_TOKEN_PREFIX` to the old `BEARER_TOKEN` value.

| v1                                             | v2                                                       | Change for clients                                                        |
| ---------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------- |
| `POST /auth/register`                          | `POST /api/v2/auth/register`                             | Password: 8+ chars with a letter and a number; `acceptedDisclaimer: true` |
| `GET /auth/confirmEmail/:code`                 | `GET /api/v2/auth/confirm-email/:token`                  | —                                                                         |
| `POST /auth/login` → `{ token }`               | `POST /api/v2/auth/login` → `{ data: { user, tokens } }` | Tokens expire; use `/auth/refresh`                                        |
| `PATCH /auth/forgetPassword`                   | `POST /api/v2/auth/forgot-password`                      | Always 200                                                                |
| `PATCH /auth/resetPassword` `{ forgetCode }`   | `POST /api/v2/auth/reset-password` `{ code }`            | Code expires in 10 min, 5 attempts                                        |
| `GET /auth` (all users)                        | `GET /api/v2/admin/users`                                | **Removed** from public access (410)                                      |
| `POST /model`                                  | `POST /api/v2/scans`                                     | Requires login; result saved to history                                   |
| `POST /userInfo`                               | `PUT /api/v2/users/me/health-profile`                    | —                                                                         |
| `PATCH /userChanges/change{Weight,Height,...}` | `PATCH /api/v2/users/me/health-profile`                  | Send any subset of fields                                                 |
| `PATCH /userChanges/changeName` `{ name }`     | `PATCH /api/v2/users/me` `{ userName }`                  | —                                                                         |
| `PATCH /userChanges/changePassword`            | `PATCH /api/v2/users/me/password`                        | **Needs `currentPassword`** (also on the old path)                        |
| `PATCH /userChanges/changeEmail`               | `POST /api/v2/users/me/email-change`                     | **Needs `currentPassword` + link confirmation** (also on the old path)    |
| `PATCH /userChanges/profileImage`              | `PUT /api/v2/users/me/avatar` (field `image`)            | —                                                                         |
| header `token: <prefix><jwt>`                  | `Authorization: Bearer <jwt>`                            | —                                                                         |

---

## Testing

```bash
npm test                 # all tests
npm run test:coverage    # with coverage report in coverage/
```

Integration tests run the real app against a real MongoDB started by `mongodb-memory-server` (downloaded once, then cached). To use an existing server instead: `TEST_MONGODB_URI=mongodb://127.0.0.1:27017/ npm test`. Roboflow and Cloudinary are mocked; emails go to an in-memory outbox that the tests read.

Coverage includes the security regressions found in the audit (cross-account password reset, token expiry and revocation, refresh-token reuse, IDOR on scans and sessions, mass assignment, disguised uploads) and a contract test that fails if any path in the OpenAPI spec doesn't exist.

---

## Deployment

- **Docker / Render / Railway:** build the `Dockerfile`; set the env vars; health check path `/health`. Set `TRUST_PROXY=1`.
- **Vercel:** `api/index.js` exports the app and connects to MongoDB lazily; `vercel.json` routes every path to it. Set the env vars in the Vercel project and `TRUST_PROXY=1`. Rate limits are kept in memory per instance, so on serverless they are best-effort; prefer a long-running host (Docker/Render) or add a shared store if abuse becomes a problem.
- **Any VM:** `npm ci --omit=dev && NODE_ENV=production node src/server.js` behind Nginx/Caddy (TLS), with `TRUST_PROXY=1`.

CI (GitHub Actions) runs lint, format check, tests with coverage on Node 22 and 24, a production dependency audit, and builds the Docker image and waits for `/ready`.

---

## Troubleshooting

| Symptom                                             | Cause / fix                                                                                                            |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `PUBLIC_BASE_URL is required` when running locally  | `NODE_ENV` is not set, so production rules apply. Use the `.env` from `.env.example` (it sets `NODE_ENV=development`). |
| `Invalid environment configuration: ...` at startup | A required variable is missing or invalid — the message lists each one.                                                |
| Emails never arrive                                 | `SMTP_USER`/`SMTP_PASS` empty (dev captures emails instead of sending) or Gmail needs an App Password.                 |
| `503 FEATURE_NOT_CONFIGURED` on scans or avatars    | Set the Roboflow / Cloudinary keys.                                                                                    |
| Scan results look random / always the same          | `ROBOFLOW_MOCK=true` returns simulated results. Set it to `false`, then run `npm run model:check -- photo.jpg`.        |
| `502 UPSTREAM_ERROR` on every scan                  | Run `npm run model:check`: it tells whether the key is rejected, the model was deleted, or Roboflow is down.           |
| `503 UPSTREAM_BUSY` on scans                        | Roboflow quota or rate limit reached on the workspace plan.                                                            |
| `503 SERVER_BUSY` on scans                          | More than 10 photos waiting to be prepared at once; retry after a moment.                                              |
| `429 RATE_LIMITED` behind a proxy for everyone      | Set `TRUST_PROXY=1` so each client's real IP is used.                                                                  |
| Tests hang on first run                             | `mongodb-memory-server` is downloading MongoDB (~100 MB); or set `TEST_MONGODB_URI`.                                   |
| Old app gets 401 on every call                      | Set `LEGACY_TOKEN_PREFIX` to the old `BEARER_TOKEN` value, and have users log in again after the migration.            |
