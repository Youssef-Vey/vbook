/**
 * Phase 1 seed stub — intentionally seeds nothing.
 * Later phases add demo users / posts here (run with `npx prisma db seed`).
 * Requires a live DATABASE_URL; do not run it without one.
 */
async function main() {
  console.log("VeeBook seed: nothing to seed in Phase 1.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
