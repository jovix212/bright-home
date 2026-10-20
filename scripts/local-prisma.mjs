// Explicit local target: Prisma's dotenv default is not Next's dev env chain.
import { config } from "dotenv";
import { spawn } from "node:child_process";
config({ path: ".env.development.local", override: true, quiet: true });
const url = new URL(process.env.DATABASE_URL_UNPOOLED || "");
if (!["localhost", "127.0.0.1"].includes(url.hostname) || process.env.NEON_LOCAL !== "1") throw new Error("Requires verified local Docker Postgres config.");
if (process.argv.includes("--qa")) url.pathname = "/bright_home_qa_20261015";
const args = process.argv.slice(2).filter(a => a !== "--qa");
if (!args.length) throw new Error("Supply a Prisma command.");
console.log(`Local Prisma target: ${url.hostname}:${url.port}${url.pathname}`);
const child = spawn("node_modules/.bin/prisma", args, { env: { ...process.env, DATABASE_URL_UNPOOLED: url.toString() }, stdio: "inherit" });
child.on("exit", code => { process.exitCode = code ?? 1; });
