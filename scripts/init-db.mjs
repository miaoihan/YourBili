import { existsSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";

mkdirSync("data", { recursive: true });

const tableCheck = spawnSync("sqlite3", ["data/yourbili.db", ".tables"], {
  encoding: "utf8",
});

if (tableCheck.status === 0 && tableCheck.stdout.includes("UpCreator")) {
  const push = spawnSync("pnpm", ["prisma", "db", "push"], {
    stdio: "inherit",
  });
  if (push.status !== 0) {
    process.exit(push.status || 1);
  }
  console.log("Database schema synced at data/yourbili.db");
  process.exit(0);
}

const diff = spawnSync(
  "pnpm",
  ["prisma", "migrate", "diff", "--from-empty", "--to-schema-datamodel", "prisma/schema.prisma", "--script"],
  { encoding: "utf8" },
);

if (diff.status !== 0 || !diff.stdout.trim()) {
  process.stderr.write(diff.stderr || "Failed to generate Prisma SQL diff\n");
  process.exit(diff.status || 1);
}

const sqlite = spawnSync("sqlite3", ["data/yourbili.db"], {
  input: diff.stdout,
  encoding: "utf8",
});

if (sqlite.status !== 0) {
  process.stderr.write(sqlite.stderr || "Failed to apply SQLite schema\n");
  process.exit(sqlite.status || 1);
}

const generate = spawnSync("pnpm", ["prisma", "generate"], {
  stdio: "inherit",
});

if (generate.status !== 0) {
  process.exit(generate.status || 1);
}

if (!existsSync("data/yourbili.db")) {
  process.stderr.write("Database initialization finished but data/yourbili.db was not found\n");
  process.exit(1);
}

console.log("Database initialized at data/yourbili.db");
