import { config } from "dotenv";
import { spawn } from "node:child_process";
config({ path: ".env.development.local", override: true, quiet: true });
const env = { ...process.env, BRIGHT_HOME_QA: "1" };
for (const key of ["DATABASE_URL", "DATABASE_URL_UNPOOLED"]) {
  const url = new URL(env[key]);
  if (!["localhost", "127.0.0.1"].includes(url.hostname) || env.NEON_LOCAL !== "1") throw new Error("Local QA only.");
  url.pathname = "/bright_home_qa_20261015"; env[key] = url.toString();
}
const script = process.argv[2];
const child = script ? spawn(process.execPath, ["--import", "tsx", script], { env, stdio: "inherit" }) : spawn("node_modules/.bin/next", ["dev", "--port", "3016"], { env, stdio: "inherit" });
child.on("exit", code => { process.exitCode = code ?? 1; });
