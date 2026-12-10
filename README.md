# VeeBook — School Social Network

VeeBook is a production-ready school social network: classmates connect, share
posts, join groups, and message each other. This repo is built in phases by
multiple agents; **Phase 1 was the foundation only** (scaffold + database).
Auth, feed, friends, groups, messaging, notifications and the **admin
dashboard** are built on top of it — see "Project structure" for what exists
now.

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19, TypeScript 5.9 |
| Styling | Tailwind CSS 3.4 (shadcn-style CSS-variable tokens) + Radix UI |
| Database | PostgreSQL via Prisma 7 (`@prisma/client` 7.10.1) |
| Auth | Auth.js v5 (`next-auth` 5.0.0-beta.32) |
| Passwords | argon2 (Argon2id — see "Security") |
| Validation | zod |
| Email | Resend |
| Storage | Supabase (avatars / post media) |
| Realtime | socket.io (custom server; on Vercel use the polling fallback — see "Limitations") |
| Tests | Vitest 5 + Testing Library + jsdom |
| Admin | `/admin` dashboard: stats, user moderation, report queue, audit log, settings |

## Installation

```bash
npm install
cp .env.example .env   # then fill in real values (see below)
npx prisma generate    # generate the Prisma Client
npx prisma migrate dev # create/apply migrations — needs a live DATABASE_URL
npm run dev            # http://localhost:3000
```

For a production database, apply migrations without creating new ones:

```bash
npx prisma migrate deploy
```

## Database setup

No live database is connected in this environment. The migration SQL in
`prisma/migrations/20261209_init/migration.sql` was generated offline with
`prisma migrate diff` and is **unapplied**.

### Option A — Neon (free hosted Postgres, recommended)

1. Create an account at [Neon](https://neon.tech) and create a project
   (region closest to your users; the free tier is enough to start).
2. In the Neon dashboard, open the project → **Connection Details** → copy
   the **pooled** connection string (it ends in `-pooler.…` — pooling is
   required because Next.js opens many short-lived connections).
3. Put it in `.env` as `DATABASE_URL`. It looks like:
   `postgresql://<user>:<password>@<host>-pooler.<region>.aws.neon.tech/<dbname>?sslmode=require`
   (never commit the real value — `.env` is gitignored).
4. Apply the schema and verify:
   ```bash
   npx prisma migrate deploy   # or `npx prisma migrate dev` for local iteration
   npx prisma generate
   npx prisma validate
   ```
5. Optional: open `npx prisma studio` to inspect the tables.

### Option B — local Postgres

Run Postgres locally and use
`postgresql://postgres:postgres@localhost:5432/vbook`, then run the same
`prisma migrate deploy` / `prisma generate` commands. There is **no
Postgres, `psql`, or Docker in this VM**, so this option cannot be exercised
here.

## Deployment on Vercel

1. Push the repo to GitHub and import it in [Vercel](https://vercel.com)
   (Framework Preset: Next.js).
2. Set **Node.js 22+** in the project settings (Vercel → Settings → General →
   Node.js Version) — Next.js 16 requires Node 20.9+; 22 is the tested
   target here.
3. Add **all** environment variables from `.env.example` in Vercel →
   Settings → Environment Variables (see the table in
   "External services"). At minimum `DATABASE_URL`, `NEXTAUTH_SECRET` and
   `NEXTAUTH_URL` (set to your production domain, e.g.
   `https://your-domain.vercel.app`).
4. Make migrations run at deploy time. Vercel does not run them for you, so
   add the build command (Vercel → Settings → General → Build Command):
   ```
   npx prisma migrate deploy && npx prisma generate && next build
   ```
   (`prisma generate` is also run by the `postinstall` script if present;
   keeping it explicit in the build command is the safe option.) Do **not**
   use `prisma migrate dev` in production — it can create migrations and
   prompt interactively.
5. Deploy. Verify the app loads, then create the first SUPER_ADMIN: register
   an account and promote it directly in the database (there is no
   self-promotion UI by design):
   ```sql
   UPDATE "User" SET role = 'SUPER_ADMIN', status = 'ACTIVE'
   WHERE email = 'you@school.edu';
   ```
   After that, manage all other admins from `/admin/users`.

### Vercel notes

- The app is stateless except for Postgres — Postgres is persistent; only
  files written to `/tmp` on Vercel are ephemeral (uploads go to Supabase,
  not the filesystem).
- `socket.io` realtime needs a long-lived custom server, which Vercel's
  serverless functions do not provide — the messaging UI polls as a
  fallback on Vercel (see "Limitations").

## What still needs keys / services

Nothing in this repo is connected to a live service yet. Before the app can
do anything real, provide:

1. **PostgreSQL URL** — `DATABASE_URL` (Neon free tier, see above).
2. **Auth secret** — `NEXTAUTH_SECRET` (`openssl rand -base64 32`).
3. **Resend API key** — `RESEND_API_KEY` (password-reset emails; email verification was removed — new accounts wait for admin approval).
4. **Supabase keys** — `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY` (server-only) for file storage.

See `.env.example` for placeholders and setup notes. Never commit `.env`.

## External services

| Service | What for | Account / key needed | How to connect |
| --- | --- | --- | --- |
| Postgres / Neon | All app data (Prisma) | Neon account (free), project connection string | `DATABASE_URL` in `.env` / Vercel env; `npx prisma migrate deploy` |
| Auth secret | Auth.js session encryption | None — generate locally | `openssl rand -base64 32` → `NEXTAUTH_SECRET`; `NEXTAUTH_URL` = public URL |
| Resend | Password-reset email | Resend account, API key, verified sending domain | `RESEND_API_KEY`; use `onboarding@resend.dev` for local testing only |
| Supabase Storage | Avatars / post media | Supabase project (free) | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server-only) from Settings → API; create a storage bucket for uploads |
| Vercel | Hosting | Vercel account, GitHub repo | Import repo, set env vars, build command with `prisma migrate deploy` (above) |

## Admin dashboard

Route group: `src/app/(app)/admin/*`. Server layout gates every admin page
(unauthenticated → `/login`, signed-in non-admin → `/`); every API route
re-checks the session independently.

| Page | What it does |
| --- | --- |
| `/admin` | Stat cards + proportional bars from real counts (users, posts, comments, messages, reports by role/status/target). No fake data. |
| `/admin/users` | Search (name/username/email), filter by role/status/class, paginate. Approve / reject / suspend / ban / restore, change role, soft-delete (ban + anonymise) or hard-delete (SUPER_ADMIN only). |
| `/admin/reports` | Moderation queue with a preview of the reported post/comment/message/user. Review, resolve (optionally removing the reported content or banning the user) or dismiss. |
| `/admin/audit` | Append-only audit log, newest first, filterable by action/actor. |
| `/admin/settings` | School name, allowed email domains, registration/verification flags, branding. **Not persisted yet** — see "System settings". |

### RBAC rules (enforced in `src/lib/admin.ts`)

- `ADMIN` and `SUPER_ADMIN` can use the admin area and admin APIs.
- Only `SUPER_ADMIN` can grant/revoke the `ADMIN` or `SUPER_ADMIN` roles.
- Nobody can change their own role/status; only a `SUPER_ADMIN` can act on
  another `SUPER_ADMIN`.
- Hard delete (actually removing a user row) is `SUPER_ADMIN`-only.
- **Admins NEVER see passwords.** Every admin query uses `publicUserSelect`
  (`src/lib/admin.ts`), which excludes `passwordHash`. Passwords are stored
  as Argon2id hashes; there is no plaintext to leak and no UI that shows a
  hash.

### Admin API

All routes return 401 when unauthenticated, 403 for non-admins, 400 for
invalid input (Zod issues included), 429 when the per-admin rate limit
(120 req/min) is hit. Every mutation writes an `AuditLog` row.

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/admin/stats` | GET | `{ users, content, moderation }` counts for the dashboard |
| `/api/admin/users?q=&role=&status=&className=&page=&pageSize=` | GET | Paginated users, public fields only |
| `/api/admin/users/[id]` | GET | User detail + post/comment/message counts |
| `/api/admin/users/[id]` | PATCH | `{ action: approve \| reject \| suspend \| ban \| restore \| changeRole, role?, reason? }` |
| `/api/admin/users/[id]?hard=false` | DELETE | Soft-delete (default): status `BANNED` + anonymised name/email/username |
| `/api/admin/users/[id]?hard=true` | DELETE | Hard delete, `SUPER_ADMIN` only (cascades per schema) |
| `/api/admin/reports?status=&targetType=&page=&pageSize=` | GET | Reports with `targetPreview` (content snippet / author) |
| `/api/admin/reports/[id]` | PATCH | `{ status: REVIEWED \| RESOLVED \| DISMISSED, note?, removeContent?, banUser? }` — resolving with `removeContent` deletes the post/comment/message or bans the reported user; the decision is kept in the AuditLog even after deletion |
| `/api/admin/audit-logs?actorId=&action=&page=&pageSize=` | GET | Paginated audit log |
| `/api/admin/settings` | GET | Env-driven settings + `persistent: false` (see below) |
| `/api/admin/settings` | PUT | Validates, then answers **501 `SETTINGS_NOT_PERSISTED`** until the Settings model exists |

Notes:

- **Reject** has no `REJECTED` status in the schema: a rejected registration
  is stored as `BANNED` with audit action `USER_REJECTED` and the reason in
  the audit details. Read the audit log before treating `BANNED` as "was
  once active".
- Resolving a report against already-deleted content returns 404
  `TARGET_NOT_FOUND` for the removal step; the report can still be
  dismissed/resolved without `removeContent`.

## System settings — persistence limitation

There is **no `Settings` model in `prisma/schema.prisma`**, and the admin
phase may not edit the schema. So the settings UI cannot persist anything
in the database yet, and it does not pretend to:

- `GET /api/admin/settings` returns env-driven defaults
  (`NEXT_PUBLIC_SCHOOL_NAME`, `ALLOWED_EMAIL_DOMAINS`, plus built-in
  defaults for the registration/verification flags) with
  `persistent: false, source: "environment"`.
- `PUT /api/admin/settings` validates the body against
  `systemSettingsSchema` (so the UI and the future persistence layer agree
  on the shape) and answers **501 `SETTINGS_NOT_PERSISTED`**. It does not
  write a JSON file, the AuditLog, or process memory.
- The settings page saves to the admin's own browser `localStorage`
  (`vbook_admin_settings_override`) as a clearly-labelled demo override.

### Making settings persistent (exact model + migration to add)

Add this model to `prisma/schema.prisma`, create a migration, and change
`PUT /api/admin/settings` to upsert the singleton row (`id = "default"`)
and audit it with `AUDIT_ACTIONS.SETTINGS_UPDATED`:

```prisma
model SystemSetting {
  id                       String   @id @default("default")
  schoolName               String   @default("VeeBook")
  allowedEmailDomains      String[] @default([])
  registrationOpen         Boolean  @default(true)
  requireEmailVerification Boolean  @default(false) -- email verification was removed; accounts wait for admin approval
  requireAdminApproval     Boolean  @default(true)
  allowTeacherRegistration Boolean  @default(true)
  brandingPrimaryColor     String?
  brandingLogoUrl          String?
  updatedById              String?
  updatedAt                DateTime @updatedAt
}
```

```sql
-- Migration SQL (PostgreSQL) for the model above:
CREATE TABLE "SystemSetting" (
  "id" TEXT NOT NULL,
  "schoolName" TEXT NOT NULL DEFAULT 'VeeBook',
  "allowedEmailDomains" TEXT[] NOT NULL DEFAULT '{}',
  "registrationOpen" BOOLEAN NOT NULL DEFAULT true,
  "requireEmailVerification" BOOLEAN NOT NULL DEFAULT false, -- email verification was removed
  "requireAdminApproval" BOOLEAN NOT NULL DEFAULT true,
  "allowTeacherRegistration" BOOLEAN NOT NULL DEFAULT true,
  "brandingPrimaryColor" TEXT,
  "brandingLogoUrl" TEXT,
  "updatedById" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SystemSetting_pkey" PRIMARY KEY ("id")
);
INSERT INTO "SystemSetting" ("id") VALUES ('default');
```

After the migration, `GET` should read the singleton row (falling back to
the env defaults above when the row is missing) and the settings page's
localStorage override can be removed.

## Security

- **Passwords**: Argon2id hashes only (`argon2` package). Admins never see
  a hash — `publicUserSelect` excludes `passwordHash` from every admin
  query. Never log a password or a hash.
- **XSS**: React escapes all rendered values by default; user HTML is never
  rendered with `dangerouslySetInnerHTML`. `sanitizeInput`
  (`src/lib/security.ts`) additionally strips all markup from stored
  free text (allowlist approach: no HTML is allowed at all — script/style/
  iframe blocks, every remaining tag, `javascript:` schemes and inline
  `on*` handlers are removed). No new dependency.
- **CSRF**: Auth.js v5 uses `SameSite=Lax` host cookies plus an origin
  check on POST; admin routes additionally require an authenticated
  `ADMIN`/`SUPER_ADMIN` session on every request.
- **SQL injection**: all queries go through Prisma parameterised queries —
  never string-concatenated SQL. Any future raw query (e.g. for settings)
  must stay parameterised (`Prisma.sql`).
- **Rate limiting**: `src/lib/rate-limit.ts` — in-memory sliding window
  (admin APIs: 120 req/min per admin; auth endpoints: 10 req/min per
  identifier). It is process-memory only and does **not** share state across
  Vercel serverless instances — for production multi-instance limiting use
  a shared store (Upstash Redis or a Postgres table) behind the same
  interface. It slows brute force; it is not the CSRF defence.
- **Headers**: `securityHeaders()` in `src/lib/security.ts` returns the
  header set for `next.config.js` — CSP (`default-src 'self'`,
  `frame-ancestors 'none'`, `object-src 'none'`), `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, strict `Referrer-Policy`,
  restrictive `Permissions-Policy`, and HSTS. It is **not** wired into
  `next.config.js` by this phase (shared file, edited concurrently) — paste
  it into `async headers()` there:
  ```js
  // next.config.js
  const { securityHeaders } = require("./src/lib/security"); // or import
  module.exports = {
    async headers() {
      return [{ source: "/:path*", headers: Object.entries(securityHeaders()).map(([key, value]) => ({ key, value })) }];
    },
  };
  ```
  Note: the CSP keeps `'unsafe-inline'` for scripts/styles because Next.js
  inlines a small bootstrap script; a nonce-based CSP is the stricter
  follow-up once the app is stable.
- **Audit trail**: every admin mutation writes an `AuditLog` row
  (`src/lib/audit.ts`, `AUDIT_ACTIONS` constants). The log is append-only
  by convention — nothing updates or deletes audit rows.

## Project structure

```
src/
  app/
    layout.tsx        Root layout (Geist fonts, <Toaster />)
    page.tsx          Landing placeholder ONLY — links to /login and /register
    globals.css       Tailwind + shadcn light/dark CSS-variable tokens
    (app)/
      admin/
        layout.tsx    Server gate: ADMIN/SUPER_ADMIN only (+ nav)
        page.tsx      Admin dashboard (real counts, proportional bars)
        users/page.tsx    User moderation table
        reports/page.tsx  Moderation queue
        audit/page.tsx    Audit log table
        settings/page.tsx System settings (env defaults + local demo override)
        _components/shared.tsx  Shared client helpers (api(), pagination…)
    api/
      admin/
        stats/route.ts       GET dashboard counts
        users/route.ts       GET paginated users (public fields only)
        users/[id]/route.ts  GET detail, PATCH actions, DELETE soft/hard
        reports/route.ts     GET queue with target previews
        reports/[id]/route.ts PATCH resolve/dismiss/remove content
        audit-logs/route.ts  GET paginated audit log
        settings/route.ts    GET env defaults / PUT 501 (see above)
        _helpers.ts          Admin guard, rate-limit + error mapping
  proxy.ts            Route guard stub (Next.js 16 renamed middleware → proxy).
                      Does nothing yet; auth phase enforces protection here.
  lib/
    db.ts             PrismaClient singleton — import { db } from "@/lib/db"
    utils.ts          cn() — class-name merger used by every UI component
    env.ts            Typed env access — never read process.env directly
    validations.ts    Zod schemas (shared entry point)
    validations/admin.ts  Admin Zod schemas (role/status/report/settings)
    admin.ts          requireAdmin / requireSuperAdmin / getAdminStats /
                      publicUserSelect (never includes passwordHash)
    audit.ts          writeAudit() + AUDIT_ACTIONS constants
    security.ts       securityHeaders(), sanitizeInput, escapeHtml
    rate-limit.ts     In-memory sliding-window limiter (+ admin preset)
  components/
    site-header.tsx   Minimal header placeholder
    ui/               shadcn/ui basics: button, input, label, card, avatar,
                      badge, dialog, dropdown-menu, tabs, textarea, switch,
                      separator, skeleton, toast, toaster, use-toast
prisma/
  schema.prisma       Full data model (see "Data model" below)
  migrations/
    20261209_init/    Initial migration SQL (generated offline, unapplied)
  seed.ts             Seed stub (seeds nothing in Phase 1)
prisma.config.ts      Prisma 7 config: datasource URL for Migrate (the
                      `url = env(...)` line is no longer allowed in the
                      schema file)
```

### Deliberate deviations from the Phase 1 brief

- **Next.js 16.5.1** (not 14/15): `create-next-app@latest` installs the
  latest stable; it installed cleanly, so it was kept. Breaking changes in
  16 are documented in `node_modules/next/dist/docs/` and in
  `node_modules/next/AGENTS.md`.
- **Tailwind CSS 3.4** (not v4): the brief asks for `tailwind.config.ts` +
  `postcss.config.js`, which only Tailwind v3 uses, so v4 was downgraded.
- **`src/proxy.ts` instead of `src/middleware.ts`**: Next.js 16 deprecates
  the `middleware.ts` convention (renamed to `proxy.ts`); a `middleware.ts`
  file would fail the build. The stub keeps the same `config.matcher`.
- **`User.passwordHash` and `User.name` are nullable** (`String?`): OAuth
  accounts (see `Account`) have no local password, and Auth.js treats
  `name` as optional.
- **`PostMedia.uploaderId`** (nullable) and **`Report.postId/commentId/
  messageId`** (nullable typed links) were added beyond the brief: media
  provenance and cascade cleanup for reports. `Report.targetId` remains the
  canonical identifier.
- **No `vercel.json`**: configuration lives in `next.config.js` only.
- **`@types/node` upgraded to v24** (from the v20 that `create-next-app`
  installed): Vitest 5 requires `@types/node ^22 || >=24`.

## Data model

PostgreSQL via Prisma. Every model uses `cuid()` string PKs.

- **Auth/users**: `User` (username/email unique, `Role` SUPER_ADMIN/ADMIN/
  TEACHER/STUDENT/STAFF, `AccountStatus` PENDING/ACTIVE/SUSPENDED/BANNED,
  `Privacy` PUBLIC/FRIENDS/PRIVATE), `UserProfile` (1:1, cascade),
  `Session` / `Account` / `VerificationToken` (NextAuth-compatible),
  `EmailVerificationCode`, `PasswordResetToken`.
- **Feed**: `Post` (optional `Group`, `isAnnouncement`), `PostMedia`
  (`MediaType` IMAGE/VIDEO), `Comment` (self-referencing `parentId` for
  replies), `Reaction` (`ReactionType` LIKE/LOVE/HAHA/WOW/SAD/ANGRY; unique
  per user+post and user+comment). App code must enforce that exactly one
  of `Reaction.postId` / `Reaction.commentId` is set.
- **Friends**: `Friendship` (unique pair, PENDING/ACCEPTED/BLOCKED),
  `FriendRequest` (unique sender+receiver, PENDING/ACCEPTED/REJECTED/
  CANCELLED).
- **Messaging**: `Conversation`, `ConversationMember` (unique pair,
  `lastReadAt`), `Message` (`MessageStatus` SENT/DELIVERED/READ, soft
  delete via `deletedAt`).
- **Notifications**: `Notification` (`NotificationType` FRIEND_REQUEST/
  FRIEND_ACCEPTED/LIKE/COMMENT/REPLY/MESSAGE/MENTION/GROUP_INVITE/REPORT,
  indexed on `userId, isRead`).
- **Groups**: `Group` (`GroupPrivacy` PUBLIC/PRIVATE), `GroupMember`
  (MEMBER/ADMIN, unique pair). Note: deleting a group creator cascades to
  the group — revisit if creator-handover is wanted.
- **Moderation**: `Report` (POST/COMMENT/USER/MESSAGE; PENDING/REVIEWED/
  RESOLVED/DISMISSED), `Block` (unique pair), `SavedPost` (unique pair),
  `AuditLog` (nullable actor, JSON details).

## Testing

```bash
npm test              # vitest run (jsdom)
npm run test:coverage # vitest run --coverage
npm run typecheck     # tsc --noEmit
```

Admin coverage (no live DB needed — DB and session are mocked):

- `src/lib/admin.test.ts` — `requireAdmin` allows ADMIN/SUPER_ADMIN and
  rejects STUDENT/TEACHER/STAFF (403) and missing sessions (401);
  `requireSuperAdmin`; `assertCanAssignRole` (ADMIN role is SUPER_ADMIN-only);
  `parsePagination` clamps; `getAdminStats` maps mocked counts.
- `src/lib/audit.test.ts` — `writeAudit` payload shape; `AUDIT_ACTIONS`
  coverage.
- `src/lib/validations/admin.test.ts` — Zod rejects invalid roles/statuses,
  `changeRole` without a role, `banUser` without resolving, bad domains /
  colours / URLs in settings.
- `src/lib/security.test.ts` — `sanitizeInput` strips scripts/tags/
  `javascript:`; `escapeHtml`; `securityHeaders` contents.
- `src/lib/rate-limit.test.ts` — sliding-window allow/block per key.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` | Production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` / `npm run test:coverage` | Vitest (jsdom) |
| `npm run db:validate` | `prisma validate` |
| `npm run db:generate` | `prisma generate` |
| `npm run db:diff` | Regenerate the initial migration SQL offline (`migrate diff --from-empty --to-schema`, Prisma 7 flag name) |
| `npm run db:migrate` | `prisma migrate dev` (needs live `DATABASE_URL`) |
| `npm run db:push` | `prisma db push` (needs live `DATABASE_URL`) |
| `npm run db:studio` | Prisma Studio |

## Limitations

- **Email and storage need keys**: without `RESEND_API_KEY` / Supabase keys
  password-reset emails and uploads do not work — the app runs, those flows
  fail with a clear error. No keys are bundled or invented.
- **Realtime needs a custom server on Vercel**: `socket.io` requires a
  long-lived server; Vercel serverless functions cannot hold the socket
  connection, so messaging falls back to polling there. Self-hosting with
  `next start` + a custom server keeps true realtime.
- **System settings are not persisted yet**: see "System settings" — the
  exact model + migration are documented there; until they land, the
  settings page is env defaults + a browser-local demo override.
- **Rate limiting is in-memory**: it does not share state across serverless
  instances (see "Security").
- **No live URL exists** for this app yet, and no migration has ever run
  against a live database in this environment.

## Known environment quirks (this VM)

- **Prisma engine downloads are flaky through the egress proxy**: Node's
  fetch to `binaries.prisma.sh` aborts with `ECONNRESET`, while `curl`
  works. The schema-engine binary was fetched with `curl` into the Prisma
  cache (`~/.cache/prisma/master/<engines-hash>/debian-openssl-3.0.x/`) and
  copied to `node_modules/@prisma/engines/`. If a fresh `npm install`
  re-downloads engines and fails, retry the install, or re-run the engines
  postinstall script (`node node_modules/@prisma/engines/scripts/
  postinstall.js`) until it succeeds. Note: the `.sha256` file served by
  Prisma includes a filename (`<hash>  ./<target>/schema-engine`); Prisma
  expects a bare hash, so the cached file must contain only the hash or the
  CLI re-downloads on every run.
- **No `psql`, Docker, or local Postgres** in this VM. Do not claim a
  migration ran against a live database.
- **No live URL exists** for this app yet.

## License

Private — VeeBook.
