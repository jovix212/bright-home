import { config } from "dotenv";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";

config({ path: ".env.development.local", quiet: true });
const target = new URL(process.env.DATABASE_URL ?? "");
if (!["localhost", "127.0.0.1"].includes(target.hostname) || process.env.NEON_LOCAL !== "1") {
  throw new Error("QA requires the existing local Docker Postgres configuration.");
}
target.pathname = "/bright_home_qa_20261015";
const env = { ...process.env, DATABASE_URL: target.toString(), BRIGHT_HOME_QA: "1", SESSION_SECRET: randomBytes(32).toString("hex") };
const commands = {
  seed: ["node_modules/.bin/tsx", ["scripts/tuition-qa-fixture.ts"]],
  teachers: ["node_modules/.bin/tsx", ["scripts/teacher-qa-fixture.ts"]],
  identity: ["node_modules/.bin/tsx", ["scripts/teacher-identity-qa.ts"]],
  accounts: ["node_modules/.bin/tsx", ["scripts/teacher-accounts-qa.ts"]],
  credit: ["node_modules/.bin/tsx", ["scripts/student-credit-qa.ts"]],
  dev: ["node_modules/.bin/next", ["dev", "--hostname", "127.0.0.1", "--port", "3016"]],
};
const command = commands[process.argv[2]];
if (!command) throw new Error("Choose seed, teachers, accounts, credit, identity or dev.");
const child = spawn(command[0], command[1], { env, stdio: "inherit" });
child.on("exit", code => { process.exitCode = code ?? 1; });
