import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../../../..");
const backup = resolve(root, "infrastructure/scripts/backup-postgres.sh");
const restore = resolve(root, "infrastructure/scripts/restore-postgres.sh");

function run(script: string, args: string[], env: NodeJS.ProcessEnv = {}): { status: number; stderr: string; stdout: string } {
  try {
    const stdout = execFileSync("bash", [script, ...args], {
      encoding: "utf8",
      env: { ...process.env, ...env },
    });
    return { status: 0, stderr: "", stdout };
  } catch (error) {
    const failed = error as { status?: number; stderr?: string; stdout?: string };
    return { status: failed.status ?? 1, stderr: String(failed.stderr ?? ""), stdout: String(failed.stdout ?? "") };
  }
}

describe("backup scripts", () => {
  it("does not print DATABASE_URL", () => {
    const backupSource = readFileSync(backup, "utf8");
    const restoreSource = readFileSync(restore, "utf8");
    expect(backupSource).not.toMatch(/echo[^\n]*\$\{?DATABASE_URL\}?/);
    expect(restoreSource).not.toMatch(/echo[^\n]*\$\{?DATABASE_URL\}?/);
  });

  it("refuses a backup without a directory", () => {
    const result = run(backup, [], { DATABASE_URL: "postgresql://7chat:7chat@127.0.0.1:5432/7chat" });
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/Usage/);
    expect(result.stderr).not.toContain("postgresql://");
  });

  it("refuses a restore without --yes", () => {
    const result = run(restore, ["/tmp/7chat-not-a-dump.dump"], {
      DATABASE_URL: "postgresql://7chat:7chat@127.0.0.1:5432/7chat",
    });
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/--yes/);
    expect(result.stderr).not.toContain("postgresql://");
  });

  it("dumps the test database when pg_dump is installed", () => {
    let pgDump = false;
    try {
      execFileSync("bash", ["-lc", "command -v pg_dump"], { stdio: "ignore" });
      pgDump = true;
    } catch {
      pgDump = false;
    }
    if (!pgDump || !process.env.DATABASE_URL) return;
    const dir = mkdtempSync(resolve(tmpdir(), "7chat-backup-"));
    const result = run(backup, [dir], { DATABASE_URL: process.env.DATABASE_URL, UPLOAD_DIR: "" });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Wrote ");
    expect(result.stdout).not.toContain(process.env.DATABASE_URL);
  });
});
