# Changelog

## 2.3.0 — 2026-10-03

Image analysis hardening.

### Changed

- **Roboflow Serverless API.** Models are called at `https://serverless.roboflow.com/<project>/<version>`; the `detect.roboflow.com` / `classify.roboflow.com` hosts used since v1 are deprecated by Roboflow. New settings `ROBOFLOW_API_URL`, `ROBOFLOW_EYE_MODEL`, `ROBOFLOW_ANEMIA_MODEL` (`project/version`, easy to change after retraining). The old `ROBOFLOW_*_MODEL_URL` variables still work and log a deprecation warning at startup.
- **Photo preparation before analysis** (sharp): EXIF rotation applied (phone photos are often stored sideways), downscaled to 1024 px on the longest side (`ROBOFLOW_IMAGE_MAX_SIDE`), re-encoded as JPEG, all metadata (GPS, device) removed before the photo is sent to Roboflow. Photos above 30 MP are refused from their header without being decoded, and files that cannot be decoded get `400 INVALID_IMAGE`. Photos are decoded one at a time (10 more may wait, then `503 SERVER_BUSY`), which keeps memory around 200 MB even under a burst of large uploads.
- **Confidence thresholds:** an eyelid detection below `ROBOFLOW_EYE_MIN_CONFIDENCE` (0.5) is "not an eye photo" (422), and a classification below `ROBOFLOW_ANEMIA_MIN_CONFIDENCE` (0.6) — or without any confidence — is `inconclusive` instead of a firm anemia / no-anemia answer.
- **Upstream errors:** `ROBOFLOW_TIMEOUT_MS` (now 25 s) is the budget for the whole analysis — both models and at most one retry of a network error or Roboflow 5xx — so a slow Roboflow never outlives the request (Vercel stops functions at 30 s). Logs say why a call failed (key rejected, model not found, quota, timeout, blocked by a proxy) with Roboflow's message, once per request with its request id; quota/rate limits return `503 UPSTREAM_BUSY`; a body that stalls is a 504.
- Clearer startup warnings when `ROBOFLOW_MOCK=true` (results are simulated) or the API key is missing.
- `nodemailer` 10.0.14 (fixes newly published high-severity advisories in ≤ 10.0.8) and in-range dependency updates.

### Added

- `npm run model:check [-- photo.jpg]`: calls the real models with your `.env` (even in mock mode), shows latency, raw confidences and the result the app would give, and explains failures in plain words, including class names other than `anemia` / `non_anemia` after a retrain.
- README section "Image analysis (Roboflow models)": pipeline, thresholds, checking and replacing the models.
- 286 automated tests, including an independent review's regression cases (memory, time budget, no diagnostics in API responses).

## 2.2.0 — 2026-09-25

Consent, trends and Arabic.

### Added

- **Disclaimer consent.** A versioned medical disclaimer in English and Arabic (`GET /api/v2/users/disclaimer?lang=`). `POST /api/v2/auth/register` requires `acceptedDisclaimer: true` (plus, recommended, the `disclaimerVersion` displayed — an outdated one gets `409 DISCLAIMER_OUTDATED`) and records the version and time on the account (`user.consent`). Accounts without consent for the current version (created by the v1 app, or after the text changes) accept it with `POST /api/v2/users/me/consent { disclaimerVersion }`; until then `POST /api/v2/scans` answers `403 CONSENT_REQUIRED`, before any image is received. A stale version gets `409 DISCLAIMER_OUTDATED`.
- **Scan trend.** `GET /api/v2/scans/trend?days=90&bucket=week|month&tz=Africa/Cairo`: consecutive buckets (empty ones included) with counts per result and the average anemia probability, in the user's local calendar. Boundaries stay on local midnight across daylight-saving changes (IANA `tz`); `tzOffset` (minutes) is a fixed-offset fallback.
- **Arabic emails.** Users have a `language` (`en`/`ar`), set at sign-up (`language`, otherwise `Accept-Language`) or with `PATCH /api/v2/users/me { language }`. Activation, reset-code, password-changed and email-change messages are sent in that language, right-to-left for Arabic; links, codes and addresses stay left-to-right. The API-hosted confirmation pages follow `Accept-Language`.
- Legacy `POST /model` keeps working for everyone, but a result is saved to the user's history only once they accepted the current disclaimer.
- Registering again with the email of an unconfirmed account still never changes that account (now also its language and consent); the fresh link is sent in the language of the request.
- Seed: `demo.legacy@example.com` (no consent yet) to design the consent dialog; some filler accounts use Arabic; consent dates match each account's sign-up date.
- OpenAPI: new paths and `Disclaimer`, `Trend`, `TrendPoint` schemas; `User` gains `language` and `consent`.
- 259 automated tests.

### Breaking changes

- `POST /api/v2/auth/register` rejects requests without `acceptedDisclaimer: true` (`400 VALIDATION_ERROR`). The legacy `POST /auth/register` is unchanged.
- `/api/v2` accounts must accept the disclaimer once before scanning. The legacy `POST /model` route is unchanged.

## 2.1.0 — 2026-09-24

Web frontend support.

### Added

- Refresh token in an httpOnly cookie (`refresh_token`, path `/api/v2/auth`, SameSite configurable) for `/api/v2` — the web app never sees it in JavaScript. `REFRESH_TOKEN_TRANSPORT=cookie|body|both` (default `cookie`; legacy v1 routes keep the body token).
- CSRF protection for cookie-authenticated endpoints (`/auth/refresh`, `/auth/logout`): browser requests from origins that are not allowed get `403 ORIGIN_NOT_ALLOWED`. CORS now allows credentials.
- `POST /auth/logout` also works with only the refresh cookie (expired access token) and always clears the cookie; `logout-all` clears it too.
- `FRONTEND_URL`: email links open `{FRONTEND_URL}/confirm-email#token=…` and `/confirm-email-change#token=…`; the app confirms with the new `POST /api/v2/auth/confirm-email` and `POST /api/v2/auth/confirm-email-change`. Its origin is added to CORS automatically.
- `ROBOFLOW_MOCK=true` (development only; refused in production): simulated, deterministic model answers; the `X-Mock-Result` header forces `non_anemia`, `anemia`, `inconclusive` or `not_eye`.
- `npm run db:seed`: demo admin, a user with 3 months of history, an empty user, an unconfirmed user and 20 filler accounts (never runs in production; only touches `demo.*@example.com`).
- README section "Building the web frontend" (local setup, production cookie/domain setup, fetch wrapper, required pages, upload tips).
- Scan responses include `simulated: true` for mock/seeded results.
- 233 automated tests (browser cookie flow, CSRF origin check, wildcard/`null` origins, parallel refreshes, duplicate cookies, frontend email links, mock mode, seed safety).

### Security (independent review of 2.1.0)

- Only explicitly listed origins get credentialed CORS and pass the CSRF check; `CORS_ORIGINS=*` and the development default grant non-credentialed CORS only; `Origin: null` is never trusted. The API's own origin comes from `PUBLIC_BASE_URL`, not the `Host` header.
- `REFRESH_TOKEN_TRANSPORT=both` decides per request: browsers never receive the refresh token in JSON.
- Over HTTPS the cookie is `__Host-refresh_token` (`Path=/`); requests carrying two refresh cookies are refused.
- Parallel refreshes of the same token (within the grace window) all succeed with the same new tokens instead of logging the user out.
- Logout revokes both the access-token session and the cookie's session; logging in again replaces the old cookie's session.
- Email-link tokens are in the URL fragment (`#token=`), so they never reach server logs or analytics.
- Production refuses `http`/`localhost` origins in `FRONTEND_URL`/`CORS_ORIGINS` and `REFRESH_COOKIE_SECURE=false`.
- The seed refuses non-local databases (unless `--allow-remote`) and gives the demo admin a random password on every run.

### Breaking changes

- `/api/v2` clients that are not browsers (native apps) must set `REFRESH_TOKEN_TRANSPORT=both` (or `body`) — with the default `cookie`, login returns no refresh token in JSON and `/auth/refresh` ignores body tokens.
- Legacy `POST /auth/login` returns `refreshToken` only when body tokens are enabled.

## 2.0.0 — 2026-09-24

Full modernization after a technical audit ([docs/AUDIT.md](docs/AUDIT.md)). Business rules (health fields and categories, two-step Roboflow detection, result rules) are preserved; all original endpoints keep working through a deprecated compatibility layer.

### Security

- Removed the public `GET /auth` endpoint that returned every account (now `410 Gone`; admins use `GET /api/v2/admin/users`).
- Password reset codes are bound to the account, hashed, expire after 10 minutes and allow 5 attempts; at most 3 codes per account per hour; a successful reset signs out every device and cancels any pending email change.
- Password hashes, activation codes and reset codes are never returned by the API.
- Access tokens expire (15 min) and are bound to revocable sessions; refresh tokens are single-use signed tokens (`session.generation.signature`) — replaying any earlier generation revokes the session; logout, logout-all and per-device sign-out added.
- Changing the password requires the current password (and cancels a pending email change); changing the email requires the password and confirmation of the new address, after which every device signs in again.
- Registering again with the email of an unconfirmed account never changes that account's password (v1 behaviour kept); it only sends a fresh link.
- Same response for unknown email and wrong password; forgot-password and resend-activation never reveal whether an email exists.
- Stronger password policy for new passwords (old passwords still log in and are re-hashed transparently).
- Helmet, CORS allow-list, rate limits (login, reset, emails per address and per IP, current-password checks per user, scans, global).
- Configuration is validated at startup; without `NODE_ENV`, production rules apply; placeholder/low-entropy secrets are rejected in production; `JWT_ACCESS_EXPIRES_IN` must carry a unit.
- Email-link tokens are masked in access logs; validation errors never echo stored values.
- Uploads: memory only, size limit and magic-byte check (real JPEG/PNG only; `application/octet-stream` accepted for mobile clients); malformed multipart bodies answer 400.
- No stack traces in production responses; structured logs with secret redaction.
- Dependencies upgraded: `npm audit` 23 vulnerabilities (2 critical) → 0. Removed `axios`, `swagger-jsdoc`, `nanoid`, `randomstring`, `slugify`, `morgan`, `dotenv`.

### Fixed

- `npm start` / Docker / Vercel entry points could not start the app.
- Profile image upload crashed the server process; every upload overwrote one shared Cloudinary asset.
- Requests hung forever when a token's user no longer existed.
- Invalid `category` values caused 500s or were silently stored; `/userInfo` returned the pre-update document.
- "No class above threshold" was reported as non-anemia; it is now `inconclusive`.
- Upstream (Roboflow) failures crashed with a TypeError; now 502/503/504 with a timeout.
- Activation links were hard-coded to one Render URL (`PUBLIC_BASE_URL` now).
- Emails limited to `.com`/`.net`; any valid domain is accepted.
- Blocking `bcrypt` sync calls replaced with async ones.
- Mongoose schema typos (`require`, `timestamp`, string `min`/`max`).

### Added

- Versioned API under `/api/v2` with a single response/error envelope and error codes.
- Scan history (paginated, filterable), summary, single scan, delete.
- Session (device) list and revoke, resend activation, cancel email change, account deletion.
- Admin: users list/detail, statistics; `npm run admin:grant`.
- `/health`, `/ready`, request ids, graceful shutdown.
- OpenAPI 3 documentation at `/docs` (the previous spec described an unrelated e-commerce API).
- Data migration script (`npm run db:migrate`, with `--dry-run`); out-of-range v1 health values are converted (metres → cm) or moved to `legacyHealthData`, never deleted, so they cannot block logins.
- 197 automated tests, ESLint, Prettier, GitHub Actions CI, production Dockerfile, docker-compose with MongoDB.

### Breaking changes for API clients

- Legacy `changePassword` / `changeEmail` now require `currentPassword`; email changes need link confirmation.
- Tokens issued by v1 stop working after the migration (users log in once again); new tokens expire and must be refreshed.
- Legacy routes keep the v1 user document shape; `/auth/register` answers 200 as in v1.
- Validation errors use `400` with `error.code = "VALIDATION_ERROR"`; duplicate emails use `409`.
- New passwords must have 8+ characters including a letter and a number.
