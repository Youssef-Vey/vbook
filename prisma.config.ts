import { defineConfig, env } from "prisma/config";

/**
 * Prisma 7 config (replaces the `url = env("DATABASE_URL")` line that used
 * to live in prisma/schema.prisma — Prisma 7 no longer allows it there).
 *
 * Used by `prisma migrate`, `prisma db push`, and `prisma studio`.
 * The runtime client does NOT read this file: src/lib/db.ts builds its own
 * connection through the @prisma/adapter-pg driver adapter.
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
