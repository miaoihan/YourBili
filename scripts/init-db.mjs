import { existsSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";

process.env.DATABASE_URL ||= "file:../data/yourbili.db";

mkdirSync("data", { recursive: true });

const tableCheck = spawnSync("sqlite3", ["data/yourbili.db", ".tables"], {
  encoding: "utf8",
});

function seedDefaults() {
  const sql = `
INSERT INTO AppSetting (id, schedulerEnabled, defaultIntervalMinutes, maxVideosPerUp, requestDelayMinMs, requestDelayMaxMs, theme, updatedAt)
VALUES ('singleton', 1, 30, 30, 2000, 5000, 'PINK', datetime('now'))
ON CONFLICT(id) DO UPDATE SET
  defaultIntervalMinutes = CASE WHEN defaultIntervalMinutes = 120 THEN 30 ELSE defaultIntervalMinutes END,
  updatedAt = datetime('now');

INSERT INTO MonitorTask (id, name, targetMode, intervalMinutes, status, nextRunAt, isRunning, createdAt, updatedAt)
SELECT 'default-task', '默认监控任务', 'ALL_ACTIVE', 30, 'ACTIVE', datetime('now', '+30 minutes'), 0, datetime('now'), datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM MonitorTask);

INSERT INTO CreatorGroup (name, sortOrder, createdAt, updatedAt)
SELECT '未分组', 1024, datetime('now'), datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM CreatorGroup WHERE name = '未分组');
`;
  const seed = spawnSync("sqlite3", ["data/yourbili.db"], {
    input: sql,
    encoding: "utf8",
  });
  if (seed.status !== 0) {
    process.stderr.write(seed.stderr || "Failed to seed default settings and monitor task\n");
    process.exit(seed.status || 1);
  }
}

if (tableCheck.status === 0 && tableCheck.stdout.includes("UpCreator")) {
  const push = spawnSync("pnpm", ["prisma", "db", "push"], {
    env: process.env,
    stdio: "inherit",
  });
  if (push.status !== 0) {
    process.exit(push.status || 1);
  }
  seedDefaults();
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
  env: process.env,
  stdio: "inherit",
});

if (generate.status !== 0) {
  process.exit(generate.status || 1);
}

if (!existsSync("data/yourbili.db")) {
  process.stderr.write("Database initialization finished but data/yourbili.db was not found\n");
  process.exit(1);
}

seedDefaults();

console.log("Database initialized at data/yourbili.db");
