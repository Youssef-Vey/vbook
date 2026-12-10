/**
 * One-off owner promotion — run ONCE at deploy time, never on every build.
 *
 * The README's documented first-admin procedure is a direct DB update
 * (there is no self-promotion UI by design):
 *   UPDATE "User" SET role = 'SUPER_ADMIN', status = 'ACTIVE'
 *   WHERE email = 'you@school.edu';
 *
 * This script does exactly that, for the email in OWNER_EMAIL. It is
 * idempotent (re-running it on an already-promoted account changes
 * nothing) and prints what it did so the deploy log shows the result.
 * It never prints the email's password or any secret.
 *
 * Usage (one-off Vercel deploy only — do NOT add this to the normal
 * build command):
 *   OWNER_EMAIL=owner@school.edu npx tsx scripts/promote-owner.ts
 */
import { db } from "../src/lib/db";

async function main(): Promise<void> {
  const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
  if (!email) {
    console.error("promote-owner: OWNER_EMAIL is not set — nothing to do.");
    process.exit(1);
  }

  const result = await db.user.updateMany({
    where: { email },
    data: { role: "SUPER_ADMIN", status: "ACTIVE" },
  });

  if (result.count === 0) {
    console.log(
      `promote-owner: no account found for that email — register and verify the account first, then re-run.`,
    );
    process.exit(1);
  }

  console.log(
    `promote-owner: promoted ${result.count} account(s) to SUPER_ADMIN.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error("promote-owner: failed", error);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
