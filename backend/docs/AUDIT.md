# Technical Audit & Upgrade Roadmap

Project: **Anemia Detection API** (graduation project backend)
Audit date: 2026-09-24 · Audited version: v1 (original ZIP) · Upgraded version: v2.0.0 (this repository)

This document has two layers:

1. **The audit of v1** — every finding cites the v1 file and line it came from. v1 paths refer to the original layout (`src/modules/user/...`, `DB/models/...`).
2. **What v2 changed** — each finding is marked with how it was resolved, and the roadmap shows what is done and what is left.

Evidence was gathered by reading every file, running `npm audit` on the v1 lockfile, and executing the parts of v1 that run without a database (see "Measured behaviour" below).

---

## 1. Executive summary

- The product is a **REST API for an anemia screening mobile app**: users register, fill a health profile, and upload a photo of the inner lower eyelid (conjunctiva); two hosted Roboflow models decide whether it is an eye photo and whether it shows signs of anemia.
- v1 was **small (~1,000 lines of real code)** but **not deployable as shipped**: `npm start` pointed to a file that does not exist, the Docker image therefore could not start, and the Vercel entry imported a package that was never installed.
- Besides not starting, v1 had **five more critical defects** (six critical findings in total out of 32, section 4): a public endpoint that returned every account (password hashes, reset codes, health data), a password-reset flow not bound to the account being reset, secrets returned in API responses, an upload route that crashed the whole process, and every avatar upload overwriting one shared image.
- Authentication issued **JWTs that never expired**, had no logout, and the middleware could hang requests forever.
- There were **no tests, no CI, no README**, and the Swagger file documented an unrelated e-commerce API.
- `npm audit` on the v1 lockfile: **23 vulnerabilities (2 critical, 13 high)**. v2: **0**.
- v2 keeps the business logic (same models, same health fields and categories, same detection rules) and keeps **every v1 URL working** through a deprecated compatibility layer (except `GET /auth`, the account-leaking endpoint, now `410 Gone`), so the existing mobile app is not cut off.
- v2 adds a versioned API (`/api/v2`), refresh-token sessions, scan history, account deletion, admin read-only endpoints, structured logs, health probes, a migration script for existing data, Docker/CI, and **286 automated tests** (≈97% line coverage, v2.3.0).
- Technologies such as Redis, message queues, Socket.IO and microservices were evaluated and **deliberately not added** (section 11).

---

## 2. Architecture (v1)

| Aspect            | v1 finding                                                                                                 |
| ----------------- | ---------------------------------------------------------------------------------------------------------- |
| Purpose           | Accounts + health profile + anemia detection from an eye photo                                             |
| Style             | Express "module per folder" (router / controller / validation), no service layer                           |
| Entry points      | `main.js` (server) and `api/index.js` (Vercel). `package.json` `start` ran `index.js` → **does not exist** |
| Request flow      | `router → isValid (Joi) → controller (DB + business logic + email + response)`                             |
| Database          | MongoDB via Mongoose 8; 3 models: `User`, `Token`, `Image` (`Image` never used)                            |
| Auth              | JWT in a custom `token` header with a text prefix (`BEARER_TOKEN`), each token also stored in `tokens`     |
| External services | Roboflow (2 models), Cloudinary (avatars), Gmail SMTP (nodemailer)                                         |
| Deployment        | Render (hard-coded URL in emails), Vercel (`vercel.json`), Docker (`DockerFile`) — none worked as shipped  |

Main modules: `user` (auth), `userChanges` (12 update endpoints), `userInfo` (health profile), `imageAn` (detection).

**Is the architecture appropriate for the size?** A folder-per-feature Express app is the right shape for this size; Clean Architecture/DDD layers would be overkill. The real problems were _inside_ the modules: controllers did everything, twelve near-identical controllers, no central error model, and configuration spread across files. v2 keeps the feature folders and adds only a thin service layer (so the original (v1) routes and the new `/api/v2` routes share the same logic) — no repositories, no DTO classes.

---

## 3. Measured behaviour of v1

| Check                               | Result                                                                                                                              |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `npm start`                         | `Error: Cannot find module '/app/index.js'` (MODULE_NOT_FOUND)                                                                      |
| `api/index.js`                      | imports `serverless-http`, which is not in `package.json` or the lockfile                                                           |
| `GET /nope`                         | `404` with the full server stack trace in the JSON body                                                                             |
| `POST /model` without a file        | `500` `Cannot read properties of undefined (reading 'buffer')` + stack trace                                                        |
| Protected route without token       | `500` (should be 401)                                                                                                               |
| Register with a `.org` email        | `400` — only `.com` / `.net` accepted                                                                                               |
| Image upload through `fileUpload()` | `ReferenceError: filterObject is not defined` thrown inside the multipart parser — **the Node process exits**                       |
| `npm audit`                         | 23 vulnerabilities: 2 critical (`form-data`, `mongoose`), 13 high (incl. `express`, `axios`, `jws`, `nodemailer`, `path-to-regexp`) |

---

## 4. Findings

Severity: **CRITICAL / HIGH / MEDIUM / LOW / INFO**. Status: ✅ fixed in v2 · 🟡 partially / needs an operator action.

### 4.1 Security & authentication

| #   | Sev      | v1 evidence                                                                                             | Problem                                                                                                                                                                                                | v2 resolution                                                                                                                                                                                                       |     |
| --- | -------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| S1  | CRITICAL | `user.router.js:44`, `user.controller.js:269-275`                                                       | `GET /auth/` had no authentication and returned every user document: password hashes, activation and reset codes, health data.                                                                         | Removed (410 Gone). Admin-only, paginated `GET /api/v2/admin/users` with a safe serializer.                                                                                                                         | ✅  |
| S2  | CRITICAL | `user.controller.js:236-268`                                                                            | Reset looked the code up across **all** users, then changed the password of the account named in `email`. The code was also 6 digits, never expired, had no attempt limit and was stored in plaintext. | Code bound to the account (HMAC of `userId:code`), 10-minute expiry, 5 attempts counted atomically, all sessions revoked, notification email. Regression test proves a code from one account cannot reset another.  | ✅  |
| S3  | CRITICAL | `user.controller.js:89-93`, `userChanges.controller.js` (every handler), `userInfo.controller.js:26-30` | Responses included the password hash; register returned the activation code (making email verification pointless).                                                                                     | One serializer (`toPublicUser`) for every response; secrets are also `select: false` in the schema.                                                                                                                 | ✅  |
| S4  | CRITICAL | `userChanges.router.js:72`, `utils/multer.js:9-23`                                                      | `fileUpload(fileValidation.image)` passed an array where an object was expected and the filter referenced an undefined variable → any authenticated upload crashed the server.                         | New upload middleware: memory storage, size/field limits, MIME allow-list **and** magic-byte check.                                                                                                                 | ✅  |
| S5  | HIGH     | `user.controller.js:148-154`                                                                            | JWT signed without `expiresIn` → tokens valid forever; no logout; password change did not revoke tokens.                                                                                               | 15-min access tokens bound to a server-side session; single-use signed refresh tokens (`session.generation.signature`) — replaying any older generation revokes the session; logout, logout-all, per-device revoke. | ✅  |
| S6  | HIGH     | `authentication.middleware.js:21`                                                                       | `return (new Error(...))` without `next` → request hangs forever when the user is gone (e.g. after an email change, because users were resolved by **email** from the token).                          | Users resolved by id; every failure path returns 401 with a code.                                                                                                                                                   | ✅  |
| S7  | HIGH     | `userChanges.controller.js:29-46`                                                                       | Password change did not ask for the current password.                                                                                                                                                  | Current password required; other devices signed out; notification email.                                                                                                                                            | ✅  |
| S8  | HIGH     | `user.model.js:8-16`, `userChanges.controller.js:47-60`                                                 | Email not unique; email change had no verification and no uniqueness check.                                                                                                                            | Unique index; change requires password + confirmation link sent to the new address; notice sent to the old one; every device signs in again after the change; a password change/reset cancels a pending change.     | ✅  |
| S9  | HIGH     | —                                                                                                       | No rate limiting anywhere (login, reset code, emails, paid model calls).                                                                                                                               | Per IP+email limits on login/reset/email actions, per-IP cap on email-sending endpoints, per-user cap on current-password checks, per-account cap of 3 reset codes/hour, per-user limit on scans, global limit.     | ✅  |
| S10 | HIGH     | `appRouter.js:68-74`                                                                                    | Stack traces returned to clients in every environment.                                                                                                                                                 | Central error handler: stable `error.code`, request id, stack only in development for 500s.                                                                                                                         | ✅  |
| S11 | HIGH     | v1 `package-lock.json`                                                                                  | 23 known vulnerable packages.                                                                                                                                                                          | All dependencies upgraded; unused/vulnerable ones removed (`axios`, `swagger-jsdoc`, `nanoid`, `randomstring`, `slugify`, `morgan`, `dotenv`). `npm audit` = 0; CI fails on new high findings.                      | ✅  |
| S12 | MEDIUM   | `user.controller.js:128-146`, `:210-214`                                                                | Different status/messages for "unknown email" and "wrong password"; forgot-password answered 404 for unknown emails.                                                                                   | Same 401 + message for both, timing equalised with a dummy hash; forgot/resend always answer the same.                                                                                                              | ✅  |
| S13 | MEDIUM   | `user.validation.js:11`                                                                                 | Password policy `^[a-zA-Z0-9]{3,30}$`: 3 characters, special characters forbidden.                                                                                                                     | 8–72 chars, at least one letter and one number, any characters allowed. Old passwords still log in (and are re-hashed if rounds are low).                                                                           | ✅  |
| S14 | MEDIUM   | `appRouter.js:8-47`                                                                                     | No security headers; CORS code commented out.                                                                                                                                                          | Helmet; CORS allow-list from `CORS_ORIGINS` (mobile apps unaffected).                                                                                                                                               | ✅  |
| S15 | MEDIUM   | `userChanges.controller.js:64,71`, `userInfo.controller.js:15`                                          | `console.log` of full user documents and health data.                                                                                                                                                  | Structured logger with redaction; no bodies logged.                                                                                                                                                                 | ✅  |
| S16 | MEDIUM   | `imageAn.router.js:6`                                                                                   | `/model` unauthenticated with `multer()` and no limits (memory exhaustion, paid API cost).                                                                                                             | v1 route kept anonymous for the old app but size-limited and rate-limited; v2 route requires auth.                                                                                                                  | ✅  |
| S17 | LOW      | `user.controller.js:32`, `:64`                                                                          | Activation code never expired.                                                                                                                                                                         | 24-hour links (v1 links migrated with a 7-day grace period).                                                                                                                                                        | ✅  |
| S18 | LOW      | `.gitignore`, `DockerFile`                                                                              | No `.dockerignore`: `COPY . .` would bake a local `.env` into the image; container ran as root.                                                                                                        | `.dockerignore`, non-root user, production-only dependencies.                                                                                                                                                       | ✅  |

Not vulnerable (checked): NoSQL operator injection was blocked in v1 too because Joi required strings; no raw HTML rendering of user input; no command execution; no file paths from user input.

### 4.2 Correctness & code quality

| #   | Sev      | v1 evidence                                                                | Problem                                                                                                                                                                                                  | v2 resolution                                                                                           |     |
| --- | -------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --- |
| Q1  | CRITICAL | `package.json` scripts, `DockerFile`, `api/index.js`, `docker-compose.yml` | App could not start in any documented way; compose used env names the code never reads.                                                                                                                  | `npm start` → `src/server.js`; working Dockerfile, compose, Vercel entry; env validated at boot.        | ✅  |
| Q2  | CRITICAL | `user.model.js:33-37`, `userChanges.controller.js:66-69`                   | Every avatar upload used the **shared default image id** as `public_id` → each upload overwrote the same asset for all users; `profileImage.id` never updated.                                           | Per-user public id, server-side resize, old asset cleanup; migration detaches users from the shared id. | ✅  |
| Q3  | HIGH     | `detectAnemia.js:16-18,31-33`                                              | Errors swallowed (`undefined` returned) → TypeError 500; no timeout.                                                                                                                                     | Timeout + explicit 502/503/504 errors.                                                                  | ✅  |
| Q4  | HIGH     | `imageAn.controller.js:14-20`                                              | No class above threshold was reported as "non-anemia" — a false negative in a health app.                                                                                                                | Reported as `inconclusive`. v1 rules otherwise preserved (both classes → inconclusive).                 | ✅  |
| Q5  | MEDIUM   | `userChanges.controller.js` (188 lines)                                    | Nine copy-pasted `changeX` controllers; `changeName` falls back to a non-existent `user.name`.                                                                                                           | One validated `updateHealthProfile` service; v1 routes are generated from a field map.                  | ✅  |
| Q6  | MEDIUM   | `userInfo.controller.js:16-25`                                             | `findOneAndUpdate` without validators → invalid `category` values were stored; `changeCategory` with the same value crashed with 500. Response was the **pre-update** document with status 201 "create". | Joi enum + model validation on every path; responses show the saved document.                           | ✅  |
| Q7  | MEDIUM   | `user.controller.js:259-262`                                               | `tokens.forEach(async …)` not awaited; failures unhandled.                                                                                                                                               | Single `updateMany`.                                                                                    | ✅  |
| Q8  | MEDIUM   | `user.controller.js:21-25`                                                 | Unused `User.find(...)` loaded every user on each re-registration.                                                                                                                                       | Removed.                                                                                                | ✅  |
| Q9  | MEDIUM   | `user.controller.js:37,73`                                                 | Activation link hard-coded to `graduation-project-an7d.onrender.com`.                                                                                                                                    | `PUBLIC_BASE_URL` (required in production).                                                             | ✅  |
| Q10 | MEDIUM   | `user.controller.js:59,141,250`, `userChanges.controller.js:34`            | `hashSync`/`compareSync` block the event loop.                                                                                                                                                           | Async bcrypt.                                                                                           | ✅  |
| Q11 | LOW      | `token.model.js:7,21`, `user.model.js:9-10,70`                             | Typos disable features: `require` (not `required`), `timestamp` (not `timestamps`), `min/max` on strings (no-ops).                                                                                       | Fixed; `createdAt` back-filled from ObjectIds by the migration.                                         | ✅  |
| Q12 | LOW      | `user.validation.js:5-9`                                                   | Only `.com`/`.net` emails accepted.                                                                                                                                                                      | Any valid domain.                                                                                       | ✅  |
| Q13 | LOW      | many                                                                       | Dead code: commented blocks, unused `Image` model, `isLogged`/`status` never reset, unused imports and deps.                                                                                             | Removed (migration unsets the dead fields).                                                             | ✅  |
| Q14 | LOW      | controllers                                                                | Four different response shapes (`{success,message}`, `{status:'success'}`, `{result}`, user object inside `message`).                                                                                    | One envelope for `/api/v2`; v1 shapes kept only on v1 routes.                                           | ✅  |

### 4.3 Database

| Query / area                                                                        | v1 behaviour → problem                                                         | v2                                                                                           | Expected impact                            |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Token check on **every** authenticated request: `Token.findOne({ token, isValid })` | No index → collection scan that grows with every login (never cleaned).        | `Session.findById` (by `_id`) + TTL index deletes expired sessions.                          | O(n) → O(1); table no longer grows forever |
| User lookup by email (login, register, reset)                                       | No unique index → scan + possible duplicates.                                  | Unique index on `email`.                                                                     | Index seek; duplicates impossible          |
| Activation / email-change link lookup                                               | Scan on plaintext code.                                                        | Sparse index on the token hash.                                                              | Index seek                                 |
| Scan history (new)                                                                  | —                                                                              | Compound `{ user: 1, createdAt: -1 }`, paginated, `lean()`.                                  | Covers list + sort; no in-memory sort      |
| Admin search                                                                        | —                                                                              | Case-insensitive regex (escaped). Fine for thousands of users; add a text index if it grows. | Documented limit                           |
| Transactions                                                                        | None needed: every write touches one document; account deletion is idempotent. | —                                                                                            | —                                          |
| Races                                                                               | Duplicate registration; concurrent reset guesses; double refresh.              | Unique index; atomic `$inc` with guard; compare-and-swap on refresh hash.                    | Covered by tests                           |

Benchmark with `explain('executionStats')` after migrating real data: `sessions.findOne({ _id })`, `users.findOne({ email })`, `scans.find({ user }).sort({ createdAt: -1 }).limit(20)` — all three should show `IXSCAN` and `totalDocsExamined ≈ nReturned`.

---

## 5. Evaluations requested by the audit brief

| Topic                                          | Verdict                     | Reason                                                                                                                                                                                        |
| ---------------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Caching / Redis**                            | Not needed now              | Hot reads are single indexed lookups; no expensive aggregation on the request path. The first real use would be a **shared rate-limit store** if the API ever runs on more than one instance. |
| **Background jobs (BullMQ / RabbitMQ)**        | Unnecessary now             | Only a handful of transactional emails; the image analysis must be synchronous because the user waits for the result. Revisit if scheduled reminders or bulk email are added.                 |
| **Real-time (Socket.IO)**                      | No business case            | Analysis is request/response (a few seconds); there is no shared or live state.                                                                                                               |
| **File storage**                               | Keep Cloudinary for avatars | Already a CDN with transformations; v2 fixed its usage. Eye photos are **not stored** at all (privacy by default); if they ever must be, use private assets with signed URLs.                 |
| **Payments**                                   | Not applicable              | No monetisation or payment code in the project.                                                                                                                                               |
| **Pagination**                                 | Added where lists exist     | Scan history and admin lists (offset pagination, max 50). Cursor pagination is unnecessary at this size.                                                                                      |
| **Compression**                                | Not added                   | Responses are small JSON; the reverse proxy (Render/Vercel) already compresses.                                                                                                               |
| **Microservices / Kubernetes / Elasticsearch** | Not justified               | One small domain, one database, low traffic.                                                                                                                                                  |
| **TypeScript**                                 | Optional next step          | Would add safety, but JSDoc + Joi schemas + tests cover the current size. Not a requirement.                                                                                                  |

---

## 6. Gap matrix (v1 → v2)

| Area            | v1  | Evidence                             | Problem                      | v2                                                 | Remaining                                    |
| --------------- | --- | ------------------------------------ | ---------------------------- | -------------------------------------------------- | -------------------------------------------- |
| Architecture    | ⚠️  | fat controllers, broken entry points | Logic duplicated, untestable | ✅ modules + thin services, `createApp()` testable | —                                            |
| Clean Code      | ⚠️  | Q5–Q14                               | Duplication, dead code       | ✅ ESLint + Prettier enforced in CI                | —                                            |
| SOLID           | 🟡  | controllers own DB/email/HTTP        | SRP violations               | ✅ services own logic; controllers adapt HTTP      | —                                            |
| Security        | ⚠️  | S1–S18                               | 5 critical issues            | ✅                                                 | Rotate secrets that v1 may have exposed      |
| Authentication  | ⚠️  | S2, S5, S6                           | Non-expiring tokens          | ✅ access + refresh rotation                       | —                                            |
| Authorization   | 🔴  | commented `role`, public user list   | No RBAC                      | ✅ role + admin routes, owner-scoped queries       | —                                            |
| Database        | ⚠️  | no indexes, typos                    | Scans, duplicates            | ✅ indexes, TTL, migration                         | Run the migration (section 8)                |
| Performance     | 🟡  | sync bcrypt, token scans             | Event loop blocking          | ✅                                                 | Measure p95 in production                    |
| Caching         | ➖  | —                                    | Not needed                   | ➖                                                 | —                                            |
| Background Jobs | ➖  | —                                    | Not needed                   | ➖                                                 | Revisit with reminders                       |
| Real-Time       | ➖  | —                                    | No use case                  | ➖                                                 | —                                            |
| File Storage    | ⚠️  | S4, Q2                               | Crash + shared asset         | ✅                                                 | Check the shared default asset in Cloudinary |
| Payments        | ➖  | —                                    | —                            | ➖                                                 | —                                            |
| API Quality     | ⚠️  | Q14, wrong status codes              | Inconsistent                 | ✅ `/api/v2`, one envelope, error codes            | Migrate the mobile app to `/api/v2`          |
| Testing         | 🔴  | none                                 | —                            | ✅ 286 tests, ~97% lines                           | E2E against a staging deploy                 |
| Documentation   | 🔴  | no README; Swagger for another app   | —                            | ✅ README, OpenAPI, this audit, CHANGELOG          | —                                            |
| Docker          | ⚠️  | Q1, S18                              | Could not start              | ✅ multi-stage, non-root, healthcheck              | —                                            |
| CI/CD           | 🔴  | none                                 | —                            | ✅ CI (lint, tests, audit, image smoke test)       | CD is the host's Git integration             |
| Monitoring      | 🔴  | none                                 | —                            | 🟡 `/health`, `/ready`, request ids                | Optional: Sentry (`SENTRY_DSN`)              |
| Logging         | 🟡  | morgan + console.log                 | Unstructured, leaks data     | ✅ pino JSON + redaction                           | —                                            |
| Features        | 🟡  | `Image` model unused                 | No history                   | ✅ history, summary, sessions, account deletion    | See section 9                                |

---

## 7. Roadmap (dependency-ordered) — status

**Phase 0 — Baseline**

- [x] Run v1, record behaviour (section 3) and dependency vulnerabilities
- [x] Put the original code under version control as the baseline commit

**Phase 1 — Critical fixes**

- [x] Remove the public user list (S1) · [x] bind reset codes to the account (S2) · [x] stop returning secrets (S3)
- [x] Fix the crashing upload and the shared avatar id (S4, Q2) · [x] make the app start (Q1)

**Phase 2 — Code quality** — [x] one error model, one response envelope, one validation path · [x] remove duplication and dead code · [x] lint + format

**Phase 3 — Architecture** — [x] `app.js`/`server.js` split · [x] feature modules with thin services · [x] validated config · [x] v1 compatibility layer

**Phase 4 — Testing** — [x] unit (crypto, interpretation, config, errors, external clients) · [x] integration (auth, users, scans, admin, legacy, platform, scripts) · [x] authorization/IDOR tests · [x] regression tests for S2/S4/Q4

**Phase 5 — Database** — [x] indexes + TTL · [x] atomic updates for races · [x] migration script with dry-run

**Phase 6 — Performance** — [x] async hashing · [x] indexed session lookups · [x] pagination · [x] avatar resizing · [ ] measure p95 latency in production (Roboflow dominates)

**Phase 7 — Background processing** — [x] evaluated → not needed (section 5)

**Phase 8 — Observability** — [x] structured logs + request ids · [x] health/readiness probes · [ ] optional error tracking (Sentry) once there is production traffic

**Phase 9 — DevOps** — [x] Dockerfile, compose, `.dockerignore` · [x] GitHub Actions CI · [x] Vercel entry fixed · [ ] choose one host and enable auto-deploy from `main`

**Phase 10 — Features** — [x] scan history + summary · [x] sessions/devices · [x] resend activation · [x] email-change verification · [x] account deletion · [x] admin users/stats · [x] web frontend support in 2.1.0 (httpOnly refresh cookie with CSRF origin check, email links to the web app, Roboflow mock mode, demo seed) · [x] 2.2.0: versioned disclaimer consent, scan trend endpoint, English/Arabic emails · [x] 2.3.0: Roboflow Serverless API, photo preparation (rotation, resize, metadata removal), confidence thresholds, `npm run model:check`

**Phase 11 — Documentation** — [x] README · [x] OpenAPI at `/docs` · [x] this audit · [x] CHANGELOG + v1→v2 migration table

---

## 8. Operator checklist to go live with v2

1. **Rotate secrets.** v1 exposed data through S1/S3; assume the JWT secret, SMTP app password and API keys may have been seen. Generate a new `JWT_ACCESS_SECRET` (32+ chars).
2. Set the new env vars (see `.env.example`); `PUBLIC_BASE_URL` and SMTP credentials are required in production.
3. Back up the database, then run `npm run db:migrate -- --dry-run`, review, then `npm run db:migrate`. If it reports duplicate emails, resolve them first.
4. In Cloudinary, check the old shared default avatar (`l60Hf_flogsg`): it may contain the last photo any user uploaded. Restore or delete it.
5. Create the first admin: `npm run admin:grant -- you@example.com`.
6. Update the mobile app to `/api/v2` (README → "Migrating from v1"), then set `ENABLE_LEGACY_ROUTES=false`.

---

## 9. Feature opportunities (domain-driven)

**Implemented in v2 (high value):** scan history + home summary (the unused `Image` model showed this was intended), device/session management, account deletion (health data), resend activation, email-change verification, admin read-only views. **Added in 2.2.0:** recorded, versioned disclaimer consent (required before scanning health data), weekly/monthly trend endpoint, per-user language with Arabic right-to-left emails.

**Worth adding next**

| Feature                    | User problem                             | Backend changes                                                                          | Complexity | Priority |
| -------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------- | ---------- | -------- |
| Doctor report (PDF export) | Share results with a clinician           | PDF generation from history + profile                                                    | Medium     | Medium   |
| Photo quality guidance     | Many "not an eye" / inconclusive results | Return detection confidence thresholds + tips (partly done via `eyeDetectionConfidence`) | Low        | Medium   |
| Scan reminders             | Users forget to re-test                  | Scheduler + push/email → **this is when a job queue becomes justified**                  | Medium     | Low      |

**Not worth adding:** Redis cache, RabbitMQ/BullMQ (until reminders), Socket.IO, microservices, Kubernetes, Elasticsearch, GraphQL — see section 5.

---

## 10. Testing strategy

Priority order used for this codebase: **1) authentication & password reset → 2) authorization (IDOR, roles) → 3) detection flow & result interpretation → 4) validation & error mapping → 5) legacy compatibility → 6) migrations.**

- **Unit:** pure logic (result interpretation, crypto helpers, config parsing, error mapping) and external clients with mocked `fetch`/Cloudinary.
- **Integration:** real HTTP through `supertest` against the real Express app and a real MongoDB (`mongodb-memory-server`, one database per test file). Roboflow and Cloudinary are mocked at the module boundary; email uses an in-memory outbox so tests read the actual links and codes.
- **Contract:** a test walks every path in the OpenAPI spec and fails if the route does not exist.
- **Next:** a small smoke suite against a staging deployment (register → confirm → login → scan with a real sample image).

## 11. Performance strategy

1. The dominant latency is the two sequential Roboflow calls. They stay sequential on purpose: the classifier (paid) only runs when the detector finds an eye. If latency matters more than cost, run both in parallel and discard the classification when no eye is found.
2. Every hot query is an index seek (section 4.3); lists are paginated and use `lean()`.
3. Uploads are capped (5 MB default) and kept in memory only for the duration of the request.
4. Measure before optimising further: p95 per route from the access logs (`responseTime`).

## 12. Security strategy (summary of controls now in place)

Short-lived access tokens bound to revocable sessions · rotating refresh tokens with reuse detection · bcrypt (12 rounds) with transparent re-hash · account-bound, hashed, expiring, attempt-limited reset codes · generic responses on account-discovery surfaces · Joi validation with unknown keys rejected · owner-scoped queries · RBAC for admin · Helmet + CORS allow-list · rate limits per IP/email/user · upload size + magic-byte checks · redacted structured logs · no stack traces in production · dependency audit in CI · non-root container, no secrets in the image.

## 13. DevOps strategy

- **CI** (GitHub Actions): lint → format check → tests with coverage on Node 22 and 24 → `npm audit --omit=dev --audit-level=high` → build the Docker image and wait for `/ready` against a real MongoDB.
- **CD:** connect the repository to the chosen host (Render/Railway for the Docker image, or Vercel for `api/index.js`) and deploy from `main` after CI passes.
- **Runtime:** `node src/server.js` as PID 1's command (graceful shutdown on SIGTERM), `/health` for liveness, `/ready` for readiness.

## 13b. Independent review of v2

After the upgrade, a separate reviewer that had not seen the work being produced audited v2 (read-only, with its own proof scripts). It found no critical issues and 20 others; all were fixed and each has a regression test:

| Finding                                                                                                                                                                                 | Fix                                                                                                                                                                     |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| v1 records with out-of-range health values (e.g. height in metres) failed Mongoose validation on every `save()`, blocking login and password reset, and the 400 echoed the stored value | Auth flows use targeted `updateOne`; profile saves validate modified paths only; migration converts/quarantines such values; validation errors no longer include values |
| A pending email change survived a password reset/change                                                                                                                                 | Reset and change cancel it; confirming a change signs out every device                                                                                                  |
| Re-registering an unconfirmed email replaced its password                                                                                                                               | v1 behaviour restored: only a fresh link is sent                                                                                                                        |
| Reset-code guesses could scale with the number of IPs                                                                                                                                   | Per-account cap of 3 codes/hour on top of 5 attempts/code                                                                                                               |
| Refresh-token reuse detection only looked one generation back                                                                                                                           | Tokens are `session.generation.signature`; any older generation revokes the session, forged ones are simply rejected                                                    |
| `.env.example` did not boot (empty `MAIL_TRANSPORT=`); placeholder secret accepted in production; `JWT_ACCESS_EXPIRES_IN=900` meant 900 ms                                              | Empty values = unset; placeholder/low-entropy secrets rejected in production; expiry needs a unit and a sane range; unset `NODE_ENV` = production rules                 |
| Legacy routes returned v2 shapes; `/model` rejected JPEGs sent as `application/octet-stream` and answered 401 to expired tokens                                                         | v1-shaped serializer (minus secrets); octet-stream accepted (bytes decide); lenient optional auth on `/model`                                                           |
| No per-IP cap on email-sending endpoints; no limit on current-password guesses                                                                                                          | New limiters (see S9)                                                                                                                                                   |
| `err.code` redacted in logs; link tokens in access-log URLs; malformed multipart → 500; unusual `Accept` on email links → 406                                                           | Fixed                                                                                                                                                                   |
| Some tests could pass for the wrong reason (contract test without a token, a reset test without an active code, a vacuous hash test)                                                    | Rewritten; the contract test now runs with a real admin session and proves it can detect a missing route                                                                |

## 13c. Independent review of 2.1.0 (web frontend support)

A second reviewer audited the cookie-based web authentication. No critical issues; 11 findings, all fixed with regression tests. The important one: with `CORS_ORIGINS=*`, credentialed CORS would have let any website use the refresh cookie — now only explicitly listed origins are trusted. Others: browsers could get the refresh token in JSON in `both` mode; parallel refreshes logged users out; duplicate/planted cookies; logout leaving a second session alive; link tokens in query strings; missing production checks on origins and the Secure flag; seed script safety; unmarked simulated results. Details in CHANGELOG 2.1.0.

## 13d. Independent review of 2.2.0 (consent, trend, languages)

No high-severity issues; 8 findings, all fixed with tests. The two that mattered: the legacy `/model` route still saved results for accounts without consent (now analysed but not stored until the current disclaimer is accepted), and re-registering an unconfirmed email ignored the new fields (it now deliberately never modifies the existing account, and sends the fresh link in the requester's language). Also fixed: consent at sign-up can be bound to the displayed `disclaimerVersion`; trend buckets use IANA time zones so daylight-saving changes do not shift boundaries; the rounded-down trend window is documented; seed consent dates match sign-up dates; mocks are reset between tests.

## 13e. 2.3.0 — image analysis

Found while checking the scan pipeline again: the two Roboflow hosts used since v1 (`detect.roboflow.com`, `classify.roboflow.com`) are deprecated by Roboflow in favour of `serverless.roboflow.com`; photos were sent as uploaded (sideways phone photos, full resolution, with GPS metadata); any detection or any predicted class was taken at face value; and failures were only logged as "error status". All fixed in 2.3.0, plus a `model:check` script so the real models can be verified with the production key. An independent review of 2.3.0 found one high issue — decoding photos with sharp let a few small, high-resolution uploads use gigabytes of memory — fixed with a 30 MP header check, one decode at a time with a bounded queue (measured peak ~200 MB under a burst), and `sharp.cache(false)`; plus a whole-analysis time budget (retries could exceed Vercel's 30 s), stalled bodies reported as timeouts, fail-closed missing confidences, single logging with the request id, and a narrower proxy check. Kept on purpose: the API key in the `api_key` query parameter (documented and accepted by both the Serverless API and the old hosts; it travels inside TLS and is never logged) rather than the `Authorization` header, which could not be verified against the real API from here. The models themselves (accuracy, training data) are outside this codebase and still need validating on real, labelled photos.

## 14. Mid-level backend assessment (project maturity, not the author)

| Dimension           | v1                                    | v2                                                         |
| ------------------- | ------------------------------------- | ---------------------------------------------------------- |
| Architecture        | Basic, broken wiring                  | Clear modules, testable app factory, versioned API         |
| Database design     | No constraints or indexes             | Constraints, indexes, TTL, migration                       |
| API design          | Inconsistent shapes/status codes      | Consistent envelope, error codes, pagination, OpenAPI      |
| Security            | Several critical issues               | Defence in depth, covered by tests                         |
| Testing             | None                                  | 286 tests incl. security regressions                       |
| Observability       | console.log                           | Structured logs, request ids, probes                       |
| DevOps              | Not runnable                          | Docker, CI, three deployment targets documented            |
| Production thinking | Hard-coded URLs, no config validation | Fail-fast config, graceful shutdown, legacy migration path |

**Strong portfolio talking points:** the reset-code flaw and its regression test; refresh-token rotation with reuse detection; the compatibility layer that let the API evolve without breaking the shipped app; the data migration with dry-run; measured `npm audit` 23 → 0.
