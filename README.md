# SchoolVerify Backend — Agent & Developer Reference

> **Purpose:** This document is structured so any AI coding agent or developer can understand the backend architecture, conventions, database schema, and API surface without guessing. All paths, symbols, and endpoints below match the current codebase under `Backend/`.

---

## 1. Tech Stack & Runtime

- **Runtime:** Node.js with native ES Modules (`"type": "module"` in `package.json`)
- **Language:** TypeScript (`^7.0.2`), compiled with `tsc` (`module: "nodenext"`, `target: "esnext"`, `strict: true`)
- **Framework:** Express 5 (`^5.3.0`) — async route/controller errors automatically propagate to `errorHandler`
- **Database:** PostgreSQL via `pg` (`pg.Pool` in `src/config/db.ts`), raw parameterized SQL (`$1, $2, ...`) — no ORM
- **Validation:** Zod (`^4.6.7`) in `src/validators/*.ts`
- **Auth:** Stateless JWT access tokens (`jsonwebtoken`), password hashing with `bcryptjs`
- **Uploads:** `multer` (`uploads/` served publicly at `/uploads`; `private-uploads/` served only via authenticated/authorized download endpoints)
- **Security:** `helmet` (`crossOriginResourcePolicy: 'cross-origin'`), `cors`, `express-rate-limit` (50 req / 15 min on `/api/auth/login`, `/api/auth/register-student`, `/api/schools/register`), JSON body limit `100kb`
- **Email:** `nodemailer` (`src/utils/mailer.ts`) for OTP / account verification / password reset

---

## 2. Scripts & Commands

Run from `Backend/`:

| Command | Action | Source |
| :--- | :--- | :--- |
| `npm run dev` | Start dev server with file watch | `tsx watch src/server.ts` |
| `npm run build` | Type-check and emit JS to `dist/` | `tsc` |
| `npm start` | Run compiled production build | `node dist/server.js` |
| `npm run migrate` | Run pending SQL migrations in `src/migrate.ts` | `tsx src/migrate.ts` |
| `npm run seed:schools` | Seed schools script | `tsx src/scripts/seedSchools.ts` |

> **Note for AI Agents:** Do not run `npm run migrate` unless explicitly instructed by the user. Verify TypeScript compilation with `npx tsc --noEmit`.

---

## 3. Environment Variables (`src/config/env.ts`)

Validated at startup with Zod. Server fails fast if required variables are missing.

| Variable | Required | Default | Notes |
| :--- | :--- | :--- | :--- |
| `PORT` | No | `4000` | HTTP listen port |
| `DB_HOST` | No | `localhost` | PostgreSQL host |
| `DB_PORT` | No | `5432` | PostgreSQL port |
| `DB_USER` | No | `postgres` | PostgreSQL user |
| `DB_PASSWORD` | **Yes** | — | Non-empty string |
| `DB_NAME` | No | `schoolVerify` | PostgreSQL database name |
| `JWT_ACCESS_SECRET` | **Yes** | — | Min 32 characters |
| `JWT_ACCESS_EXPIRES_SECONDS` | No | `28800` | 8 hours |
| `CORS_ORIGIN` | No | `http://localhost:5173` | Comma-separated allowed origins |
| `PUBLIC_BASE_URL` | No | `http://localhost:4000` | Base URL for public links/assets |
| `SMTP_HOST` | No | `localhost` | Mail server host |
| `SMTP_PORT` | No | `587` | Mail server port |
| `SMTP_USER` | No | `""` | Mail username |
| `SMTP_PASS` | No | `""` | Mail password |
| `SMTP_FROM` | No | `SchoolVerify <no-reply@localhost>` | From header |

---

## 4. Architecture & Coding Conventions (Read Before Editing)

### 4.1 Layering
Every feature follows a strict 4-layer flow:
```text
src/routes/*.routes.ts       -> Mounts middlewares (authenticate, authorize, multer) & maps to controller
src/controllers/*.ts         -> Parses req.body/params/query via Zod validators, calls service, sends JSON
src/services/*.ts            -> Business logic, scope checks, transactions/notifications/audit, maps DB rows to DTOs
src/repositories/*.ts        -> Parameterized SQL queries via `pool` (`src/config/db.ts`), exports Row types
```

### 4.2 TypeScript & ESM Rules (`tsconfig.json`)
- **Relative imports MUST use `.js` extensions** (e.g. `import { AppError } from '../utils/AppError.js';`), even though source files are `.ts`.
- **`verbatimModuleSyntax: true`:** Type-only imports MUST use `import type { ... } from '...'`.
- **Strict compiler options enabled:**
  - `strict: true`
  - `noUncheckedIndexedAccess: true` (array/record indexing can be `undefined`; guard before use)
  - `exactOptionalPropertyTypes: true` (prefer `| null` over optional properties when passing explicit values; do not assign `undefined` to optional properties unless typed `| undefined`)

### 4.3 Auth, Roles & Scoping
- **Roles (`UserRole` in `src/repositories/user.repository.ts`):**
  `'student' | 'school_admin' | 'board_admin' | 'verifier' | 'platform_admin'`
- **Middleware (`src/middlewares/`):**
  - `authenticate`: Requires `Authorization: Bearer <token>`, sets `req.user = { id, role }`, throws `401` otherwise.
  - `optionalAuthenticate`: Attaches `req.user` if a valid token is present; silently continues if missing/invalid.
  - `authorize(...allowedRoles)`: Checks `req.user.role`, throws `403` if not included.
- **Controller helper:** Use `const user = requireUser(req);` (`src/utils/requireUser.ts`) instead of non-null asserting `req.user!`.
- **Tenant scoping (`src/services/scope.service.ts`):**
  - `getSchoolIdForAdmin(userId)` resolves the `school_admin`'s school.
  - `getBoardIdForAdmin(userId)` resolves the `board_admin`'s board.
  - Always enforce that a `school_admin` only accesses their own school and a `board_admin` only accesses schools belonging to their board.

### 4.4 Errors, Audit Logs & Notifications
- **AppError (`src/utils/AppError.ts`):** `throw new AppError(statusCode, message)`.
- **Central Error Handler (`src/middlewares/errorHandler.ts`):**
  - `AppError` -> `{ status: 'error', message }` with `err.statusCode`
  - `ZodError` -> `400 { status: 'error', message: 'Invalid input', issues }`
  - `multer.MulterError` -> `400` (`LIMIT_FILE_SIZE` -> `'Photo must be 5 MB or smaller'`)
  - Fallback -> `500 { status: 'error', message: 'Something went wrong' }`
- **DB Error Helpers (`src/utils/dbErrors.ts`):** `isUniqueViolation(err)` (`23505`), `isForeignKeyViolation(err)` (`23503`), `getConstraint(err)`.
- **Audit Logging (`src/utils/auditLog.ts`):** `auditLog({ actorId, action, entityType, entityId, details, ipAddress })` — fire-and-forget insert into `audit_logs` (never throws). Never log sensitive reporter identity events into `safety_report_events` (schools can see that timeline); use `auditLog` instead.
- **Notifications (`src/services/notification.service.ts`):** `sendNotification({ userId, type, title, message, linkUrl })` writes to `notifications`.

---

## 5. Directory Structure (`Backend/src/`)

```text
src/
├── app.ts                    # Express app setup, helmet, cors, rate limits, /uploads, /api, errorHandler
├── server.ts                 # Starts HTTP server on env.PORT
├── migrate.ts                # Ordered idempotent SQL migrations (tracked in schema_migrations)
├── config/
│   ├── db.ts                 # pg.Pool instance
│   ├── env.ts                # Zod-validated environment variables
│   └── scoring.ts            # Scoring thresholds, confidence bands, and category weights
├── DBstucture/
│   ├── schema.sql            # Base PostgreSQL schema (tables before incremental migrations)
│   └── *.sql                 # Reference SQL scripts
├── middlewares/              # authenticate, authorize, errorHandler, notFound, multer uploaders
├── routes/                   # Express routers mounted in routes/index.ts
├── controllers/              # Request validation & response formatting
├── services/                 # Domain logic, DTO mapping, scope/permission enforcement
├── repositories/             # SQL queries & DB row types
├── validators/               # Zod schemas & inferred input types
├── utils/                    # AppError, requireUser, auditLog, dbErrors, mailer, file helpers
├── types/
│   └── express.d.ts          # Augments Express Request with req.user
└── scripts/                  # CLI seed/admin/migration helper scripts
```

---

## 6. Database Schema & Migrations

### 6.1 Base Tables (`src/DBstucture/schema.sql`)
- **Identity & Org:** `boards`, `users`, `schools`, `school_admins`, `board_admins`, `student_profiles`, `children`, `otp_codes`, `refresh_tokens`
- **Facilities & Claims:** `school_facilities`, `school_upgrades`, `evidence_files`
- **Feedback & Scoring:** `feedback_cycles`, `questions`, `feedback_submissions`, `feedback_answers`, `claim_verifications`, `school_scores`
- **Safety & Audit:** `safety_reports`, `audit_logs`

### 6.2 Incremental Migrations (`src/migrate.ts`)
Applied in order and recorded in `schema_migrations`:
- `001_school_approval_columns` — Approval status/decision metadata on `schools`
- `002_one_active_cycle_index` — Partial unique index enforcing one active feedback cycle
- `003_notifications_table` — Creates `notifications`
- `020_student_id_number` — Adds student ID number column
- `021_questions_followup_na_photo` — Follow-up, N/A, and photo support on `questions`
- `022_feedback_attachments` — Creates `feedback_attachments`
- `023_seed_followup_questions` — Seeds follow-up feedback questions
- `024_custom_school_facilities` — Custom school facilities support
- `030_issue_flow_core` — Safety report status flow, creates `safety_report_events` and `safety_report_attachments`
- `031_share_details_with_board` — Adds `share_details_with_board BOOLEAN NOT NULL DEFAULT false` to `safety_reports`
- `032_board_questions` — Creates `board_questions` (triggers: `'report' | 'score_drop' | 'general'`, 3-day `due_at`, partial unique indexes on unanswered questions)
- `033_facility_evidence_files` — Creates `facility_evidence_files`

> When adding a migration, append a new `{ name: '034_...', sql: ... }` entry at the **end** of the `migrations` array in `src/migrate.ts`.

---

## 7. Scoring Configuration (`src/config/scoring.ts`)

- `minResponsesForScore`: `5` (demo threshold; production note in file suggests 30+)
- `minAnswersForClaim`: `3`
- `verifiedAtOrAbove`: `60%` | `partialAtOrAbove`: `30%`
- `confidence`: `high >= 100`, `medium >= 30`, else `low` (or `no_score` below min responses)
- `weights`:
  - `basic_facilities`: `0.25`
  - `sports`: `0.20`
  - `safety`: `0.20`
  - `learning_resources`: `0.15`
  - `inclusion`: `0.10`
  - `claim_accuracy`: `0.10`

---

## 8. API Endpoint Map (All Mounted Under `/api`)

| Mount (`routes/index.ts`) | Endpoints & Allowed Roles |
| :--- | :--- |
| `/api/health` | `GET /` (public), `GET /db` (public DB check) |
| `/api/auth` | `POST /register-student` (public, rate-limited), `POST /login` (public, rate-limited), `GET /me` (auth) |
| `/api/otp` | `POST /send`, `POST /verify-account`, `POST /reset-password` (public) |
| `/api/boards` | `GET /` (public list of boards) |
| `/api/schools` | `POST /register` (public, rate-limited), `GET /` (public search) |
| `/api/profiles` | `GET /:id` (public school profile) |
| `/api/rankings` | `GET /` (public school rankings) |
| `/api/students` | `student`: `POST /profile`, `GET /me`, `PATCH /profile/files` |
| `/api/reviews` | `school_admin`, `board_admin`: `GET /students`, `PATCH /students/:id` |
| `/api/school-approvals` | `school_admin`: `GET /mine` \| `board_admin`: `GET /`, `PATCH /:id` |
| `/api/facilities` | `optionalAuth`: `GET /evidence-files/:fileId/download` \| `school_admin`: `GET /`, `PUT /`, `POST /custom`, `PATCH /custom/:facilityId`, `DELETE /custom/:facilityId`, `POST /claims/:claimId/evidence-files`, `DELETE /evidence-files/:fileId` |
| `/api/feedback` | `student`: `GET /cycle`, `GET /questions`, `GET /school-summary`, `POST /`, `POST /attachments` |
| `/api/feedback-history` | `student`: `GET /`, `GET /compare`, `GET /:id` |
| `/api/reports` | `school_admin`: `GET /school` \| `board_admin`: `GET /board`, `GET /board/schools/:id` |
| `/api/board` | `board_admin`: `GET /score-drops` |
| `/api/board-questions` | `board_admin`: `POST /`, `GET /` \| `school_admin`: `GET /school`, `POST /school/:id/answer` |
| `/api/safety-reports` | `student`: `POST /`, `GET /mine`, `GET /mine/:id`, `POST /mine/:id/confirm` \| `school_admin`: `GET /school`, `GET /school/:id`, `POST /school/:id/acknowledge`, `POST /school/:id/resolve` \| `student`/`school_admin`/`board_admin`: `GET /attachments/:attachmentId` \| `board_admin`: `GET /`, `GET /board/:id`, `POST /board/:id/reveal-reporter`, `PATCH /:id` |
| `/api/moderation` | `board_admin`: `GET /comments/pending`, `PATCH /comments/:submissionId/:questionId` \| `school_admin`: `GET /comments/approved` |
| `/api/terms` | `platform_admin`: `GET /`, `POST /`, `POST /:id/activate` |
| `/api/audit-logs` | `board_admin`, `platform_admin`: `GET /` |
| `/api/notifications` | any `auth`: `GET /`, `PATCH /read-all`, `PATCH /:id/read` |
| `/api/upload` | any `auth`: `POST /` |
