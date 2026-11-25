import { spawnSync } from "node:child_process";

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run("npm", ["run", "build"]);

if (
  process.env.VERCEL_ENV === "production" &&
  process.env.VERCEL_GIT_COMMIT_REF === "main"
) {
  if (!process.env.DATABASE_WRITE_URL)
    throw new Error("DATABASE_WRITE_URL is required for migration");
  run("npm", ["run", "db:migrate"]);
}
